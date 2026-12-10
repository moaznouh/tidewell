import { launch, URL, SEED } from './lib.mjs';
// usage: node scripts/shoot.mjs <round> [desktop|mobile|reduced]
const round = process.argv[2] || 'r1';
const only = process.argv[3];
const b = await launch();
const errs = [];
const sizes = {
  desktop: { vp: { width: 1440, height: 900 } },
  mobile: { vp: { width: 390, height: 844 }, mobile: true },
  reduced: { vp: { width: 1440, height: 900 }, reduced: true },
};
for (const [name, cfg] of Object.entries(sizes)) {
  if (only && only !== name) continue;
  const ctx = await b.newContext({ viewport: cfg.vp, deviceScaleFactor: cfg.mobile ? 2 : 1, hasTouch: !!cfg.mobile, isMobile: !!cfg.mobile, reducedMotion: cfg.reduced ? 'reduce' : 'no-preference' });
  await ctx.addInitScript((seed) => localStorage.setItem('tidewell.tides.v1', seed), SEED);
  const pg = await ctx.newPage();
  pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(name + ' ' + m.type() + ' ' + m.text()); });
  pg.on('pageerror', (e) => errs.push(name + ' pageerror ' + e.message));
  const out = (n) => `screenshots/${round}-${name}-${n}.png`;
  await pg.goto(URL, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(3500);
  await pg.screenshot({ path: out('01-start') });
  if (!cfg.mobile) {
    const m = pg.locator('.marks .m').nth(-3);
    await m.hover(); await pg.waitForTimeout(500);
    await pg.screenshot({ path: out('01b-marks-hover'), clip: { x: 0, y: 760, width: 760, height: 140 } });
    await pg.mouse.move(700, 300);
  }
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
  const secs = ['#idea', '.sky-read', '#depths', '.rows', '.voices', '.built', '.price', '.foot'];
  let i = 0;
  for (const s of secs) {
    await pg.evaluate((sel) => { const el = document.querySelector(sel); window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - (sel === '#idea' ? 0 : 20), behavior: 'instant' }); }, s);
    await pg.waitForTimeout(2200);
    await pg.screenshot({ path: out(`07-landing-${++i}-${s.replace(/[^a-z]/g, '')}`) });
  }
  // pause state
  await pg.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await pg.waitForTimeout(1200);
  await pg.click('#demo'); // demo off, real time
  await pg.click('#begin'); await pg.waitForTimeout(2500);
  await pg.click('#pause'); await pg.waitForTimeout(3500);
  await pg.screenshot({ path: out('08-pause') });
  await ctx.close();
}
console.log(errs.join('\n') || 'no console errors');
await b.close();
