import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { skyAt, horizonAt, toCss } from './palette';
import { Portals } from './portals';

gsap.registerPlugin(ScrollTrigger);

export function initLanding(opts: { reduced: boolean; pick: (m: number) => void }) {
  const { reduced, pick } = opts;

  // sky strip: a panorama of a whole session, horizon rising left to right, painted smooth on a canvas
  const strip = document.getElementById('strip')!;
  const sc = document.createElement('canvas'); sc.setAttribute('aria-hidden', 'true'); sc.style.cssText = 'display:block;width:100%;height:100%';
  strip.appendChild(sc);
  const paintStrip = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const W = Math.max(2, Math.round(strip.clientWidth * dpr)), H = Math.max(2, Math.round(strip.clientHeight * dpr));
    sc.width = W; sc.height = H;
    const g = sc.getContext('2d')!;
    for (let x = 0; x < W; x++) {
      const p = x / (W - 1), k = skyAt(p);
      const hy = (1 - horizonAt(p)) * H + Math.sin(p * 38) * H * 0.006;
      const sky = g.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, toCss(k.top)); sky.addColorStop(0.55, toCss(k.mid)); sky.addColorStop(1, toCss(k.hor));
      g.fillStyle = sky; g.fillRect(x, 0, 1.5, hy);
      const sea = g.createLinearGradient(0, hy, 0, H);
      sea.addColorStop(0, toCss(k.shallow)); sea.addColorStop(1, toCss(k.deep));
      g.fillStyle = sea; g.fillRect(x, hy, 1.5, H - hy);
    }
  };
  paintStrip();
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = window.setTimeout(paintStrip, 150); });
  const marks = document.getElementById('stripMarks')!;
  const stops: [number, string][] = [[0, 'Noon'], [0.34, 'Afternoon'], [0.6, 'Golden hour'], [0.77, 'Dusk'], [1, 'Night']];
  marks.innerHTML = stops.map(([p, n], i) => `<li style="left:${p * 100}%;${i === stops.length - 1 ? 'transform:translateX(-100%);border-left:0;border-right:1px solid rgba(243,240,230,.3);padding:12px 8px 0 0;text-align:right' : ''}"><b>${Math.round(p * 50)}</b>${n}</li>`).join('');

  // live windows: each depth shows the light it ends in; the last section sinks from dusk into night as you scroll
  let portals: Portals | null = null;
  try { portals = new Portals(reduced); } catch { portals = null; }
  (window as unknown as { __portals: unknown }).__portals = portals;
  if (portals?.ok) {
    document.querySelectorAll<HTMLElement>('.row').forEach((row) => {
      const cv = row.querySelector('canvas') as HTMLCanvasElement;
      const p = Number(row.dataset.p), h = Number(row.dataset.h);
      const it = portals!.add(cv, { p, horizon: h, scale: 0.7, fps: 30, oct: 2, clouds: 2 });
      if (!reduced) {
        const lift = () => (it.target = Math.min(1, p + 0.16)), rest = () => (it.target = p);
        row.addEventListener('pointerenter', lift); row.addEventListener('pointerleave', rest);
        row.addEventListener('focusin', lift); row.addEventListener('focusout', rest);
      }
    });
    const fin = document.getElementById('finale') as HTMLCanvasElement;
    const fit = portals.add(fin, { p: reduced ? 0.9 : 0.7, horizon: 0.4, scale: 0.55, fps: 30, oct: 2, clouds: 2, mirror: true });
    fit.ease = 5;
    if (!reduced) ScrollTrigger.create({ trigger: '.price', start: 'top 85%', end: 'bottom bottom', onUpdate: (st) => (fit.target = 0.7 + 0.3 * st.progress) });
  } else {
    document.querySelectorAll('.win canvas, #finale').forEach((c) => c.remove());
  }

  document.querySelectorAll<HTMLElement>('.row-go').forEach((b) => b.addEventListener('click', () => pick(Number(b.dataset.min))));

  // waitlist, local only
  const form = document.getElementById('wait') as HTMLFormElement;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = (document.getElementById('email') as HTMLInputElement).value.trim();
    const note = document.getElementById('waitNote')!;
    if (!/^\S+@\S+\.\S+$/.test(v)) { note.textContent = 'That does not look like an email yet.'; return; }
    note.textContent = 'You are on the shore. (Concept project, so nothing was sent.)';
    (document.getElementById('email') as HTMLInputElement).value = '';
  });

  // depth rail: the water level of the page
  const rail = document.createElement('div'); rail.className = 'rail'; rail.setAttribute('aria-hidden', 'true'); rail.innerHTML = '<i></i>'; document.body.appendChild(rail);
  const fill = rail.querySelector('i') as HTMLElement;
  ScrollTrigger.create({ trigger: '.story', start: 'top 60%', end: 'bottom bottom', onToggle: (st) => rail.classList.toggle('on', st.isActive), onUpdate: (st) => (fill.style.transform = `scaleY(${st.progress.toFixed(3)})`) });

  // manifesto words
  const man = document.getElementById('manifesto')!;
  const words = man.textContent!.trim().split(/\s+/);
  man.setAttribute('aria-label', words.join(' '));
  man.innerHTML = words.map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
  // the idea section floods slowly as you read it
  const idea = document.getElementById('idea')!;
  const tide = document.createElement('div'); tide.className = 'tide'; tide.setAttribute('aria-hidden', 'true');
  const wave = (amp: number, ph: number) => { let d = 'M0 40'; for (let x = 0; x <= 2400; x += 40) d += ` L${x} ${(40 + Math.sin(x / 1200 * Math.PI * 2 * 2 + ph) * amp).toFixed(1)}`; return d + ' L2400 800 L0 800Z'; };
  tide.innerHTML = `<svg viewBox="0 0 2400 800" preserveAspectRatio="none"><defs><linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d6e7a" stop-opacity=".5"/><stop offset=".35" stop-color="#0f4252" stop-opacity=".55"/><stop offset="1" stop-color="#0a2a35" stop-opacity=".2"/></linearGradient></defs><path class="tw tw2" d="${wave(11, 1.6)}" fill="#2b8a93" fill-opacity=".14"/><path class="tw tw1" d="${wave(14, 0)}" fill="url(#tg)"/></svg>`;
  idea.prepend(tide);
  const level = gsap.quickSetter(tide, 'yPercent');
  level(reduced ? 55 : 100);
  if (reduced) return;
  ScrollTrigger.create({ trigger: idea, start: 'top 85%', end: 'bottom 55%', scrub: true, onUpdate: (st) => level(100 - st.progress * 62) });

  gsap.fromTo(man.querySelectorAll('.w'), { opacity: 0.16 }, {
    opacity: 1, stagger: 0.06, ease: 'none',
    scrollTrigger: { trigger: man, start: 'top 78%', end: 'bottom 48%', scrub: 0.6 },
  });

  // mask-rise for section titles, once
  document.querySelectorAll<HTMLElement>('.h2, .price-line').forEach((h) => {
    const parts = h.innerHTML.split(/<br\s*\/?>/);
    h.innerHTML = parts.map((l) => `<span style="display:block;overflow:hidden;padding-bottom:.1em;margin-bottom:-.1em"><span class="rise" style="display:block">${l}</span></span>`).join('');
    gsap.from(h.querySelectorAll('.rise'), { yPercent: 110, duration: 1.1, stagger: 0.1, ease: 'power3.out', scrollTrigger: { trigger: h, start: 'top 86%', once: true } });
  });
  gsap.utils.toArray<HTMLElement>('.kicker, .body, .wait, .facts li, .q').forEach((el) => {
    gsap.from(el, { autoAlpha: 0, y: 28, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
  gsap.from('.row', { autoAlpha: 0, y: 60, duration: 1.2, stagger: 0.14, ease: 'power3.out', scrollTrigger: { trigger: '.rows', start: 'top 82%', once: true } });
  // the tide comes in across the strip as you scroll
  gsap.fromTo(strip, { clipPath: 'inset(0 100% 0 0)' }, {
    clipPath: 'inset(0 0% 0 0)', ease: 'none',
    scrollTrigger: { trigger: strip, start: 'top 85%', end: 'top 35%', scrub: 0.6 },
  });
  gsap.from('.foot-word', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}
