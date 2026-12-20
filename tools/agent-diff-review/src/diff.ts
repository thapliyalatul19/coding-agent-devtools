// Line diff (Myers, with common prefix/suffix trimmed) on lines that keep their line endings, so
// joining the lines gives back the exact text (CRLF, missing final newline and all).

export type EditOp = ' ' | '-' | '+';
export interface Edit { op: EditOp; line: string }

export function isBinary(buf: Uint8Array): boolean {
  const n = Math.min(buf.length, 8000);
  for (let i = 0; i < n; i++) if (buf[i] === 0) return true;
  return false;
}

/** Splits text into lines that keep their terminator ("a\n", "b\r\n", "c"). */
export function splitKeep(text: string): string[] {
  const out: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) === 10) { out.push(text.slice(start, i + 1)); start = i + 1; }
  }
  if (start < text.length) out.push(text.slice(start));
  return out;
}

/** Myers diff. Returns null when the files are too large or too different to diff cheaply. */
export function diffLines(a: string[], b: string[], maxCost = 4_000_000): Edit[] | null {
  let pre = 0;
  while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0;
  while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf);
  const B = b.slice(pre, b.length - suf);
  const n = A.length, m = B.length, max = n + m;
  const head: Edit[] = a.slice(0, pre).map(line => ({ op: ' ', line }));
  const tail: Edit[] = a.slice(a.length - suf).map(line => ({ op: ' ', line }));
  if (max === 0) return [...head, ...tail];
  const off = max + 1;
  let v = new Int32Array(2 * max + 3);
  const trace: Int32Array[] = [];
  let cost = 0;
  let found = false;
  for (let d = 0; d <= max && !found; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    cost += 2 * d + 3;
    if (cost > maxCost) return null;
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && A[x] === B[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= n && y >= m) { found = true; break; }
    }
  }
  const mid: Edit[] = [];
  let x = n, y = m;
  for (let d = trace.length - 1; d >= 0; d--) {
    const t = trace[d];
    const get = (k: number) => t[k + d + 1];
    const k = x - y;
    const prevK = (k === -d || (k !== d && get(k - 1) < get(k + 1))) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : get(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) { mid.push({ op: ' ', line: A[x - 1] }); x--; y--; }
    if (d > 0) {
      if (x === prevX) { mid.push({ op: '+', line: B[y - 1] }); y--; }
      else { mid.push({ op: '-', line: A[x - 1] }); x--; }
    }
  }
  mid.reverse();
  return [...head, ...mid, ...tail];
}
