// Runs main.ts twice into fresh directories under a 120 s / 1 GiB budget, then checks what the gate checks:
// identical bytes, board shape and order, watchlist coverage, farm steps, no network address in the page,
// screenshot sizes and dimensions, and whether the dossier's source text holds every dashboard file whole.
//   node tools/verify.mjs <snapshot.json>
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const snap = resolve(process.argv[2] ?? '../token-radar/token-radar-01-kit/input/snapshot.json');
const repo = resolve(import.meta.dirname, '..');
const fails = [];
const check = (ok, what) => (ok ? console.log(`pass  ${what}`) : (fails.push(what), console.log(`FAIL  ${what}`)));

function tree(dir, base = '') {
  return readdirSync(join(dir, base), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tree(dir, join(base, e.name)) : [join(base, e.name)])).sort();
}
const digest = (dir) => createHash('sha256').update(tree(dir).map((f) => `${f}\0${createHash('sha256').update(readFileSync(join(dir, f))).digest('hex')}`).join('\n')).digest('hex');

const runs = [];
for (const name of ['/tmp/kiln-run-a', '/tmp/kiln-run-b']) {
  rmSync(name, { recursive: true, force: true });
  const t0 = Date.now();
  // ulimit -v starves Node's WebAssembly type stripper, so the memory cap is measured (peak RSS) instead.
  const log = execFileSync('bash', ['-c', `/usr/bin/time -f 'peak %M KiB' timeout 120 node --max-old-space-size=900 main.ts --input "${snap}" --output "${name}" 2>&1`], { cwd: repo, encoding: 'utf8' });
  process.stdout.write(log);
  runs.push({ dir: name, ms: Date.now() - t0, kib: Number((log.match(/peak (\d+) KiB/) || [])[1]) });
}
check(digest(runs[0].dir) === digest(runs[1].dir), `two runs write identical bytes (${runs.map((r) => `${r.ms} ms`).join(', ')})`);
check(runs.every((r) => r.ms < 60000 && r.kib < 512 * 1024), `each run under half the 120 s and 1024 MB budget (peak ${runs.map((r) => Math.round(r.kib / 1024)).join(', ')} MiB)`);

const out = runs[0].dir;
const snapshot = JSON.parse(readFileSync(snap, 'utf8'));
const board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
const rows = board.rows;
const known = new Set(snapshot.protocols.map((p) => p.slug));
check(rows.length >= 100 && rows.length <= 4000, `${rows.length} board rows`);
check(rows.every((r, i) => r.rank === i + 1 && known.has(r.slug) && r.name && Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0), 'ranks 1..N, snapshot slugs, names, positive whole values');
check(rows.every((r, i) => i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd) && rows[0].implied_value_usd !== rows.at(-1).implied_value_usd, 'implied value never rises with rank and is not one value');
const slugs = new Set(rows.map((r) => r.slug));
check(slugs.size === rows.length && snapshot.watchlist.every((s) => slugs.has(s)), `watchlist ${snapshot.watchlist.filter((s) => slugs.has(s)).length}/${snapshot.watchlist.length} covered`);
check(rows.every((r) => r.farm_steps.length >= 3 && r.farm_steps.length <= 12 && r.farm_steps.every((s) => s.trim().length >= 20 && s.trim().length <= 600)), 'farm steps: 3-12 strings of 20-600 characters');
check(rows.every((r) => !snapshot.protocols.find((p) => p.slug === r.slug).gecko_id && !snapshot.protocols.find((p) => p.slug === r.slug).symbol), 'every ranked row records no token');

const dash = tree(join(out, 'dashboard'));
const NET = /https?:\/\//i;
const offenders = dash.filter((f) => {
  const text = readFileSync(join(out, 'dashboard', f), 'utf8');
  if (f.endsWith('.css')) return NET.test(text);
  if (f.endsWith('.html')) return /\s[a-z-]+\s*=\s*["']?\s*https?:/i.test(text) || /<style[\s\S]*https?:/i.test(text);
  if (f.endsWith('.js')) return /(import|from|require\s*\()\s*\(?\s*["'`]https?:/i.test(text);
  return false;
});
check(offenders.length === 0, `no network address in page attributes, CSS or imports (${offenders.join(', ') || 'none'})`);
const srcBytes = dash.filter((f) => /\.(html|css|js|json|mjs|svg|md|txt)$/.test(f)).reduce((s, f) => s + statSync(join(out, 'dashboard', f)).size, 0);
const dossier = JSON.parse(readFileSync(join(out, 'dossier.json'), 'utf8'));
// The judge reads dossier.text: every source file must sit in it whole, or the judge reads a cut page.
const cut = dash.filter((f) => /\.(html|css|js|json|mjs|svg|md|txt)$/.test(f) && !dossier.text.includes(readFileSync(join(out, 'dashboard', f), 'utf8')));
check(cut.length === 0, `every dashboard file whole in the judge's text (${srcBytes} B source, text ${Buffer.byteLength(dossier.text)} of 65,536 B${cut.length ? `; cut: ${cut.join(', ')}` : ''})`);
console.log(`      dossier.json ${statSync(join(out, 'dossier.json')).size} B (cap 1,572,864)`);
check(statSync(join(out, 'dossier.json')).size <= 1572864, 'dossier within 1.5 MiB');
for (const f of tree(join(out, 'screenshots'))) {
  const b = readFileSync(join(out, 'screenshots', f));
  let w = 0;
  let h = 0;
  for (let i = 2; i < b.length; ) {
    if (b[i] !== 0xff) break;
    const m = b[i + 1];
    const len = b.readUInt16BE(i + 2);
    if (m >= 0xc0 && m <= 0xc2) {
      h = b.readUInt16BE(i + 5);
      w = b.readUInt16BE(i + 7);
      break;
    }
    i += 2 + len;
  }
  check(b.length <= 512 * 1024 && Math.max(w, h) <= 1440 && Math.min(w, h) >= 800, `screenshot ${f} ${w}x${h} ${b.length} B`);
}
console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
process.exitCode = fails.length ? 1 : 0;
