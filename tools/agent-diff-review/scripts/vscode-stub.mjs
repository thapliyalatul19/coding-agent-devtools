// A small fake of the parts of the `vscode` API the extension uses, so activate() and the commands
// can run under node --test. It is not VS Code: real UI behaviour still needs a manual check.
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function makeVscode({ folder, config = {}, terminals = [] }) {
  const calls = { commands: new Map(), info: [], warn: [], errors: [], context: {}, sent: [], clipboard: '', providers: {}, trees: {} };
  const answers = { quickPick: items => items[0], inputBox: () => undefined, warning: () => undefined, info: () => undefined };
  const disp = { dispose() {} };
  class EventEmitter { constructor() { this.l = []; this.event = f => { this.l.push(f); return disp; }; } fire(v) { for (const f of this.l) f(v); } dispose() {} }
  class Uri {
    constructor(scheme, path, query = '') { this.scheme = scheme; this.path = path; this.query = query; this.fsPath = path; }
    static file(p) { return new Uri('file', p); }
    static from(o) { return new Uri(o.scheme, o.path, o.query ?? ''); }
    toString() { return `${this.scheme}:${this.path}${this.query ? '?' + this.query : ''}`; }
  }
  class Range { constructor(a, b, c, d) { if (typeof a === 'number') { this.start = { line: a, character: b }; this.end = { line: c, character: d }; } else { this.start = a; this.end = b; } } }
  class WorkspaceEdit {
    constructor() { this.ops = []; }
    replace(uri, range, text) { this.ops.push({ op: 'replace', uri, range, text }); }
    createFile(uri, o) { this.ops.push({ op: 'create', uri, o }); }
    deleteFile(uri, o) { this.ops.push({ op: 'delete', uri, o }); }
  }
  const docFor = uri => {
    const text = readFileSync(uri.fsPath, 'utf8');
    const lines = text.split('\n');
    return {
      uri, isDirty: false, lineCount: lines.length,
      getText: () => text,
      positionAt: offset => ({ offset }),
      lineAt: n => ({ text: lines[n] ?? '' }),
      save: async () => true,
    };
  };
  const vscode = {
    EventEmitter, Uri, Range, WorkspaceEdit,
    TreeItem: class { constructor(label, state) { this.label = label; this.collapsibleState = state; } },
    ThemeIcon: class { constructor(id) { this.id = id; } },
    CodeLens: class { constructor(range, command) { this.range = range; this.command = command; } },
    StatusBarAlignment: { Left: 1, Right: 2 },
    TreeItemCollapsibleState: { None: 0, Collapsed: 1, Expanded: 2 },
    ProgressLocation: { Window: 10 },
    workspace: {
      workspaceFolders: folder ? [{ uri: Uri.file(folder), name: 'f', index: 0 }] : [],
      textDocuments: [],
      getConfiguration: section => ({ get: (k, d) => (`${section}.${k}` in config ? config[`${section}.${k}`] : k in config ? config[k] : d) }),
      createFileSystemWatcher: () => ({ onDidChange: () => disp, onDidCreate: () => disp, onDidDelete: () => disp, dispose() {} }),
      registerTextDocumentContentProvider: (scheme, p) => { calls.providers.content = p; return disp; },
      onDidChangeWorkspaceFolders: () => disp,
      onDidChangeConfiguration: () => disp,
      openTextDocument: async uri => docFor(uri),
      applyEdit: async edit => {
        for (const o of edit.ops) {
          if (o.op === 'replace') {
            const t = readFileSync(o.uri.fsPath, 'utf8');
            writeFileSync(o.uri.fsPath, t.slice(0, o.range.start.offset) + o.text + t.slice(o.range.end.offset));
          } else if (o.op === 'delete') rmSync(o.uri.fsPath, { force: true });
          else { mkdirSync(dirname(o.uri.fsPath), { recursive: true }); writeFileSync(o.uri.fsPath, o.o.contents); }
        }
        return true;
      },
      fs: { writeFile: async (uri, data) => writeFileSync(uri.fsPath, data) },
    },
    window: {
      terminals,
      activeTerminal: undefined,
      activeTextEditor: undefined,
      createStatusBarItem: () => ({ show() { this.visible = true; }, hide() { this.visible = false; }, dispose() {} }),
      createTreeView: (id, o) => { calls.trees[id] = o.treeDataProvider; return { onDidChangeVisibility: fn => { calls.visibility = fn; return disp; }, dispose() {} }; },
      showInformationMessage: async (m, ...items) => { calls.info.push(m); return answers.info(m, items); },
      showWarningMessage: async (m, ...items) => { calls.warn.push(m); return answers.warning(m, items); },
      showErrorMessage: async m => { calls.errors.push(m); },
      showQuickPick: async items => answers.quickPick(items),
      showInputBox: async o => answers.inputBox(o),
      withProgress: async (_o, fn) => fn(),
      onDidChangeActiveTextEditor: () => disp,
    },
    languages: { registerCodeLensProvider: (_sel, p) => { calls.providers.lens = p; return disp; } },
    commands: {
      registerCommand: (id, fn) => { calls.commands.set(id, fn); return disp; },
      executeCommand: async (id, ...args) => {
        if (id === 'setContext') { calls.context[args[0]] = args[1]; return; }
        const fn = calls.commands.get(id);
        if (fn) return fn(...args);
        calls.executed = [...(calls.executed ?? []), [id, ...args]];
      },
    },
    env: { clipboard: { writeText: async t => { calls.clipboard = t; } } },
  };
  return { vscode, calls, answers, docFor };
}
