// Action script for _tools/record-with-audio.mjs: sound on, mode select, water-line ticks, begin bell, pause hush, finish wave, card.
export const options = { duration: 30 };
const SEED = JSON.stringify([[1,25,1],[1,50,1],[0.9,25,1],[2,90,1],[2,25,0],[3,50,1],[3,25,1],[4,25,1],[5,90,1],[5,50,1],[6,25,1],[7,50,1],[7,25,1],[8,90,1]].map(([d,m,done]) => ({ at: Date.now() - (9 - d) * 864e5, min: m, done: !!done })));
export default async function (p, h) {
  await p.evaluate((seed) => localStorage.setItem('tidewell.tides.v1', seed), SEED);
  await p.reload({ waitUntil: 'networkidle' });
  await p.waitForTimeout(2600); // intro settles
  await p.click('#sound'); await h.audioReady();
  await p.mouse.move(700, 450);
  await p.waitForTimeout(1800);   // surf swells in
  h.mark();
  await p.click('.mode[data-min="50"]', { delay: 60 }); await p.waitForTimeout(450);
  const wl = await p.locator('#waterline').boundingBox();
  await p.mouse.move(wl.x + wl.width / 2, wl.y + wl.height / 2); await p.mouse.down();
  for (let i = 0; i <= 14; i++) { await p.mouse.move(wl.x + wl.width / 2, wl.y + wl.height / 2 - i * 2.2); await p.waitForTimeout(40); }
  for (let i = 14; i >= 6; i--) { await p.mouse.move(wl.x + wl.width / 2, wl.y + wl.height / 2 - i * 2.2); await p.waitForTimeout(40); }
  await p.mouse.up(); await p.waitForTimeout(250);
  await p.click('#demo', { delay: 60 });
  await p.click('#begin', { delay: 80 });
  await p.mouse.move(1000, 700, { steps: 8 });
  await p.waitForTimeout(6000);
  await p.click('#pause', { delay: 60 }); await p.waitForTimeout(1100);
  await p.click('#pause', { delay: 60 });
  await p.waitForTimeout(30000);
}
