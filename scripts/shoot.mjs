import { launch, URL, SEED } from './lib.mjs';
const round = process.argv[2] || 'r1';
const only = process.argv[3];
const b = await launch();
const errs = [];
const sizes = { desktop: { width: 1440, height: 900 }, mobile: { width: 390, height: 844 } };
for (const [name, vp] of Object.entries(sizes)) {
  if (only && only !== name) continue;
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: name === 'mobile' ? 2 : 1, hasTouch: name === 'mobile', isMobile: name === 'mobile' });
  await ctx.addInitScript((seed) => localStorage.setItem('tidewell.tides.v1', seed), SEED);
  const pg = await ctx.newPage();
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(name + ' ' + m.text()); });
  pg.on('pageerror', (e) => errs.push(name + ' pageerror ' + e.message));
  const out = (n) => `screenshots/${round}-${name}-${n}.png`;
  await pg.goto(URL, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(3500);
  await pg.screenshot({ path: out('01-start') });
  await pg.click('#demo');
  await pg.click('#begin');
  const t0 = Date.now();
  const at = async (sec, n) => { const w = sec * 1000 - (Date.now() - t0); if (w > 0) await pg.waitForTimeout(w); await pg.screenshot({ path: out(n) }); };
  await at(7, '02-mid');
  await at(12, '03-golden');
  await at(17.5, '04-night');
  await at(24.8, '05-wave');
  await at(31, '06-card');
  console.log(name, 'fps', JSON.stringify(await pg.evaluate(() => window.__tidewell.scene?.lastReport)));
  await pg.click('#closeCard');
  await pg.waitForTimeout(1500);
  const secs = ['#idea', '.sky-read', '#depths', '.voices', '.built', '.price', '.foot'];
  let i = 0;
  for (const s of secs) {
    await pg.evaluate((sel) => { const el = document.querySelector(sel); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - (sel === '#idea' ? 0 : 20), behavior: 'instant' }); }, s);
    await pg.waitForTimeout(1800);
    await pg.screenshot({ path: out(`07-landing-${++i}-${s.replace(/[^a-z]/g, '')}`) });
  }
  await ctx.close();
}
console.log(errs.join('\n') || 'no console errors');
await b.close();
