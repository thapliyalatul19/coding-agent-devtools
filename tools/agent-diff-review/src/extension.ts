// VS Code extension (also runs in Cursor and VSCodium): the Agent Changes view, baseline diffs,
// per-file and per-hunk Keep / Undo using the shared snapshot store.
// All the logic lives in vscode-free modules; this file is the glue.
import * as vscode from 'vscode';
import { readFileSync, unwatchFile, watchFile } from 'node:fs';
import { join } from 'node:path';
import {
  baselineContent, changesSince, chooseBaseline, keepContent, markReviewedIfClean, resetKept, takeBaseline, type BaselineMode, type FileChange,
} from './baseline.js';
import { isBinary } from './diff.js';
import { computeHunks, findHunk, hunkLine, hunkStat, keepHunk, lineStat, undoHunkEdit, type Hunk } from './hunks.js';
import {
  baselinePickLabel, changeDescription, decodeBaselineQuery, decodeText, encodeBaselineQuery, encodeText, planFileUndo, relPath, SCHEME, statusBarText,
} from './model.js';
import { assertLegacyIgnoreSafe, DEFAULT_LIMITS, findProjectRoot, isTooBroad, LimitError, type Limits } from './scan.js';
import { defaultStoreRoot, sha256, Store, type Baseline, type ReviewComment } from './store.js';

const CFG = 'agentDiffReview';

interface Settings {
  mode: BaselineMode;
  limits: Limits;
  autoRefresh: boolean;
  codeLens: boolean;
  saveAfterUndo: boolean;
  storeRoot: string;
}

function settings(): Settings {
  const c = vscode.workspace.getConfiguration(CFG);
  const mb = Math.max(0.1, c.get<number>('maxFileSizeMB', 2));
  return {
    mode: c.get<BaselineMode>('baselineMode', 'unreviewed'),
    limits: { ...DEFAULT_LIMITS, maxFileBytes: mb * 1024 * 1024 },
    autoRefresh: c.get<boolean>('autoRefresh', true),
    codeLens: c.get<boolean>('codeLens', true),
    saveAfterUndo: c.get<boolean>('saveAfterUndo', true),
    storeRoot: c.get<string>('storePath', '') || defaultStoreRoot(),
  };
}

interface Row extends FileChange { stat?: { added: number; removed: number } | null; binary?: boolean }

class Project {
  readonly store: Store;
  pinned?: number;
  baseline?: Baseline;
  rows: Row[] = [];
  error?: string;
  constructor(readonly root: string, storeRoot: string) { this.store = new Store(root, storeRoot); }

  get name(): string { return this.root.split(/[\\/]/).pop() || this.root; }

  refresh(s: Settings): void {
    this.error = undefined;
    try { assertLegacyIgnoreSafe(this.root); }
    catch (e) { this.rows = []; this.error = e instanceof Error ? e.message : String(e); return; }
    const list = this.store.readIndex();
    this.baseline = chooseBaseline(list, s.mode, this.pinned, this.store.readReviewed());
    if (this.pinned !== undefined && this.baseline?.id !== this.pinned) this.pinned = undefined;
    if (!this.baseline) { this.rows = []; return; }
    try {
      const set = changesSince(this.root, this.store, this.baseline.id, s.limits);
      this.rows = set.changes.map(ch => this.withStat(ch));
      // Nothing left to review: the next prompt's changes start a fresh review.
      try {
        const marked = markReviewedIfClean(this.root, this.store, { mode: s.mode, pinned: this.pinned, changes: this.rows.length, id: this.baseline.id, limits: s.limits });
        if (marked !== undefined && marked !== this.baseline.id) this.baseline = this.store.readIndex().find(b => b.id === marked) ?? this.baseline;
      } catch { /* store busy: the next refresh tries again */ }
    } catch (e) {
      this.rows = [];
      this.error = e instanceof LimitError ? e.message : `could not read the changes: ${(e as Error).message}`;
    }
  }

  private withStat(ch: FileChange): Row {
    if (ch.tooLarge || !this.baseline) return { ...ch };
    try {
      const a = ch.status === 'added' ? Buffer.alloc(0) : baselineContent(this.store, this.baseline.id, ch.path) ?? Buffer.alloc(0);
      const b = ch.status === 'deleted' ? Buffer.alloc(0) : readFileSync(join(this.root, ch.path));
      if (isBinary(a) || isBinary(b)) return { ...ch, binary: true };
      return { ...ch, stat: lineStat(decodeText(a).text, decodeText(b).text) };
    } catch { return { ...ch }; }
  }

  uri(path: string): vscode.Uri { return vscode.Uri.file(join(this.root, ...path.split('/'))); }

  baseUri(path: string, id: number | 'empty' = this.baseline?.id ?? 'empty'): vscode.Uri {
    return vscode.Uri.from({ scheme: SCHEME, path: '/' + path, query: encodeBaselineQuery(this.root, id) });
  }

  row(path: string): Row | undefined { return this.rows.find(r => r.path === path); }
}

type Node =
  | { kind: 'project'; project: Project }
  | { kind: 'file'; project: Project; row: Row }
  | { kind: 'info'; text: string; command?: vscode.Command };

interface HunkArgs { root: string; path: string; id: number; hunk: string; baselineHash: string; currentHash: string }

class Review implements vscode.TreeDataProvider<Node>, vscode.TextDocumentContentProvider, vscode.CodeLensProvider {
  projects: Project[] = [];
  private s = settings();
  private changeTree = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData = this.changeTree.event;
  private changeDoc = new vscode.EventEmitter<vscode.Uri>();
  readonly onDidChange = this.changeDoc.event;
  private changeLenses = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this.changeLenses.event;
  readonly status = vscode.window.createStatusBarItem('agentDiffReview.status', vscode.StatusBarAlignment.Left, 50);
  view?: vscode.TreeView<Node>;
  private timer?: NodeJS.Timeout;
  private watched = new Set<string>();

  constructor() {
    this.status.name = 'Agent Changes';
    this.status.command = 'agentDiffReview.changes.focus';
    this.loadProjects();
  }

  loadProjects(): void {
    this.s = settings();
    for (const f of this.watched) unwatchFile(f);
    this.watched.clear();
    const roots = new Map<string, Project>();
    for (const folder of vscode.workspace.workspaceFolders ?? []) {
      if (folder.uri.scheme !== 'file') continue;
      const root = findProjectRoot(folder.uri.fsPath);
      if (isTooBroad(root) || roots.has(root)) continue;
      const old = this.projects.find(p => p.root === root && p.store.root === this.s.storeRoot);
      roots.set(root, old ?? new Project(root, this.s.storeRoot));
    }
    this.projects = [...roots.values()];
    // A new baseline written by a hook (another process) triggers a refresh.
    for (const p of this.projects) {
      watchFile(p.store.indexFile, { interval: 1500 }, () => this.scheduleRefresh(200));
      this.watched.add(p.store.indexFile);
    }
    this.refresh();
  }

  dispose(): void { for (const f of this.watched) unwatchFile(f); this.status.dispose(); }

  scheduleRefresh(ms = 750): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), ms);
  }

  onFileEvent(uri: vscode.Uri): void {
    if (!this.s.autoRefresh || uri.scheme !== 'file') return;
    if (this.projects.some(p => relPath(p.root, uri.fsPath) !== undefined)) this.scheduleRefresh();
  }

  refresh(): void {
    this.s = settings();
    for (const p of this.projects) p.refresh(this.s);
    const count = this.projects.reduce((n, p) => n + p.rows.length, 0);
    const hasBaseline = this.projects.some(p => p.baseline);
    this.status.text = statusBarText(count, hasBaseline);
    this.status.tooltip = hasBaseline ? 'Files changed since the review baseline. Click to open Agent Changes.' : 'No baseline yet: install the hooks or run "Agent Diff Review: Start Review Baseline Now".';
    if (this.projects.length) this.status.show(); else this.status.hide();
    if (this.view) {
      const p = this.projects.length === 1 ? this.projects[0] : undefined;
      this.view.description = p?.baseline ? `since ${baselinePickLabel(p.baseline)}` : undefined;
      this.view.badge = count ? { value: count, tooltip: `${count} agent changes` } : undefined;
    }
    void vscode.commands.executeCommand('setContext', 'agentDiffReview.hasChanges', count > 0);
    const active = vscode.window.activeTextEditor?.document.uri;
    void vscode.commands.executeCommand('setContext', 'agentDiffReview.activeIsChanged', !!(active && this.target(active)));
    this.changeTree.fire(undefined);
    this.changeLenses.fire();
    for (const doc of vscode.workspace.textDocuments) if (doc.uri.scheme === SCHEME) this.changeDoc.fire(doc.uri);
  }

  // ---- tree ----
  getTreeItem(n: Node): vscode.TreeItem {
    if (n.kind === 'info') {
      const t = new vscode.TreeItem(n.text);
      t.command = n.command;
      return t;
    }
    if (n.kind === 'project') {
      const t = new vscode.TreeItem(n.project.name, vscode.TreeItemCollapsibleState.Expanded);
      t.description = n.project.baseline ? `${n.project.rows.length} · since ${baselinePickLabel(n.project.baseline)}` : 'no baseline';
      t.contextValue = 'agentProject';
      t.iconPath = new vscode.ThemeIcon('repo');
      return t;
    }
    const { row, project } = n;
    const t = new vscode.TreeItem(row.path.split('/').pop() ?? row.path);
    t.resourceUri = project.uri(row.path);
    t.description = changeDescription(row.path, row.status, row.stat, row.tooLarge ? 'too large' : row.binary ? 'binary' : undefined);
    t.tooltip = `${row.path} (${row.status} since baseline #${project.baseline?.id})`;
    t.contextValue = `agentChange.${row.status}`;
    if (row.status === 'deleted') t.iconPath = new vscode.ThemeIcon('trash');
    t.command = { command: 'agentDiffReview.openDiff', title: 'Open Diff', arguments: [n] };
    return t;
  }

  getChildren(n?: Node): Node[] {
    if (!n) {
      if (!this.projects.length) return [{ kind: 'info', text: 'Open a folder to review agent changes.' }];
      if (this.projects.length > 1) return this.projects.map(project => ({ kind: 'project', project }));
      return this.filesOf(this.projects[0]);
    }
    if (n.kind === 'project') return this.filesOf(n.project);
    return [];
  }

  private filesOf(p: Project): Node[] {
    if (p.error) return [{ kind: 'info', text: p.error }];
    if (!p.baseline) return [{ kind: 'info', text: 'No baseline yet. Click to start one, or install the hooks.', command: { command: 'agentDiffReview.startBaseline', title: 'Start' } }];
    if (!p.rows.length) return [{ kind: 'info', text: 'No changes since the baseline.' }];
    const rows: Node[] = p.rows.map(row => ({ kind: 'file', project: p, row }));
    if (!vscode.workspace.getConfiguration('diffEditor').get<boolean>('codeLens', true)) rows.unshift({ kind: 'info', text: 'Hunk Keep/Undo needs diffEditor.codeLens. Open setting.', command: { command: 'agentDiffReview.openRequiredSetting', title: 'Open required setting' } });
    return rows;
  }

  // ---- baseline documents (left side of the diff) ----
  provideTextDocumentContent(uri: vscode.Uri): string {
    const q = decodeBaselineQuery(uri.query);
    if (!q || q.id === 'empty') return '';
    const p = this.projects.find(x => x.root === q.root) ?? new Project(q.root, this.s.storeRoot);
    try {
      const buf = baselineContent(p.store, q.id, uri.path.replace(/^\//, ''));
      if (!buf) return '';
      return isBinary(buf) ? '(binary file: no text diff)' : decodeText(buf).text;
    } catch (e) { return `(baseline copy unavailable: ${(e as Error).message})`; }
  }

  // ---- lookups ----
  locate(uri: vscode.Uri): { project: Project; path: string } | undefined {
    if (uri.scheme === SCHEME) {
      const q = decodeBaselineQuery(uri.query);
      const project = q && this.projects.find(p => p.root === q.root);
      return project ? { project, path: uri.path.replace(/^\//, '') } : undefined;
    }
    if (uri.scheme !== 'file') return undefined;
    for (const project of this.projects) {
      const path = relPath(project.root, uri.fsPath);
      if (path !== undefined) return { project, path };
    }
    return undefined;
  }

  /** The file a command applies to: a tree node, a URI (editor title, explorer) or the active editor. */
  target(arg?: unknown): { project: Project; row: Row } | undefined {
    if (arg && typeof arg === 'object' && (arg as Node).kind === 'file') return { project: (arg as { project: Project }).project, row: (arg as { row: Row }).row };
    const uri = arg instanceof vscode.Uri ? arg : vscode.window.activeTextEditor?.document.uri;
    const loc = uri && this.locate(uri);
    const row = loc && loc.project.row(loc.path);
    return loc && row ? { project: loc.project, row } : undefined;
  }

  /** Baseline text, current document, and hunks for a file (undefined when hunks can't be used). */
  async hunksFor(project: Project, path: string): Promise<{ doc: vscode.TextDocument; base: ReturnType<typeof decodeText>; hunks: Hunk[]; baselineHash: string; currentHash: string } | string> {
    if (!project.baseline) return 'no baseline';
    assertLegacyIgnoreSafe(project.root);
    const row = project.row(path);
    if (!row || row.status === 'deleted') return 'not a changed file';
    if (row.tooLarge || row.binary) return 'binary or too-large files can only be kept or undone as a whole file';
    const buf = row.status === 'added' ? Buffer.alloc(0) : baselineContent(project.store, project.baseline.id, path) ?? Buffer.alloc(0);
    const base = decodeText(buf);
    if (!base.utf8) return 'the baseline copy is not UTF-8 text; keep or undo the whole file instead';
    const doc = await vscode.workspace.openTextDocument(project.uri(path));
    const currentText = doc.getText();
    const hunks = computeHunks(base.text, currentText);
    if (!hunks) return 'the file is too large or too different to split into hunks';
    return { doc, base, hunks, baselineHash: sha256(encodeText(base.text, base.bom)), currentHash: sha256(Buffer.from(currentText, 'utf8')) };
  }

  // ---- code lenses (Keep / Undo / Comment above each changed hunk, in the diff and normal editors) ----
  async provideCodeLenses(doc: vscode.TextDocument): Promise<vscode.CodeLens[]> {
    if (!this.s.codeLens || doc.uri.scheme !== 'file') return [];
    const loc = this.locate(doc.uri);
    const row = loc && loc.project.row(loc.path);
    if (!loc || !row || !loc.project.baseline || row.status === 'deleted' || row.tooLarge || row.binary) return [];
    assertLegacyIgnoreSafe(loc.project.root);
    const base = decodeText(row.status === 'added' ? Buffer.alloc(0) : baselineContent(loc.project.store, loc.project.baseline.id, loc.path) ?? Buffer.alloc(0));
    if (!base.utf8) return [];
    const currentText = doc.getText();
    const hunks = computeHunks(base.text, currentText);
    if (!hunks) return [];
    const baselineHash = sha256(encodeText(base.text, base.bom));
    const currentHash = sha256(Buffer.from(currentText, 'utf8'));
    const lenses: vscode.CodeLens[] = [];
    for (const h of hunks) {
      const range = new vscode.Range(hunkLine(h, doc.lineCount), 0, hunkLine(h, doc.lineCount), 0);
      const args: HunkArgs = { root: loc.project.root, path: loc.path, id: loc.project.baseline.id, hunk: h.id, baselineHash, currentHash };
      lenses.push(
        new vscode.CodeLens(range, { title: `$(check) Keep`, tooltip: 'Keep this change (it becomes part of the baseline)', command: 'agentDiffReview.keepHunk', arguments: [args] }),
        new vscode.CodeLens(range, { title: `$(discard) Undo`, tooltip: 'Put the baseline lines back (Ctrl+Z works)', command: 'agentDiffReview.undoHunk', arguments: [args] }),
        new vscode.CodeLens(range, { title: `agent change ${hunkStat(h)}`, command: '' }),
      );
    }
    return lenses;
  }
}

function msg(e: unknown): string { return e instanceof Error ? e.message : String(e); }

export function activate(context: vscode.ExtensionContext): void {
  const review = new Review();
  const view = vscode.window.createTreeView('agentDiffReview.changes', { treeDataProvider: review, showCollapseAll: false });
  review.view = view;
  const reg = (id: string, fn: (...args: any[]) => unknown) => context.subscriptions.push(vscode.commands.registerCommand(id, async (...args: any[]) => {
    try { await fn(...args); } catch (e) { void vscode.window.showErrorMessage(`Agent Diff Review: ${msg(e)}`); }
  }));
  const watcher = vscode.workspace.createFileSystemWatcher('**/*');
  context.subscriptions.push(
    view, review, watcher,
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, review),
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, review),
    watcher.onDidChange(u => review.onFileEvent(u)),
    watcher.onDidCreate(u => review.onFileEvent(u)),
    watcher.onDidDelete(u => review.onFileEvent(u)),
    vscode.workspace.onDidChangeWorkspaceFolders(() => review.loadProjects()),
    vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration(CFG)) review.loadProjects(); }),
    vscode.window.onDidChangeActiveTextEditor(ed => {
      const t = ed && review.target(ed.document.uri);
      void vscode.commands.executeCommand('setContext', 'agentDiffReview.activeIsChanged', !!t);
    }),
  );

  const pickProject = async (): Promise<Project | undefined> => {
    if (review.projects.length <= 1) return review.projects[0];
    const p = await vscode.window.showQuickPick(review.projects.map(project => ({ label: project.name, description: project.root, project })), { placeHolder: 'Which project?' });
    return p?.project;
  };

  const save = async (doc: vscode.TextDocument): Promise<void> => { if (settings().saveAfterUndo && doc.isDirty) await doc.save(); };

  reg('agentDiffReview.refresh', () => review.refresh());
  reg('agentDiffReview.openRequiredSetting', () => vscode.commands.executeCommand('workbench.action.openSettings', 'diffEditor.codeLens'));

  reg('agentDiffReview.startBaseline', async () => {
    const p = await pickProject();
    if (!p) return;
    const s = settings();
    const b = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'Saving review baseline' },
      async () => p.store.withLock(() => takeBaseline(p.root, p.store, { source: 'vscode', kind: 'manual', label: 'started in the editor', limits: s.limits }), 10_000));
    p.pinned = undefined;
    review.refresh();
    void vscode.window.showInformationMessage(`Review baseline #${b.id} saved (${b.files} files). Changes from now on show in Agent Changes.`);
  });

  reg('agentDiffReview.pickBaseline', async () => {
    const p = await pickProject();
    if (!p) return;
    const list = p.store.readIndex().reverse();
    if (!list.length) { void vscode.window.showInformationMessage('No baselines yet for this project.'); return; }
    const items: (vscode.QuickPickItem & { id?: number })[] = [
      { label: '$(sync) Follow the setting', description: settings().mode, detail: 'Use the newest baseline that matches agentDiffReview.baselineMode' },
      ...list.map(b => ({ label: baselinePickLabel(b), description: b.id === p.baseline?.id ? 'current' : undefined, id: b.id })),
    ];
    const pick = await vscode.window.showQuickPick(items, { placeHolder: 'Review changes since which baseline?' });
    if (!pick) return;
    p.pinned = pick.id;
    review.refresh();
  });

  reg('agentDiffReview.openDiff', async (arg?: unknown) => {
    const t = review.target(arg);
    const baseline = t?.project.baseline;
    if (!t || !baseline) return;
    const { project, row } = t;
    const left = row.status === 'added' ? project.baseUri(row.path, 'empty') : project.baseUri(row.path);
    const right = row.status === 'deleted' ? project.baseUri(row.path, 'empty') : project.uri(row.path);
    const title = `${row.path} (baseline #${baseline.id} ↔ ${row.status === 'deleted' ? 'deleted' : 'now'})`;
    await vscode.commands.executeCommand('vscode.diff', left, right, title, { preview: true });
  });

  const keepFile = async (project: Project, row: Row): Promise<void> => {
    if (!project.baseline) return;
    assertLegacyIgnoreSafe(project.root);
    let content: Buffer | undefined;
    if (row.status !== 'deleted') {
      const open = vscode.workspace.textDocuments.find(d => d.uri.fsPath === project.uri(row.path).fsPath);
      const disk = readFileSync(join(project.root, row.path));
      content = open && open.isDirty ? encodeText(open.getText(), decodeText(disk).bom) : disk;
    }
    keepContent(project.store, project.baseline.id, row.path, content);
  };

  const undoFile = async (project: Project, row: Row): Promise<boolean> => {
    if (!project.baseline) return false;
    assertLegacyIgnoreSafe(project.root);
    const base = row.status === 'added' ? undefined : baselineContent(project.store, project.baseline.id, row.path);
    const plan = planFileUndo(row.status, base, row.tooLarge);
    const uri = project.uri(row.path);
    const edit = new vscode.WorkspaceEdit();
    if (plan.action === 'unavailable') { void vscode.window.showWarningMessage(`Can't undo ${row.path}: ${plan.reason}.`); return false; }
    if (plan.action === 'delete') edit.deleteFile(uri, { ignoreIfNotExists: true });
    else if (plan.action === 'create') edit.createFile(uri, { overwrite: false, ignoreIfExists: false, contents: plan.content });
    else if (row.binary || !decodeText(plan.content).utf8) {
      await vscode.workspace.fs.writeFile(uri, plan.content);
      return true;
    } else {
      const doc = await vscode.workspace.openTextDocument(uri);
      edit.replace(uri, new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length)), decodeText(plan.content).text);
      const ok = await vscode.workspace.applyEdit(edit);
      if (ok) await save(doc);
      return ok;
    }
    return vscode.workspace.applyEdit(edit);
  };

  reg('agentDiffReview.keepFile', async (arg?: unknown) => {
    const t = review.target(arg);
    if (!t) { void vscode.window.showInformationMessage('This file has no agent changes to keep.'); return; }
    await keepFile(t.project, t.row);
    review.refresh();
  });

  reg('agentDiffReview.undoFile', async (arg?: unknown) => {
    const t = review.target(arg);
    if (!t) { void vscode.window.showInformationMessage('This file has no agent changes to undo.'); return; }
    if (t.row.status === 'added') {
      const ok = await vscode.window.showWarningMessage(`Undo creating ${t.row.path}? The file will be deleted. This tool cannot bring a deleted new file back.`, { modal: true }, 'Cancel', 'Delete File');
      if (ok !== 'Delete File') return;
    }
    await undoFile(t.project, t.row);
    review.refresh();
  });

  reg('agentDiffReview.keepAll', async () => {
    const n = review.projects.reduce((s, p) => s + p.rows.length, 0);
    if (!n) return;
    const ok = await vscode.window.showWarningMessage(`Keep all ${n} agent changes?`, { modal: true, detail: 'They become part of the review baseline. Your files are not changed.' }, 'Keep All');
    if (ok !== 'Keep All') return;
    for (const p of review.projects) for (const r of [...p.rows]) await keepFile(p, r);
    review.refresh();
  });

  reg('agentDiffReview.undoAll', async () => {
    const n = review.projects.reduce((s, p) => s + p.rows.length, 0);
    if (!n) return;
    const created = review.projects.flatMap(p => p.rows.filter(r => r.status === 'added').map(r => p.uri(r.path).fsPath));
    const ok = await vscode.window.showWarningMessage(`Undo all ${n} agent changes?`, {
      modal: true,
      detail: `Every changed file goes back to the baseline.${created.length ? `\nFiles created since the baseline will be deleted:\n${created.join('\n')}\nThis tool cannot bring a deleted new file back.` : ''} Text edits can be undone with Ctrl+Z in each file.`,
    }, 'Cancel', 'Undo All');
    if (ok !== 'Undo All') return;
    let failed = 0;
    for (const p of review.projects) for (const r of [...p.rows]) if (!(await undoFile(p, r))) failed++;
    review.refresh();
    if (failed) void vscode.window.showWarningMessage(`${failed} file(s) could not be undone.`);
  });

  reg('agentDiffReview.resetKept', async () => {
    const p = await pickProject();
    if (!p?.baseline) return;
    resetKept(p.store, p.baseline.id);
    review.refresh();
  });

  const hunkTarget = async (a: HunkArgs) => {
    const project = review.projects.find(p => p.root === a.root);
    if (!project || project.baseline?.id !== a.id) throw new Error('the review baseline changed; try again');
    const r = await review.hunksFor(project, a.path);
    if (typeof r === 'string') throw new Error(r);
    if (a.baselineHash !== r.baselineHash || a.currentHash !== r.currentHash) {
      review.refresh();
      throw new Error('that change is no longer there in the reviewed file state; the file or baseline changed and the lenses have been refreshed');
    }
    const h = findHunk(r.hunks, a.hunk);
    if (!h) { review.refresh(); throw new Error('that change is no longer there (the file changed); the lenses have been refreshed'); }
    return { project, ...r, h };
  };

  reg('agentDiffReview.keepHunk', async (a: HunkArgs) => {
    const t = await hunkTarget(a);
    keepContent(t.project.store, a.id, a.path, encodeText(keepHunk(t.base.text, t.h), t.base.bom));
    review.refresh();
  });

  reg('agentDiffReview.undoHunk', async (a: HunkArgs) => {
    const t = await hunkTarget(a);
    const e = undoHunkEdit(t.doc.getText(), t.h);
    const edit = new vscode.WorkspaceEdit();
    edit.replace(t.doc.uri, new vscode.Range(t.doc.positionAt(e.start), t.doc.positionAt(e.end)), e.text);
    if (await vscode.workspace.applyEdit(edit)) await save(t.doc);
    review.refresh();
  });

  reg('agentDiffReview.setupHooks', async () => {
    const cmd = `node "${context.asAbsolutePath('dist/cli.js')}" install-hooks`;
    const pick = await vscode.window.showInformationMessage(
      `Baselines are saved by Claude Code and Codex hooks. Run "${cmd}" in a terminal to see the config, then add --write to install it (a backup is made first). For Codex, trust the hooks with /hooks.`,
      'Copy Command');
    if (pick === 'Copy Command') await vscode.env.clipboard.writeText(cmd);
  });
  let autoOpened = false;
  const openAvailable = async () => {
    if (autoOpened) return;
    review.refresh();
    const project = review.projects.find(p => p.baseline && p.rows.length);
    if (project) {
      autoOpened = true; // Set before awaiting so concurrent visibility events cannot reopen it.
      await vscode.commands.executeCommand('agentDiffReview.openDiff', { kind: 'file', project, row: project.rows[0] });
    }
  };
  context.subscriptions.push(view.onDidChangeVisibility(e => { if (e.visible) void openAvailable(); }));
  void openAvailable();
}

export function deactivate(): void { /* disposables are cleaned up by VS Code */ }
