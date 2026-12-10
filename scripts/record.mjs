import { launch, URL, SEED } from './lib.mjs';
import fs from 'fs';
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, recordVideo: { dir: 'recording/raw', size: { width: 1440, height: 900 } } });
await ctx.addInitScript((seed) => {
  localStorage.setItem('tidewell.tides.v1', seed);
  addEventListener('DOMContentLoaded', () => {
    const c = document.createElement('div');
    c.style.cssText = 'position:fixed;z-index:9999;left:0;top:0;width:18px;height:18px;margin:-9px 0 0 -9px;border-radius:50%;border:1.5px solid #fff;background:rgba(255,255,255,.18);pointer-events:none;transition:transform .12s;';
    document.body.appendChild(c);
    addEventListener('pointermove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; });
    addEventListener('pointerdown', () => (c.style.transform = 'scale(.7)'));
    addEventListener('pointerup', () => (c.style.transform = 'scale(1)'));
  });
}, SEED);
const T0 = Date.now(); const mark = (n) => console.log(n, ((Date.now() - T0) / 1000).toFixed(1));
const pg = await ctx.newPage();
await pg.goto(URL, { waitUntil: 'networkidle' });
await pg.mouse.move(700, 450);
await pg.waitForTimeout(1900);
// choose a duration, then nudge the water line
await pg.click('.mode[data-min="50"]', { delay: 80 }); await pg.waitForTimeout(700);
const wl = await pg.locator('#waterline').boundingBox();
await pg.mouse.move(wl.x + wl.width / 2, wl.y + wl.height / 2);
await pg.mouse.down();
for (let i = 0; i <= 12; i++) { await pg.mouse.move(wl.x + wl.width / 2, wl.y + wl.height / 2 - i * 2.4); await pg.waitForTimeout(30); }
await pg.mouse.up(); await pg.waitForTimeout(500);
await pg.click('.mode[data-min="50"]', { delay: 60 });
await pg.click('#demo', { delay: 60 }); await pg.waitForTimeout(500);
mark('begin'); await pg.click('#begin', { delay: 80 });
await pg.mouse.move(1000, 700, { steps: 8 });
await pg.waitForTimeout(26600);   // day to night, wave arrives
mark('card');
await pg.waitForTimeout(1600);
await pg.click('#closeCard', { delay: 80 }).catch(() => {});
await pg.waitForTimeout(900);
mark('scroll');
const jump = async (sel, off = 20) => { await pg.evaluate(([q, o]) => scrollTo({ top: document.querySelector(q).getBoundingClientRect().top + scrollY - o, behavior: 'smooth' }), [sel, off]); };
await jump('#idea', 0); await pg.waitForTimeout(2600);
await jump('.rows', 60); await pg.waitForTimeout(3600);
await pg.mouse.move(1180, 420, { steps: 10 }); await pg.waitForTimeout(1500);
await jump('.price', 0); await pg.waitForTimeout(4200);
mark('end'); await pg.waitForTimeout(300);
await ctx.close(); await b.close();
const f = fs.readdirSync('recording/raw').filter((x) => x.endsWith('.webm')).map((x) => `recording/raw/${x}`).sort((a, z) => fs.statSync(z).mtimeMs - fs.statSync(a).mtimeMs)[0];
fs.copyFileSync(f, 'recording/tidewell-raw.webm'); console.log(f);
