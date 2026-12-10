import { launch, URL, SEED } from './lib.mjs';
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript((seed) => localStorage.setItem('tidewell.tides.v1', seed), SEED);
const pg = await ctx.newPage();
await pg.goto(URL, { waitUntil: 'networkidle' }); await pg.waitForTimeout(2500);
await pg.click('#demo'); await pg.click('#begin'); const t0 = Date.now();
const ts = (process.argv[2] || '21,22.5,24,25.5,27,28.5').split(',').map(Number);
for (const [i, t] of ts.entries()) { const w = t * 1000 - (Date.now() - t0); if (w > 0) await pg.waitForTimeout(w); await pg.screenshot({ path: `/tmp/w${i}.png` }); }
await b.close();
