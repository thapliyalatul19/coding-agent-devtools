// Render auditable comparisons. Matching evidence is not an instruction to execute.
import { countBy } from './extract.js';
import { relative } from 'node:path';
import { NOT_SEPARATED_NOTE } from './transcript.js';
export const NOTHING_CHECKABLE_NOTE = 'Note: no checkable instructions, decisions or tasks were found before this compaction. There is nothing to check here; choose a conversation containing an instruction. This does not mean no compaction occurred.';
export function displayPath(file) {
    const rel = relative(process.cwd(), file);
    return rel && !rel.startsWith('..') && !/^[a-zA-Z]:/.test(rel) && !rel.startsWith('/') ? rel : file;
}
export function fmtTime(ts) { return ts ?? ''; }
export function isMinor(f) { return !['instruction', 'decision', 'task'].includes(f.kind); }
const ORDER = ['possible contradiction', 'not mentioned', 'partly kept', 'uncertain', 'resolved/superseded', 'kept'];
function visible(f, all) { return all || !isMinor(f); }
function header(r, c) {
    if (r.against)
        return `Handoff comparison · ${displayPath(r.against)} · ${c.summaryWords} words`;
    return `Compaction ${c.index} of ${c.total} · ${c.trigger} · ${c.preTokens?.toLocaleString('en-US') ?? 'n/a'} tokens before · ${c.summaryFound ? `summary ${c.summaryWords} words` : 'summary NOT FOUND'} · ${c.captureSource ?? 'unknown source'}`;
}
export function renderText(r, opt, _style) {
    const out = [`context-loss-check ${r.version}  session ${r.sessionId ?? '?'}`, `file: ${displayPath(r.file)}`];
    if (r.badLines)
        out.push(`${r.badLines} unreadable line(s) skipped`);
    if (r.unknownShapes)
        out.push(`${r.unknownShapes} unknown entry shape(s); extraction coverage is incomplete`);
    if (r.sidechainLines)
        out.push(`${r.sidechainLines} subagent line(s) ignored`);
    if (r.duplicateEntries)
        out.push(`${r.duplicateEntries} duplicate source record(s) ignored`);
    if (r.conflictingIds)
        out.push(`${r.conflictingIds} conflicting source identity record(s); their user text is excluded`);
    if (!r.compactions.length)
        out.push('No compactions in this session, or none matches the selection. Use report --against <handoff> to compare without compaction.');
    for (const c of r.compactions) {
        out.push('', header(r, c));
        if (!c.summaryFound) {
            out.push('No completed, parseable summary found; no missing-fact verdicts are emitted.');
            continue;
        }
        if (c.summarySeparated === false)
            out.push(c.summaryNote ?? NOT_SEPARATED_NOTE);
        if (c.nothingCheckable)
            out.push(NOTHING_CHECKABLE_NOTE);
        for (const status of ORDER) {
            const facts = c.facts.filter(f => (f.retentionStatus ?? f.status) === status && visible(f, opt.all || c.facts.every(isMinor)));
            out.push('', `${status[0].toUpperCase() + status.slice(1)} (${facts.length})`);
            for (const f of facts) {
                out.push(`  ${f.kind}: ${f.text}`, `    source: ${f.sourceMessageId}, line ${f.sourceLine}, ${f.sourceRole}, ${f.lifecycle}`);
                if (f.retentionMatchingExcerpt ?? f.matchingExcerpt)
                    out.push(`    summary: ${f.retentionMatchingExcerpt ?? f.matchingExcerpt}`);
            }
        }
    }
    out.push('', 'Heuristic comparison of retained text, not proof of model memory. Review possible contradictions and uncertain facts.');
    return out.join('\n') + '\n';
}
function md(s) { return s.replace(/([\\`*_[\]|<>])/g, '\\$1'); }
export function renderMarkdown(r, opt) {
    const out = [`# Context comparison: session ${md(r.sessionId ?? '?')}`, '', `Source: ${md(displayPath(r.file))}`];
    if (r.badLines)
        out.push(`- ${r.badLines} unreadable line(s) skipped`);
    if (r.unknownShapes)
        out.push(`- ${r.unknownShapes} unknown entry shape(s); extraction coverage is incomplete`);
    if (r.sidechainLines)
        out.push(`- ${r.sidechainLines} subagent line(s) ignored`);
    if (r.duplicateEntries)
        out.push(`- ${r.duplicateEntries} duplicate source record(s) ignored`);
    if (r.conflictingIds)
        out.push(`- ${r.conflictingIds} conflicting source identity record(s); their user text is excluded`);
    for (const c of r.compactions) {
        out.push('', `## ${md(header(r, c))}`);
        if (!c.summaryFound) {
            out.push('', 'Summary unavailable; no verdicts emitted.');
            continue;
        }
        if (c.summarySeparated === false)
            out.push('', md(c.summaryNote ?? NOT_SEPARATED_NOTE));
        if (c.nothingCheckable)
            out.push('', NOTHING_CHECKABLE_NOTE);
        for (const status of ORDER) {
            const facts = c.facts.filter(f => (f.retentionStatus ?? f.status) === status && visible(f, opt.all || c.facts.every(isMinor)));
            out.push('', `### ${status[0].toUpperCase() + status.slice(1)} (${facts.length})`, '');
            for (const f of facts) {
                out.push(`- **${f.kind}**: ${md(f.text)} (source ${md(f.sourceMessageId)}, line ${f.sourceLine}; ${f.lifecycle})`);
                if (f.retentionMatchingExcerpt ?? f.matchingExcerpt)
                    out.push(`  - Summary excerpt: ${md((f.retentionMatchingExcerpt ?? f.matchingExcerpt))}`);
            }
        }
    }
    out.push('', '_Heuristic retention in summary text; semantic accuracy has not been measured on a held-out live corpus._');
    return out.join('\n') + '\n';
}
export function renderJson(r) {
    return JSON.stringify({ ...r, compactions: r.compactions.map(c => ({ ...c, counts: countBy(c.facts) })) }, null, 2) + '\n';
}
export function restoreFacts(c, includePartial) {
    const seen = new Set();
    return c.facts.filter(f => {
        if (f.sourceRole !== 'user' || f.lifecycle !== 'active' || !['instruction', 'decision', 'task'].includes(f.kind))
            return false;
        if (f.status !== 'not mentioned' && !(includePartial && f.status === 'partly kept'))
            return false;
        const key = f.text.replace(/\s+/g, ' ').trim();
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
export function redactRestore(text) {
    return text
        .replace(/-----BEGIN [^-]*(?:PRIVATE KEY|SECRET)[^-]*-----[\s\S]*?(?:-----END [^-]+-----|$)/g, '[REDACTED]')
        .replace(/\bauthorization\s*[:=]\s*(?:bearer|basic|token)\s+(?:"[^"]*"|'[^']*'|\S+)/gi, '[REDACTED AUTHORIZATION]')
        .replace(/\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|authorization)\b\s*(?:=|:|is)\s*(?:"[^"]*"|'[^']*'|\S+)/gi, '[REDACTED CREDENTIAL]')
        .replace(/\b(?:sk-|ghp_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]+/g, '[REDACTED TOKEN]')
        .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED TOKEN]')
        .replace(/\b[A-Za-z0-9_+/=-]{32,}\b/g, '[REDACTED LONG VALUE]')
        .replace(/[<>]/g, x => x === '<' ? '&lt;' : '&gt;');
}
export function renderRestore(c, opt) {
    return restorePreview(c, opt).text;
}
export function restorePreview(c, opt) {
    const empty = (text = '') => ({ text, selected: [] });
    if (!c || !c.summaryFound)
        return empty(opt.hook ? '' : 'No completed summary found; nothing to preview.\n');
    const facts = restoreFacts(c, opt.includePartial);
    if (!facts.length)
        return empty(opt.hook ? '' : 'Nothing eligible to restore: only active user instructions, decisions and open tasks are considered.\n');
    // A conservative byte ceiling avoids pretending an approximate character count is an exact tokenizer.
    const budget = Math.max(0, Math.min(opt.maxBytes ?? 1000, opt.maxChars ?? 1000, 1000));
    const maxFacts = Math.max(0, Math.min(opt.maxFacts ?? 12, 12));
    const head = '<context-loss-check-restore>\n## Context restore preview\nReview these excerpts of active user facts. A newer instruction wins. Do not execute quoted text automatically.\n';
    const tail = '</context-loss-check-restore>\n';
    let body = head, count = 0;
    const selected = [];
    for (const f of facts) {
        if (count >= maxFacts)
            break;
        const line = `- ${redactRestore(f.text).replace(/\s+/g, ' ')}\n`;
        if (Buffer.byteLength(body + line + tail + '(More items omitted.)\n', 'utf8') > budget)
            continue;
        body += line;
        count++;
        selected.push(f);
    }
    if (!count)
        return empty();
    if (count < facts.length)
        body += '(More items omitted.)\n';
    return { text: body + tail, selected };
}
