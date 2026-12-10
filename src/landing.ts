import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { skyAt, horizonAt, toCss } from './palette';

gsap.registerPlugin(ScrollTrigger);

export function initLanding(opts: { reduced: boolean; pick: (m: number) => void }) {
  const { reduced, pick } = opts;

  // sky strip: a panorama of a whole session, horizon rising left to right
  const strip = document.getElementById('strip')!;
  const N = 72;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < N; i++) {
    const p = i / (N - 1), k = skyAt(p), hz = (1 - horizonAt(p)) * 100;
    const el = document.createElement('i');
    el.style.cssText = `display:block;flex:1;height:100%;background:linear-gradient(to bottom,${toCss(k.top)} 0%,${toCss(k.mid)} ${hz * 0.55}%,${toCss(k.hor)} ${hz}%,${toCss(k.shallow)} ${hz}%,${toCss(k.deep)} 100%)`;
    frag.appendChild(el);
  }
  strip.style.display = 'flex';
  strip.appendChild(frag);
  const marks = document.getElementById('stripMarks')!;
  const stops: [number, string][] = [[0, 'Noon'], [0.34, 'Afternoon'], [0.6, 'Golden hour'], [0.77, 'Dusk'], [1, 'Night']];
  marks.innerHTML = stops.map(([p, n], i) => `<li style="left:${p * 100}%;${i === stops.length - 1 ? 'transform:translateX(-100%);border-left:0;border-right:1px solid rgba(243,240,230,.3);padding:0 8px 0 0;text-align:right' : ''}"><b>${Math.round(p * 50)}</b>${n}</li>`).join('');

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
  if (reduced) return;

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
  gsap.utils.toArray<HTMLElement>('.kicker, .body, .wait, .facts li, .q, .row').forEach((el) => {
    gsap.from(el, { autoAlpha: 0, y: 28, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
  });
  // the tide comes in across the strip as you scroll
  gsap.fromTo(strip, { clipPath: 'inset(0 100% 0 0)' }, {
    clipPath: 'inset(0 0% 0 0)', ease: 'none',
    scrollTrigger: { trigger: strip, start: 'top 85%', end: 'top 35%', scrub: 0.6 },
  });
  gsap.from('.foot-word', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: '.foot', start: 'top bottom', end: 'bottom bottom', scrub: true } });
}
