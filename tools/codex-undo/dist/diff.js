// Line diff (Myers) and unified diff output.
export function isBinary(buf) {
    const n = Math.min(buf.length, 8000);
    for (let i = 0; i < n; i++)
        if (buf[i] === 0)
            return true;
    return false;
}
export function splitLines(text) {
    if (text === '')
        return [];
    const lines = text.split('\n');
    if (lines[lines.length - 1] === '')
        lines.pop();
    return lines.map(l => (l.endsWith('\r') ? l.slice(0, -1) : l));
}
/** Myers diff. Returns null when the files are too large or too different to diff cheaply. */
export function diffLines(a, b, maxCost = 4_000_000) {
    let pre = 0;
    while (pre < a.length && pre < b.length && a[pre] === b[pre])
        pre++;
    let suf = 0;
    while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf])
        suf++;
    const A = a.slice(pre, a.length - suf);
    const B = b.slice(pre, b.length - suf);
    const n = A.length, m = B.length, max = n + m;
    const head = a.slice(0, pre).map(line => ({ op: ' ', line }));
    const tail = a.slice(a.length - suf).map(line => ({ op: ' ', line }));
    if (max === 0)
        return [...head, ...tail];
    const off = max + 1;
    let v = new Int32Array(2 * max + 3);
    const trace = [];
    let cost = 0;
    let found = false;
    for (let d = 0; d <= max && !found; d++) {
        trace.push(v.slice(off - d - 1, off + d + 2));
        cost += 2 * d + 3;
        if (cost > maxCost)
            return null;
        for (let k = -d; k <= d; k += 2) {
            let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
            let y = x - k;
            while (x < n && y < m && A[x] === B[y]) {
                x++;
                y++;
            }
            v[off + k] = x;
            if (x >= n && y >= m) {
                found = true;
                break;
            }
        }
    }
    const mid = [];
    let x = n, y = m;
    for (let d = trace.length - 1; d >= 0; d--) {
        const t = trace[d];
        const get = (k) => t[k + d + 1];
        const k = x - y;
        const prevK = (k === -d || (k !== d && get(k - 1) < get(k + 1))) ? k + 1 : k - 1;
        const prevX = d === 0 ? 0 : get(prevK);
        const prevY = prevX - prevK;
        while (x > prevX && y > prevY) {
            mid.push({ op: ' ', line: A[x - 1] });
            x--;
            y--;
        }
        if (d > 0) {
            if (x === prevX) {
                mid.push({ op: '+', line: B[y - 1] });
                y--;
            }
            else {
                mid.push({ op: '-', line: A[x - 1] });
                x--;
            }
        }
    }
    mid.reverse();
    return [...head, ...mid, ...tail];
}
/** Unified diff hunks (without the ---/+++ header). */
export function unifiedHunks(edits, context = 3) {
    const out = [];
    const changed = edits.map(e => e.op !== ' ');
    let i = 0;
    // Line numbers before each edit.
    const aNo = [], bNo = [];
    let ai = 1, bi = 1;
    for (const e of edits) {
        aNo.push(ai);
        bNo.push(bi);
        if (e.op !== '+')
            ai++;
        if (e.op !== '-')
            bi++;
    }
    while (i < edits.length) {
        if (!changed[i]) {
            i++;
            continue;
        }
        let start = Math.max(0, i - context);
        let end = i;
        // Extend while the next change is within 2*context lines.
        for (;;) {
            while (end < edits.length && changed[end])
                end++;
            let j = end;
            while (j < edits.length && !changed[j] && j - end < 2 * context)
                j++;
            if (j < edits.length && changed[j] && j - end < 2 * context) {
                end = j;
                continue;
            }
            break;
        }
        const stop = Math.min(edits.length, end + context);
        const slice = edits.slice(start, stop);
        const aLen = slice.filter(e => e.op !== '+').length;
        const bLen = slice.filter(e => e.op !== '-').length;
        const aStart = aLen ? aNo[start] : aNo[start] - 1;
        const bStart = bLen ? bNo[start] : bNo[start] - 1;
        out.push(`@@ -${aStart},${aLen} +${bStart},${bLen} @@`);
        for (const e of slice)
            out.push(e.op + e.line);
        i = stop;
        start = stop;
    }
    return out;
}
export function unifiedDiff(oldText, newText, oldName, newName, context = 3) {
    const edits = diffLines(splitLines(oldText), splitLines(newText));
    if (!edits)
        return null;
    return [`--- ${oldName}`, `+++ ${newName}`, ...unifiedHunks(edits, context)];
}
