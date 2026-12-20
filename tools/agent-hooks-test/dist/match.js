import { eventInfo } from './events.js';
import { evalIf } from './ifrule.js';
import { codexToolName, testMatcher } from './matcher.js';
const HANDLER_TYPES = new Set(['command', 'http', 'mcp_tool', 'prompt', 'agent']);
export function matchOne(h, q) {
    const reasons = [];
    const info = eventInfo(h.agent, h.event);
    if (h.event !== q.event) {
        return { hook: h, fires: false, reasons: [`registered under "${h.event}"; event names are case-sensitive, so it never fires for ${q.event}`] };
    }
    if (h.inactive)
        return { hook: h, fires: false, reasons: [h.inactive] };
    const type = h.handler.type;
    if (!HANDLER_TYPES.has(type))
        return { hook: h, fires: false, reasons: [`unknown handler type "${type || '(missing)'}"`] };
    if (h.agent === 'codex' && (type === 'prompt' || type === 'agent' || type === 'http')) {
        return { hook: h, fires: false, reasons: [`Codex skips "${type}" handlers`] };
    }
    const value = h.agent === 'codex' && info?.matcherField === 'tool_name' && q.value ? codexToolName(q.value) : q.value;
    const m = testMatcher(h.agent, h.event, h.matcher, value);
    reasons.push(m.why);
    if (!m.matches)
        return { hook: h, fires: false, reasons };
    if (h.handler.if !== undefined) {
        if (h.agent === 'codex')
            reasons.push(`"if" is not a documented Codex hook field; assumed ignored`);
        else if (!info?.ifField) {
            reasons.push(`"if" is set, and on ${h.event} a hook with "if" never runs (it is evaluated only on tool events)`);
            return { hook: h, fires: false, reasons };
        }
        else if (q.value) {
            const r = evalIf(h.handler.if, q.value, q.input?.tool_input ?? q.input ?? {}, { cwd: q.cwd, home: q.home, platform: q.platform });
            reasons.push(r.why);
            if (!r.matches)
                return { hook: h, fires: false, reasons };
        }
    }
    const row = { hook: h, fires: true, reasons };
    if (h.handler.async || h.handler.asyncRewake)
        row.advisory = 'async: runs in the background and cannot block';
    return row;
}
export function matchHooks(loaded, q) {
    const rows = [];
    let otherEvents = 0;
    for (const h of loaded.hooks) {
        if (h.event === q.event || h.event.toLowerCase() === q.event.toLowerCase())
            rows.push(matchOne(h, q));
        else
            otherEvents++;
    }
    return { rows, otherEvents };
}
