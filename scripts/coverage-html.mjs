#!/usr/bin/env node
// Converts an lcov.info file (from `node --test --experimental-test-coverage
// --test-reporter=lcov`) into a single self-contained coverage/index.html.
// No dependencies. Usage: node scripts/coverage-html.mjs <lcov.info> <out.html> [title]
import fs from 'node:fs';
import path from 'node:path';

const [lcovPath, outPath, title = 'Coverage report'] = process.argv.slice(2);
if (!lcovPath || !outPath) {
  console.error('Usage: node scripts/coverage-html.mjs <lcov.info> <out.html> [title]');
  process.exit(1);
}

const records = [];
let current = null;
for (const line of fs.readFileSync(lcovPath, 'utf8').split(/\r?\n/)) {
  if (line.startsWith('SF:')) current = { file: line.slice(3), lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0, uncovered: [] };
  else if (!current) continue;
  else if (line.startsWith('DA:')) { const [ln, hits] = line.slice(3).split(',').map(Number); if (hits === 0) current.uncovered.push(ln); }
  else if (line.startsWith('LF:')) current.lf = Number(line.slice(3));
  else if (line.startsWith('LH:')) current.lh = Number(line.slice(3));
  else if (line.startsWith('BRF:')) current.brf = Number(line.slice(4));
  else if (line.startsWith('BRH:')) current.brh = Number(line.slice(4));
  else if (line.startsWith('FNF:')) current.fnf = Number(line.slice(4));
  else if (line.startsWith('FNH:')) current.fnh = Number(line.slice(4));
  else if (line === 'end_of_record') { records.push(current); current = null; }
}

const pct = (hit, found) => (found === 0 ? 100 : (hit / found) * 100);
const ranges = (lines) => {
  const out = [];
  for (const n of lines.sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && n === last[1] + 1) last[1] = n; else out.push([n, n]);
  }
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(' ');
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cls = (p) => (p >= 90 ? 'hi' : p >= 75 ? 'mid' : 'lo');
const cell = (p) => `<td class="${cls(p)}">${p.toFixed(2)}%</td>`;

const common = records.length ? path.dirname(records[0].file) : '';
let root = common;
for (const r of records) while (root && !r.file.startsWith(root)) root = path.dirname(root);
records.sort((a, b) => a.file.localeCompare(b.file));

const totals = records.reduce((t, r) => ({
  lf: t.lf + r.lf, lh: t.lh + r.lh, brf: t.brf + r.brf, brh: t.brh + r.brh, fnf: t.fnf + r.fnf, fnh: t.fnh + r.fnh,
}), { lf: 0, lh: 0, brf: 0, brh: 0, fnf: 0, fnh: 0 });

const rows = records.map((r) => `<tr><td class="f">${esc(path.relative(root, r.file).replace(/\\/g, '/'))}</td>${cell(pct(r.lh, r.lf))}${cell(pct(r.brh, r.brf))}${cell(pct(r.fnh, r.fnf))}<td class="u">${esc(ranges(r.uncovered))}</td></tr>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body{font:14px system-ui,sans-serif;margin:24px;color:#1e1b4b}
h1{font-size:20px;margin:0 0 4px}p{color:#555;margin:0 0 16px}
table{border-collapse:collapse;width:100%}th,td{padding:6px 10px;border-bottom:1px solid #e5e7eb;text-align:right}
th{background:#f5f3ff;position:sticky;top:0}td.f,th.f{text-align:left;font-family:ui-monospace,monospace}
td.u{text-align:left;font-family:ui-monospace,monospace;color:#6b7280;font-size:12px}
.hi{background:#ecfdf5}.mid{background:#fffbeb}.lo{background:#fef2f2}tfoot td{font-weight:700;border-top:2px solid #c4b5fd}
</style></head><body>
<h1>${esc(title)}</h1><p>Generated ${new Date().toISOString()} from ${esc(path.basename(lcovPath))}. Root: ${esc(root)}</p>
<table><thead><tr><th class="f">File</th><th>Lines</th><th>Branches</th><th>Functions</th><th class="f">Uncovered lines</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td class="f">All files (${records.length})</td>${cell(pct(totals.lh, totals.lf))}${cell(pct(totals.brh, totals.brf))}${cell(pct(totals.fnh, totals.fnf))}<td></td></tr></tfoot>
</table></body></html>
`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, html);
console.log(`Wrote ${outPath}: lines ${pct(totals.lh, totals.lf).toFixed(2)}%, branches ${pct(totals.brh, totals.brf).toFixed(2)}%, functions ${pct(totals.fnh, totals.fnf).toFixed(2)}% over ${records.length} files`);
