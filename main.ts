// KILN, a pre-token launch radar (Node 22, standard library only).
//
// Reads the sealed snapshot (/input/snapshot.json, or --input <file|dir>), runs the model that lives in
// dashboard/model/ (the same six scripts the page runs, so the board and the page cannot disagree), writes
// /output/board.json and /output/data.js, copies dashboard/ and screenshots/, and writes dossier.json with
// the vendored make.fun library. Outside the grader: MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
export const MODEL_FILES = ['stats.js', 'universe.js', 'size-curve.js', 'token-clock.js', 'farm-plan.js', 'radar.js'];
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`kiln: ${message}\n`);
  process.exit(1);
}

/** The page's model, loaded into one sandbox exactly as the browser loads its <script> tags. */
export function loadModel(): any {
  const context = createContext({});
  for (const file of MODEL_FILES) runInContext(readFileSync(join(here, 'dashboard', 'model', file), 'utf8'), context, { filename: file });
  return runInContext('globalThis.KILN', context);
}

/** board.json rows: the gate's five fields plus the figures behind each value, as the page shows them. */
export function boardRows(KILN: any, radar: any): any[] {
  return radar.rows.map((row: any) => ({
    rank: row.rank,
    slug: row.p.slug,
    name: row.p.name,
    implied_value_usd: row.implied,
    farm_steps: row.steps.map(KILN.farm.stepLine),
    lane: row.lane,
    category: row.p.category,
    tvl_usd: row.p.tvl_usd,
    change_7d: row.p.change_7d,
    years_without_token: Math.round(row.years * 100) / 100,
    tvl_at_launch_usd: Math.round(row.tvlLaunch),
    value_if_launched_usd: Math.round(row.ifLaunch),
    launch_odds_12m: Math.round(row.odds * 10000) / 10000,
    implied_p25_p75_usd: row.band.map(Math.round),
    rank_p10_p90: row.rankRange,
    farm_verdict: row.farm.verdict,
    farm_net_usd: Math.round(row.farm.net * 100) / 100,
  }));
}

/** Why a board is not one the gate takes, or null. */
function boardIssue(rows: any[], snapshot: any): string | null {
  const slugs = new Set(rows.map((r) => r.slug));
  const known = new Set(snapshot.protocols.map((p: any) => p.slug));
  if (rows.length < 100 || rows.length > 4000) return `${rows.length} rows; the gate takes 100 to 4,000`;
  if (slugs.size !== rows.length) return 'a slug appears twice';
  const invented = rows.filter((r) => !known.has(r.slug));
  if (invented.length) return `slugs not in the snapshot: ${invented.slice(0, 3).map((r) => r.slug).join(', ')}`;
  const missing = snapshot.watchlist.filter((s: string) => !slugs.has(s));
  if (missing.length) return `the board misses watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.rank !== i + 1) return `row ${i + 1} has rank ${r.rank}`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) return `${r.slug} has implied value ${r.implied_value_usd}`;
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) return `rank ${i + 1} is worth more than rank ${i}`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `${r.slug} has a farm step of ${s.trim().length} characters`;
  }
  if (rows[0].implied_value_usd === rows[rows.length - 1].implied_value_usd) return 'every row shares one implied value';
  return null;
}

/** Copy a directory tree's regular files, skipping dot names. */
function copyTree(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    const st = statSync(path);
    if (st.isDirectory()) copied.push(...copyTree(path, join(to, name)).map((n) => `${name}/${n}`));
    else if (st.isFile()) {
      copyFileSync(path, join(to, name));
      copied.push(name);
    }
  }
  return copied;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const inputArg = arg('input', '/input');
  const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
  if (!existsSync(inputFile)) fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount /input`);
  const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
  const snapshot = JSON.parse(readFileSync(inputFile, 'utf8'));

  const KILN = loadModel();
  const radar = KILN.radar.run(snapshot);
  const rows = boardRows(KILN, radar);
  const issue = boardIssue(rows, snapshot);
  if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`);
  const checksum = KILN.radar.checksum(radar);

  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'board.json'), `${JSON.stringify({ model: KILN.radar.VERSION, as_of: snapshot.as_of, checksum, rows })}\n`);
  // The page refits from the snapshot itself and prints its checksum beside this one.
  writeFileSync(join(out, 'data.js'), `window.KILN_DATA=${JSON.stringify({ checksum, board_rows: rows.length, snapshot })};\n`);

  const pages = copyTree(join(here, 'dashboard'), join(out, 'dashboard'));
  // --preview stops here: tools/shoot.mjs renders the screenshots from this page before they exist.
  if (process.argv.includes('--preview')) {
    process.stdout.write(`kiln: preview of ${rows.length} rows written to ${out} (checksum ${checksum})\n`);
    process.exit(0);
  }
  const shots = copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
  if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images; hand in 3 or 4`);
  for (const name of shots) if (!IMAGE_NAME.test(name)) fail(`screenshots/${name} is not a dossier image name`);

  writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));
  const lanes = radar.lanes;
  process.stdout.write(
    `kiln: ${snapshot.protocols.length} protocols -> ${rows.length} ranked (watchlist ${lanes.watchlist}, off-list ${lanes.offlist ?? 0}, early ${lanes.early ?? 0}), ` +
      `${lanes.comp} priced comps, ${lanes.traded ?? 0} other traded, ${lanes.aside ?? 0} set aside; checksum ${checksum}\n` +
      `kiln: wrote board.json, data.js, dashboard/ (${pages.length} files), screenshots/ (${shots.length}) and dossier.json to ${out}\n`,
  );
}
