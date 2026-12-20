// Turns coloured terminal output (stdin) into a self-contained SVG: node scripts/demo.mjs | node scripts/svg.mjs > docs/demo.svg
const COLORS = { 31: '#ff6b6b', 32: '#5af78e', 33: '#f3f99d', 35: '#ff92df', 36: '#8be9fd' };
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', d => (input += d));
process.stdin.on('end', () => {
  const maxLines = Number(process.argv[2] || 60);
  const lines = input.replace(/\n+$/, '').split('\n').slice(0, maxLines);
  const lineH = 18, charW = 7.8, top = 40;
  const width = Math.ceil(Math.max(...lines.map(l => l.replace(/\x1b\[[0-9;]*m/g, '').length)) * charW + 40);
  const height = top + lines.length * lineH + 12;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="permission-rules-debugger terminal demo">`);
  out.push(`<rect width="${width}" height="${height}" rx="8" fill="#16181d"/>`);
  out.push(`<circle cx="18" cy="16" r="6" fill="#ff5f56"/><circle cx="38" cy="16" r="6" fill="#ffbd2e"/><circle cx="58" cy="16" r="6" fill="#27c93f"/>`);
  out.push(`<g font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace" font-size="13" xml:space="preserve">`);
  lines.forEach((line, i) => {
    const y = top + i * lineH;
    const parts = [];
    let fill = '#e6e6e6', bold = false, dim = false;
    const re = /\x1b\[([0-9;]*)m/g;
    let last = 0, m;
    const flush = text => {
      if (!text) return;
      const f = dim ? '#8a8f98' : fill;
      parts.push(`<tspan fill="${f}"${bold ? ' font-weight="bold"' : ''}>${esc(text)}</tspan>`);
    };
    while ((m = re.exec(line))) {
      flush(line.slice(last, m.index));
      last = re.lastIndex;
      for (const code of m[1].split(';').map(Number)) {
        if (code === 0) { fill = '#e6e6e6'; bold = false; dim = false; }
        else if (code === 1) bold = true;
        else if (code === 2) dim = true;
        else if (COLORS[code]) fill = COLORS[code];
      }
    }
    flush(line.slice(last));
    if (line.startsWith('$ ')) out.push(`<text x="16" y="${y}" fill="#8be9fd" font-weight="bold">${esc(line)}</text>`);
    else out.push(`<text x="16" y="${y}">${parts.join('')}</text>`);
  });
  out.push('</g></svg>');
  process.stdout.write(out.join('\n') + '\n');
});
