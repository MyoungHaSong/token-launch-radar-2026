// Renders the dashboard written by `main.ts --preview` in headless Chromium and saves the hand-in
// screenshots (1-board, 2-detail, 3-filtered, 4-model) as JPEGs within the gate's limits.
//   node main.ts --input <snapshot> --output out --preview && node tools/shoot.mjs out screenshots
import { createServer } from 'node:http';
import { readFileSync, mkdirSync, statSync } from 'node:fs';
import { resolve, extname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/choo2/.cache/plannet-stats-visible-verify/node_modules/entry.cjs');
const { chromium } = require('playwright');
const root = resolve(process.argv[2] ?? 'out');
const dest = resolve(process.argv[3] ?? 'screenshots');
const only = process.argv[4];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const server = createServer((req, res) => {
  try {
    const path = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' });
    res.end(readFileSync(path));
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const port = server.address().port;

// Byte budgets: the dossier carries every image as base64 (4/3 of its bytes) beside up to 64 KiB of source,
// and must stay within 1.5 MiB, so the four images share about 1,060 KB; the cover gets the largest slice.
const SHOTS = [
  { name: '1-board.jpg', hash: 'board', w: 1440, h: 1440, max: 310_000 },
  { name: '2-detail.jpg', click: 'tbody tr', w: 1440, h: 1100, max: 255_000 },
  { name: '3-filtered.jpg', hash: 'board?lane=early&sort=hour&asc=0', w: 1440, h: 1100, scroll: '#tabs', max: 255_000 },
  { name: '4-model.jpg', hash: 'evidence', w: 1440, h: 1100, max: 240_000 },
];

const browser = await chromium.launch({ headless: true, args: ['--disable-dev-shm-usage'] });
const problems = [];
try {
  mkdirSync(dest, { recursive: true });
  for (const shot of SHOTS) {
    if (only && !shot.name.startsWith(only)) continue;
    const page = await browser.newPage({ viewport: { width: shot.w, height: shot.h }, deviceScaleFactor: 1 });
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && problems.push(`${shot.name}: ${m.text()}`));
    page.on('pageerror', (e) => problems.push(`${shot.name}: ${e.message}`));
    page.on('request', (r) => !r.url().startsWith(`http://localhost:${port}/`) && problems.push(`${shot.name}: external request ${r.url()}`));
    await page.goto(`http://localhost:${port}/dashboard/index.html#board`);
    await page.waitForSelector('tbody tr');
    if (shot.click) await page.click(shot.click);
    else await page.evaluate((h) => (location.hash = h), shot.hash);
    await page.waitForTimeout(400);
    if (shot.scroll) await page.$eval(shot.scroll, (n) => window.scrollTo(0, n.getBoundingClientRect().top + window.scrollY - 8));
    await page.waitForTimeout(200);
    const out = join(dest, shot.name);
    let quality = 90;
    for (;;) {
      await page.screenshot({ path: out, type: 'jpeg', quality });
      const size = statSync(out).size;
      if (size <= shot.max) break;
      if (quality <= 50) throw new Error(`${shot.name}: ${size} B at q${quality}, over its ${shot.max} B budget`);
      quality -= 3;
    }
    console.log(`${shot.name} ${shot.w}x${shot.h} q${quality} ${statSync(out).size} B`);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  console.log(`PROBLEMS\n${problems.join('\n')}`);
  process.exitCode = 1;
} else console.log('0 console errors, 0 warnings, 0 external requests');
