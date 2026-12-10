import { launch, URL } from './lib.mjs';
const b = await launch();
const raf = `new Promise(res=>{let n=0,t0=performance.now(),min=1e9,last=t0;const f=t=>{n++;min=Math.min(min,1000/(t-last));last=t;if(t-t0<8000)requestAnimationFrame(f);else res({fps:+(n*1000/(t-t0)).toFixed(1),worst:+min.toFixed(1)})};requestAnimationFrame(f)})`;
for (const [name, vp, dpr, mobile] of [['desktop 1440x900 dpr1', { width: 1440, height: 900 }, 1, false], ['desktop 1440x900 dpr2', { width: 1440, height: 900 }, 2, false], ['mobile 390x844 dpr3', { width: 390, height: 844 }, 3, true]]) {
  for (const throttle of [1, 4]) {
    const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile });
    const pg = await ctx.newPage();
    const cdp = await ctx.newCDPSession(pg);
    await pg.goto(URL, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1500);
    if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await pg.click('#begin'); await pg.waitForTimeout(500);
    const r = await pg.evaluate(raf);
    const q = await pg.evaluate(() => window.__tidewell.scene.lastReport);
    console.log(name, throttle > 1 ? `cpu x${throttle}` : 'no throttle', JSON.stringify(r), 'quality', JSON.stringify({ scale: +q.scale.toFixed(2), detail: q.quality }));
    await ctx.close();
  }
}
await b.close();

// landing: windows (three live portals) and the finale sea
const b2 = await launch();
for (const [name, vp, dpr, mobile, sel] of [['desktop depths', { width: 1440, height: 900 }, 2, false, '.rows'], ['desktop finale', { width: 1440, height: 900 }, 2, false, '.price'], ['mobile depths', { width: 390, height: 844 }, 3, true, '.rows'], ['mobile finale', { width: 390, height: 844 }, 3, true, '.price']]) {
  const ctx = await b2.newContext({ viewport: vp, deviceScaleFactor: dpr, hasTouch: mobile, isMobile: mobile });
  const pg = await ctx.newPage();
  await pg.goto(URL, { waitUntil: 'networkidle' }); await pg.waitForTimeout(1000);
  await pg.evaluate((s) => scrollTo({ top: document.querySelector(s).getBoundingClientRect().top + scrollY - 20, behavior: 'instant' }), sel);
  await pg.waitForTimeout(1500);
  const r = await pg.evaluate(raf);
  const f0 = await pg.evaluate(() => window.__portals.frames);
  await pg.waitForTimeout(1000);
  const f1 = await pg.evaluate(() => window.__portals.frames);
  const main = await pg.evaluate(() => document.getElementById('sea') ? 'main canvas paused offscreen' : '');
  console.log(name, 'dpr', dpr, JSON.stringify(r), 'portal paints/s', f1 - f0);
  await ctx.close();
}
await b2.close();
