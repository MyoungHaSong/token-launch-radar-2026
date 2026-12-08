// Prints the fitted model, both held-out tables and the top of the board, so a change to the model can be
// read before the page is rendered: node tools/model-report.ts [snapshot.json]
import { readFileSync } from 'node:fs';
import { loadModel } from '../main.ts';

const file = process.argv[2] ?? '../token-radar/token-radar-01-kit/input/snapshot.json';
const snapshot = JSON.parse(readFileSync(file, 'utf8'));
const KILN = loadModel();
const t0 = performance.now();
const radar = KILN.radar.run(snapshot);
const ms = performance.now() - t0;
const f = (v: number) => (v >= 1e9 ? `${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : `${(v / 1e3).toFixed(0)}K`);

console.log(`run ${ms.toFixed(0)} ms; lanes ${JSON.stringify(radar.lanes)}; fallback years ${radar.fallback.toFixed(2)}; carry weeks ${radar.carryWeeks.toFixed(2)}`);
console.log(`size curve kept ${radar.curveSel.kept.join(',')}; beta ${radar.curve.beta?.map((b: number) => b.toFixed(3)).join(', ')}`);
for (const r of radar.curveSel.table) console.log(`  ${r.label.padEnd(28)} loo x${r.loo.toFixed(2)} wf x${r.wf.toFixed(2)} ${r.verdict}`);
const b = radar.bands;
console.log(`bands p25 ${b.p25.toFixed(2)} p75 ${b.p75.toFixed(2)} held ${(b.held50 * 100).toFixed(0)}% / p10-p90 ${(b.held80 * 100).toFixed(0)}%`);
console.log(`clock tau ${radar.clock.tau} kept ${radar.clock.kept.join(',')} peers ${radar.clock.n} tokened ${radar.clock.tokened}; beta ${radar.clock.F.beta.map((x: number) => x.toFixed(3)).join(', ')}`);
for (const r of radar.clock.table) console.log(`  ${r.label.padEnd(28)} brier ${r.brier.toFixed(4)} auc ${r.auc.toFixed(3)} ${r.verdict}`);
const verdicts: Record<string, number> = {};
for (const r of radar.rows) verdicts[r.farm.verdict] = (verdicts[r.farm.verdict] ?? 0) + 1;
console.log(`verdicts ${JSON.stringify(verdicts)} checksum ${KILN.radar.checksum(radar)}`);
for (const r of radar.rows.slice(0, Number(process.argv[3] ?? 25))) {
  console.log(
    `${String(r.rank).padStart(3)} ${r.lane.padEnd(9)} ${r.p.name.slice(0, 24).padEnd(24)} ${(r.p.category ?? '-').slice(0, 14).padEnd(14)} tvl ${f(r.p.tvl_usd).padStart(7)} 7d ${String(r.p.change_7d?.toFixed(1)).padStart(6)} yrs ${r.years.toFixed(1)} carry ${r.carry.toFixed(2)} if ${f(r.ifLaunch).padStart(7)} odds ${(r.odds * 100).toFixed(0).padStart(3)}% implied ${f(r.implied).padStart(7)} rank ${r.rankRange.join('-')} ${r.farm.verdict} net ${r.farm.net.toFixed(0)} ${r.farm.perHour.toFixed(1)}/h`,
  );
}
