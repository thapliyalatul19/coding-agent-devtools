// Draws docs/demo.svg: a hand-made MOCK-UP of the VS Code window (Agent Changes view, diff editor with
// Keep / Undo / Comment lenses, status bar), filled with real data from `node scripts/demo.mjs --scene`
// (the same sample project the CLI demo uses). It is not a screenshot; replace it with real ones.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => (input += d));
process.stdin.on('end', () => {
  const s = JSON.parse(input);
  const W = 1120, H = 560, side = 300, top = 34, statusH = 24;
  const mono = "ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace";
  const sans = "-apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const o = [];
  const text = (x, y, t, a = '') => o.push(`<text x="${x}" y="${y}" ${a}>${esc(t)}</text>`);
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Mock-up of the Agent Changes view and a diff with Keep and Undo">`);
  o.push(`<rect width="${W}" height="${H}" rx="8" fill="#1e1e1e"/>`);
  // Title bar
  o.push(`<rect width="${W}" height="${top}" rx="8" fill="#323233"/><rect y="20" width="${W}" height="14" fill="#323233"/>`);
  o.push(`<circle cx="18" cy="17" r="6" fill="#ff5f56"/><circle cx="38" cy="17" r="6" fill="#ffbd2e"/><circle cx="58" cy="17" r="6" fill="#27c93f"/>`);
  text(W / 2, 22, 'shop-app — Visual Studio Code', `fill="#cccccc" font-family="${sans}" font-size="12" text-anchor="middle"`);
  // Mock-up label
  o.push(`<rect x="${W - 238}" y="7" width="226" height="20" rx="10" fill="#b34700"/>`);
  text(W - 125, 21, 'MOCK-UP, not a screenshot', `fill="#ffffff" font-family="${sans}" font-size="11" font-weight="bold" text-anchor="middle"`);
  // Side bar
  o.push(`<rect x="0" y="${top}" width="${side}" height="${H - top - statusH}" fill="#252526"/>`);
  let y = top + 22;
  text(12, y, 'SOURCE CONTROL', `fill="#bbbbbb" font-family="${sans}" font-size="11"`);
  y += 26;
  o.push(`<rect x="0" y="${y - 16}" width="${side}" height="22" fill="#2d2d2d"/>`);
  text(10, y, `▾ AGENT CHANGES`, `fill="#e0e0e0" font-family="${sans}" font-size="11" font-weight="bold"`);
  // view toolbar, drawn as small labelled buttons
  y += 22;
  let bx = 10;
  for (const t of ['Keep All', 'Undo All', 'Since…', 'Baseline now', 'Send review']) {
    const w = t.length * 6 + 12;
    o.push(`<rect x="${bx}" y="${y - 13}" width="${w}" height="18" rx="3" fill="#3a3d41"/>`);
    text(bx + w / 2, y, t, `fill="#d0d0d0" font-family="${sans}" font-size="10" text-anchor="middle"`);
    bx += w + 5;
  }
  y += 20;
  text(22, y, `since #${s.baseline.id} · ${s.baseline.source} · prompt: add a 10% discount…`, `fill="#8a8a8a" font-family="${sans}" font-size="11"`);
  const colors = { added: '#73c991', modified: '#e2c08d', deleted: '#c74e39' };
  const letter = { added: 'A', modified: 'M', deleted: 'D' };
  for (const ch of s.changes) {
    y += 24;
    const sel = ch.path === 'src/cart.js';
    if (sel) o.push(`<rect x="0" y="${y - 16}" width="${side}" height="22" fill="#04395e"/>`);
    const name = ch.path.split('/').pop();
    const dir = ch.path.includes('/') ? ch.path.slice(0, ch.path.lastIndexOf('/')) : '';
    text(24, y, name, `fill="${ch.status === 'deleted' ? '#a0a0a0' : '#e0e0e0'}" font-family="${sans}" font-size="13"${ch.status === 'deleted' ? ' text-decoration="line-through"' : ''}`);
    text(24 + name.length * 7.2 + 8, y, `${dir}  +${ch.added} -${ch.removed}`, `fill="#8a8a8a" font-family="${sans}" font-size="11"`);
    text(side - 58, y, '✓', `fill="#c5c5c5" font-family="${sans}" font-size="13"`);
    text(side - 40, y, '↺', `fill="#c5c5c5" font-family="${sans}" font-size="13"`);
    text(side - 18, y, letter[ch.status], `fill="${colors[ch.status]}" font-family="${sans}" font-size="12" font-weight="bold"`);
  }
  y += 40;
  o.push(`<rect x="0" y="${y - 16}" width="${side}" height="22" fill="#2d2d2d"/>`);
  text(10, y, '▾ REVIEW COMMENTS', `fill="#e0e0e0" font-family="${sans}" font-size="11" font-weight="bold"`);
  text(side - 10, y, 'Send · Copy · Clear', `fill="#c5c5c5" font-family="${sans}" font-size="10" text-anchor="end"`);
  for (const [t, d] of [['Round the total to cents after the discount.', 'src/cart.js:6'], ['Read the rate from config instead of…', 'src/discount.js:1']]) {
    y += 24;
    text(24, y, '▪', `fill="#75beff" font-family="${sans}" font-size="12"`);
    text(38, y, t, `fill="#e0e0e0" font-family="${sans}" font-size="12"`);
    text(38, y + 14, d, `fill="#8a8a8a" font-family="${sans}" font-size="10"`);
    y += 10;
  }
  y += 34;
  o.push(`<rect x="12" y="${y - 18}" width="${side - 24}" height="28" rx="3" fill="#0e639c"/>`);
  text(side / 2, y, 'Send Review to Agent  →  terminal "claude"', `fill="#ffffff" font-family="${sans}" font-size="12" text-anchor="middle"`);

  // Editor tabs
  const ex = side + 1, ew = W - ex;
  o.push(`<rect x="${ex}" y="${top}" width="${ew}" height="30" fill="#252526"/>`);
  o.push(`<rect x="${ex}" y="${top}" width="330" height="30" fill="#1e1e1e"/>`);
  text(ex + 12, top + 20, `cart.js (baseline #${s.baseline.id} ↔ now)`, `fill="#ffffff" font-family="${sans}" font-size="12"`);
  text(W - 56, top + 20, '✓  ↺', `fill="#c5c5c5" font-family="${sans}" font-size="13"`);
  // Side-by-side rows from the hunks
  const baseLines = s.base.split('\n'); if (baseLines.at(-1) === '') baseLines.pop();
  const curLines = s.cur.split('\n'); if (curLines.at(-1) === '') curLines.pop();
  const rows = [];
  let a = 0, b = 0;
  for (const h of s.hunks) {
    while (a < h.aStart) rows.push({ l: baseLines[a], ln: ++a, r: curLines[b], rn: ++b });
    rows.push({ lens: h });
    const n = Math.max(h.aLen, h.bLen);
    for (let i = 0; i < n; i++) {
      const row = {};
      if (i < h.aLen) { row.l = baseLines[a]; row.ln = ++a; row.del = true; }
      if (i < h.bLen) { row.r = curLines[b]; row.rn = ++b; row.add = true; }
      rows.push(row);
    }
  }
  while (a < baseLines.length || b < curLines.length) rows.push({ l: baseLines[a], ln: a < baseLines.length ? ++a : undefined, r: curLines[b], rn: b < curLines.length ? ++b : undefined });
  const half = ew / 2, lh = 19;
  let ry = top + 54;
  o.push(`<line x1="${ex + half}" y1="${top + 30}" x2="${ex + half}" y2="${H - statusH}" stroke="#444" />`);
  for (const r of rows) {
    if (r.lens) {
      const lx = ex + half + 46;
      const parts = [['✓ Keep', '#4fc1ff'], ['↺ Undo', '#4fc1ff'], ['▪ Comment', '#4fc1ff'], [`agent change +${r.lens.bLen} -${r.lens.aLen}`, '#8a8a8a']];
      let x = lx;
      for (const [t, c] of parts) { text(x, ry - 2, t, `fill="${c}" font-family="${sans}" font-size="11"`); x += t.length * 6.4 + 14; }
      ry += 16;
      continue;
    }
    if (r.del || (r.l === undefined && r.add)) o.push(`<rect x="${ex}" y="${ry - 14}" width="${half}" height="${lh}" fill="${r.del ? '#4b1818' : '#2a2a2a'}"/>`);
    if (r.add || (r.r === undefined && r.del)) o.push(`<rect x="${ex + half}" y="${ry - 14}" width="${half}" height="${lh}" fill="${r.add ? '#1f3d1f' : '#2a2a2a'}"/>`);
    if (r.ln) text(ex + 28, ry, r.ln, `fill="#6e7681" font-family="${mono}" font-size="12" text-anchor="end"`);
    if (r.l !== undefined) text(ex + 40, ry, r.l, `fill="#d4d4d4" font-family="${mono}" font-size="12" xml:space="preserve"`);
    if (r.rn) text(ex + half + 28, ry, r.rn, `fill="#6e7681" font-family="${mono}" font-size="12" text-anchor="end"`);
    if (r.r !== undefined) text(ex + half + 40, ry, r.r, `fill="#d4d4d4" font-family="${mono}" font-size="12" xml:space="preserve"`);
    ry += lh;
  }
  // Status bar
  o.push(`<rect y="${H - statusH}" width="${W}" height="${statusH}" fill="#007acc"/><rect y="${H - 8}" width="${W}" height="8" rx="8" fill="#007acc"/>`);
  text(12, H - 8, `main    ±  ${s.changes.length} agent changes`, `fill="#ffffff" font-family="${sans}" font-size="12"`);
  text(W - 12, H - 8, 'Diff Review for Claude Code and Codex (mock-up)', `fill="#ffffff" font-family="${sans}" font-size="11" text-anchor="end"`);
  o.push('</svg>');
  process.stdout.write(o.join('\n') + '\n');
});
