import './style.css';
import gsap from 'gsap';
import { Scene, initialState } from './scene';
import { skyAt, horizonAt } from './palette';
import { Surf } from './audio';
import { addMark, loadMarks, stats, type Mark } from './history';
import { initLanding } from './landing';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

// grain tile, generated once, no asset
(() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!; const d = x.createImageData(128, 128);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const g = document.createElement('div'); g.className = 'grain'; g.setAttribute('aria-hidden', 'true');
  g.style.backgroundImage = `url(${c.toDataURL()})`; document.body.appendChild(g);
})();

const stage = $('app');
const canvas = $<HTMLCanvasElement>('sea');
const state = initialState();
let scene: Scene | null = null;
try { scene = new Scene(canvas, state); } catch (e) {
  stage.classList.add('no-gl');
  stage.style.background = 'linear-gradient(#2b6f94, #a9d4d6 55%, #0f4c60 55%, #072a38)';
  console.warn('WebGL2 unavailable, showing the static sea.');
}
const surf = new Surf();

// ---------- model ----------
type Phase = 'idle' | 'running' | 'paused' | 'finishing' | 'done';
let phase: Phase = 'idle';
let durMin = 25;
let elapsed = 0; // session seconds
let demo = false;
let lastT = performance.now();
let dispP = 0;
let skyRate = 6;
let wasMin = -1;
let bucket = -1;
let dragging = false;
let calm = 1;

const MODE_NAMES: Record<number, string> = { 25: 'Shallows', 50: 'Open water', 90: 'Deep' };
const modeName = (m: number) => MODE_NAMES[m] || 'Your tide';
const total = () => durMin * 60;
const idleHorizon = (m: number) => 0.44 + 0.08 * ((m - 10) / 110);

// ---------- clock ----------
const clockEl = $('clock'), refEl = $('clockRef');
const fmt = (sec: number) => {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60), r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};
function paint(el: HTMLElement, text: string) {
  if (el.childElementCount !== text.length) {
    el.innerHTML = [...text].map((ch) => (ch === ':' ? '<span class="c">:</span>' : '<span class="d"></span>')).join('');
  }
  const kids = el.children;
  for (let i = 0; i < text.length; i++) if (text[i] !== ':' && kids[i].textContent !== text[i]) kids[i].textContent = text[i];
}
let lastText = '';
function setClock(sec: number) {
  const t = fmt(sec);
  if (t === lastText) return;
  lastText = t; paint(clockEl, t); paint(refEl, t);
  if (phase === 'running' || phase === 'paused') document.title = `${t} · Tidewell`;
}

// ---------- copy ----------
const skyCopy = $('skyCopy'), eyebrow = $('eyebrow'), headline = $('headline');
function lines(html: string) {
  headline.innerHTML = html.split('<br />').map((l) => `<span class="ln"><span>${l}</span></span>`).join('');
}
function swapCopy(eb: string, h: string, small: boolean, instant = false) {
  const apply = () => {
    eyebrow.textContent = eb; lines(h); skyCopy.classList.toggle('run', small);
    if (!reduced) gsap.fromTo(headline.querySelectorAll('.ln > span'), { yPercent: 108 }, { yPercent: 0, duration: 1.0, stagger: 0.09, ease: 'power3.out' });
    if (!reduced) gsap.fromTo(eyebrow, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.8, ease: 'power3.out' });
  };
  const old = headline.querySelectorAll('.ln > span');
  if (instant || reduced || !old.length) { apply(); return; }
  gsap.to(old, { yPercent: -108, duration: 0.5, stagger: 0.05, ease: 'power3.in', onComplete: apply });
  gsap.to(eyebrow, { autoAlpha: 0, duration: 0.3 });
}
const STATUS = ['The tide is coming in.', 'Warm light, still rising.', 'Golden hour.', 'Evening settles in.', 'The stars are out.'];
const bucketOf = (p: number) => (p < 0.22 ? 0 : p < 0.5 ? 1 : p < 0.7 ? 2 : p < 0.86 ? 3 : 4);

// ---------- mode / duration ----------
const modeBtns = [...document.querySelectorAll<HTMLButtonElement>('.mode')];
const wl = $('waterline'), wlRead = $('wlRead');
function setDuration(m: number) {
  const prev = durMin;
  durMin = clamp(Math.round(m / 5) * 5, 10, 120);
  if (dragging && durMin !== prev) surf.tick(durMin);
  modeBtns.forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.min) === durMin)));
  wlRead.textContent = `${durMin} min`;
  wl.setAttribute('aria-valuenow', String(durMin)); wl.setAttribute('aria-valuetext', `${durMin} minutes`);
  if (phase === 'idle') setClock(total());
}
modeBtns.forEach((b) => b.addEventListener('click', () => { setDuration(Number(b.dataset.min)); surf.select(durMin); }));

// drag the water line
let grab = 0;
wl.addEventListener('pointerdown', (e) => {
  if (phase !== 'idle') return;
  dragging = true; wl.classList.add('drag'); wl.setPointerCapture(e.pointerId);
  const r = stage.getBoundingClientRect();
  grab = (e.clientY - r.top) - (1 - state.horizon) * r.height;
});
wl.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const r = stage.getBoundingClientRect();
  const h = 1 - ((e.clientY - r.top) - grab) / r.height;
  setDuration(10 + ((clamp(h, 0.44, 0.52) - 0.44) / 0.08) * 110);
});
const endDrag = () => { dragging = false; wl.classList.remove('drag'); };
wl.addEventListener('pointerup', endDrag); wl.addEventListener('pointercancel', endDrag);
wl.addEventListener('keydown', (e) => {
  if (phase !== 'idle') return;
  if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { setDuration(durMin + 5); e.preventDefault(); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { setDuration(durMin - 5); e.preventDefault(); }
});
setTimeout(() => !reduced && phase === 'idle' && wl.classList.add('nudge'), 100);

// ---------- phases ----------
const dockIdle = $('dockIdle'), dockRun = $('dockRun'), pauseBtn = $('pause'), card = $('card'), live = $('live');
const setDock = (run: boolean) => {
  const hide = run ? dockIdle : dockRun, show = run ? dockRun : dockIdle;
  const go = () => { hide.hidden = true; show.hidden = false; if (!reduced) gsap.fromTo(show, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out' }); else gsap.set(show, { autoAlpha: 1, y: 0 }); };
  if (reduced || hide.hidden) { go(); return; }
  gsap.to(hide, { autoAlpha: 0, y: 10, duration: 0.3, ease: 'power2.in', onComplete: go });
};
const sync = () => { stage.dataset.state = phase; };

function begin() {
  if (phase !== 'idle') return;
  phase = 'running'; elapsed = 0; lastT = performance.now(); skyRate = 6; bucket = -1; wasMin = -1;
  wl.classList.add('gone'); wl.classList.remove('nudge');
  setDock(true); sync();
  swapCopy(`${modeName(durMin)} · ${durMin} min`, STATUS[0], true);
  bucket = 0;
  live.textContent = `Tide started, ${durMin} minutes.`;
  surf.setLevel(1); surf.bell();
}
function togglePause() {
  if (phase === 'running') {
    phase = 'paused'; pauseBtn.textContent = 'Resume';
    gsap.to(sceneCalm, { v: 0, duration: reduced ? 0.1 : 1.8, ease: 'power2.out' });
    swapCopy(`${modeName(durMin)} · paused`, 'Still water.', true);
    surf.setLevel(0.25); surf.hush(); live.textContent = 'Paused.';
  } else if (phase === 'paused') {
    phase = 'running'; pauseBtn.textContent = 'Pause'; lastT = performance.now();
    gsap.to(sceneCalm, { v: 1, duration: reduced ? 0.1 : 2.2, ease: 'power2.inOut' });
    swapCopy(`${modeName(durMin)} · ${durMin} min`, STATUS[bucketOf(elapsed / total())], true);
    surf.setLevel(1); surf.unhush(); live.textContent = 'Resumed.';
  }
  sync();
}
const sceneCalm = { v: 1 };

function backToIdle() {
  phase = 'idle'; elapsed = 0; skyRate = 1.6; calm = 1; sceneCalm.v = 1; pauseBtn.textContent = 'Pause';
  state.wave = -1; state.bloom = 0;
  card.hidden = true; wl.classList.remove('gone'); sync();
  setDock(false); setDuration(durMin);
  swapCopy('A focus timer you can feel', 'Let the tide<br />keep time.', false);
  document.title = 'Tidewell: a focus timer where your session is a rising tide';
  surf.setLevel(1);
}

function finish() {
  phase = 'finishing'; sync(); elapsed = total();
  skyRate = 3; setClock(0);
  swapCopy(`${modeName(durMin)} · ${durMin} min`, 'High tide.', true);
  gsap.to(dockRun, { autoAlpha: 0, duration: 0.6 });
  surf.surge();
  if (navigator.vibrate) navigator.vibrate([30, 60, 30]);
  const mark: Mark = { at: Date.now(), min: durMin, done: true };
  const tl = gsap.timeline();
  if (reduced) {
    tl.to(state, { bloom: 0.6, duration: 1.2 }).to(state, { bloom: 0.25, duration: 2 }, '>');
  } else {
    state.wave = 0;
    tl.to(state, { wave: 1, duration: 5.2, ease: 'sine.inOut' }, 0)
      .to(state, { bloom: 1, duration: 2.2, ease: 'sine.inOut' }, 2.6)
      .to(state, { bloom: 0.32, duration: 4, ease: 'sine.out' }, 5.0);
  }
  tl.add(() => {
    addMark(mark); renderMarks(true); showCard(mark);
  }, reduced ? 1.4 : 6.2);
}

function showCard(m: Mark) {
  surf.chime();
  phase = 'done'; sync();
  const all = loadMarks(); const st = stats(all);
  $('cardDate').textContent = new Date(m.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('cardLede').textContent =
    m.min >= 90 ? `You went deep for ${m.min} minutes and came back up under the stars.`
    : m.min >= 50 ? `${m.min} minutes in open water. The light turned gold and you kept going.`
    : `${m.min} minutes in the shallows. Quiet, and it counts.`;
  $('cStat1').innerHTML = `${m.min}<small>min</small>`;
  $('cStat2').innerHTML = `${st.todayCount}<small>${st.todayCount === 1 ? 'tide' : 'tides'}</small>`;
  const h = Math.floor(st.allMin / 60), r = st.allMin % 60;
  $('cStat3').innerHTML = h ? `${h}<small>h</small> ${r}<small>m</small>` : `${r}<small>min</small>`;
  const cm = $('cardMarks'); cm.innerHTML = '';
  all.slice(-18).forEach((x, i, a) => cm.appendChild(markEl(x, a[i - 1], i === a.length - 1)));
  card.hidden = false;
  if (!reduced) gsap.fromTo(card, { autoAlpha: 0, y: 24, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 1.1, ease: 'power3.out' });
  live.textContent = `High tide. ${m.min} minutes complete.`;
  (card.querySelector('#again') as HTMLElement).focus({ preventScroll: true });
}

function endEarly() {
  if (phase !== 'running' && phase !== 'paused') return;
  const p = elapsed / total();
  if (p > 0.08) { addMark({ at: Date.now(), min: durMin, done: false }); renderMarks(false); }
  backToIdle();
}

$('begin').addEventListener('click', begin);
pauseBtn.addEventListener('click', togglePause);
$('end').addEventListener('click', endEarly);
$('again').addEventListener('click', () => { backToIdle(); });
$('closeCard').addEventListener('click', () => { backToIdle(); });
addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat) {
    const t = e.target as HTMLElement;
    if (t && /^(BUTTON|INPUT|A|TEXTAREA)$/.test(t.tagName)) return;
    if (scrollY > innerHeight * 0.5) return;
    e.preventDefault();
    if (phase === 'idle') begin(); else if (phase === 'running' || phase === 'paused') togglePause();
  }
  if (e.key === 'Escape' && phase === 'done') backToIdle();
});

// toggles
document.addEventListener('visibilitychange', () => surf.hidden(document.hidden));
const demoBtn = $('demo'), soundBtn = $('sound');
demoBtn.addEventListener('click', () => { demo = !demo; demoBtn.setAttribute('aria-pressed', String(demo)); });
soundBtn.addEventListener('click', async () => {
  const on = await surf.toggle();
  soundBtn.setAttribute('aria-pressed', String(on)); $('soundLabel').textContent = on ? 'Sound on' : 'Sound off';
});

// ---------- history marks ----------
const marksEl = $('marks');
const level = (min: number) => (min <= 30 ? 1 : min <= 60 ? 2 : 3);
const dayKey = (t: number) => new Date(t).toDateString();
const markEl = (m: Mark, prev?: Mark, isNew = false) => {
  const e = document.createElement('i');
  e.className = `m l${level(m.min)}` + (m.done ? '' : ' early') + (isNew ? ' new' : '') + (prev && dayKey(prev.at) !== dayKey(m.at) ? ' day' : '');
  const when = new Date(m.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const tip = `${when} · ${m.min} min${m.done ? '' : ' · left early'}`;
  e.dataset.tip = tip; e.setAttribute('aria-label', tip);
  return e;
};
function renderMarks(newest = false) {
  const all = loadMarks();
  marksEl.innerHTML = '';
  if (!all.length) {
    const tk = document.createElement('span'); tk.className = 'ticks'; marksEl.appendChild(tk);
    [1, 2, 1, 3, 2, 1, 2, 3, 1, 2].forEach((l) => { const e = document.createElement('i'); e.className = `m l${l} ghostm`; tk.appendChild(e); });
    const c = document.createElement('span'); c.className = 'cap'; c.textContent = 'Your tides will gather here'; marksEl.appendChild(c);
    return;
  }
  const shown = all.slice(-(innerWidth < 760 ? 18 : 30));
  const tk = document.createElement('span'); tk.className = 'ticks'; marksEl.appendChild(tk);
  shown.forEach((m, i, a) => tk.appendChild(markEl(m, a[i - 1], newest && i === a.length - 1)));
  const st = stats(all);
  const days = new Set(all.filter((m) => m.done).map((m) => dayKey(m.at))).size;
  const c = document.createElement('span'); c.className = 'cap';
  c.textContent = `${st.total} ${st.total === 1 ? 'tide' : 'tides'}${st.todayCount ? `, ${st.todayCount} today` : days > 1 ? `, ${days} days` : ''}`; marksEl.appendChild(c);
}
renderMarks();

// ---------- frame loop ----------
const wrap = $('clockwrap');
function timerTick() {
  const now = performance.now();
  const dt = Math.min((now - lastT) / 1000, 5); lastT = now;
  if (phase !== 'running') return;
  const factor = demo ? total() / 20 : 1;
  elapsed = Math.min(total(), elapsed + dt * factor);
  const remain = total() - elapsed;
  setClock(remain);
  const mins = Math.ceil(remain / 60);
  if (!demo && mins !== wasMin && mins > 0 && (mins % 5 === 0 || mins <= 1)) live.textContent = `${mins} minute${mins === 1 ? '' : 's'} left.`;
  wasMin = mins;
  const b = bucketOf(elapsed / total());
  if (b !== bucket) { bucket = b; swapCopy(`${modeName(durMin)} · ${durMin} min`, STATUS[b], true); }
  if (elapsed >= total()) finish();
}
setInterval(timerTick, 400);

let bobT = 0;
function frame(dt: number) {
  timerTick();
  calm = sceneCalm.v;
  state.calm = calm;
  const targetP = phase === 'idle' ? 0 : elapsed / total();
  dispP += (targetP - dispP) * (1 - Math.exp(-dt * skyRate));
  if (Math.abs(targetP - dispP) < 0.0005) dispP = targetP;
  state.progress = dispP;
  state.sky = skyAt(dispP);
  // horizon
  let hTarget = phase === 'idle' ? idleHorizon(durMin) : horizonAt(dispP);
  if (phase === 'finishing' && state.wave >= 0) hTarget += 0.03 * Math.sin(clamp(state.wave, 0, 1) * Math.PI);
  const rate = dragging ? 30 : phase === 'idle' ? 3.2 : 10;
  state.horizon += (hTarget - state.horizon) * (1 - Math.exp(-dt * rate));
  const H = stage.clientHeight;
  stage.style.setProperty('--hy', `${((1 - state.horizon) * H).toFixed(1)}px`);
  // the numerals ride the water
  bobT += dt;
  if (!reduced) {
    const k = calm;
    wrap.style.transform = `translate3d(0, ${(Math.sin(bobT * 0.9) * 5 * k + Math.sin(bobT * 1.7 + 1) * 1.6 * k).toFixed(2)}px, 0) rotate(${(Math.sin(bobT * 0.55) * 0.22 * k).toFixed(3)}deg)`;
  }
  const fpsEl = document.getElementById('liveFps');
  if (fpsEl && scene && scene.lastReport.fps) {
    const r = scene.lastReport;
    fpsEl.textContent = `${Math.round(r.fps)} fps at ${Math.round(r.scale * 100)}% resolution, detail ${r.quality} of 3`;
  }
}
if (scene) scene.onTick = frame; else setInterval(() => frame(0.016), 16);
if (reduced && scene) scene.speed = 0.25;

setDuration(25);
setClock(total());
lines('Let the tide<br />keep time.');
sync();

// intro
document.fonts.ready.then(() => {
  lines('Let the tide<br />keep time.');
  if (reduced) return;
  gsap.set('.dock-idle .begin, .modes, .hint, .marks, .cue, .bar, .clockwrap, .waterline', { autoAlpha: 0 });
  gsap.from('#headline .ln > span', { yPercent: 110, duration: 1.4, stagger: 0.12, ease: 'power3.out', delay: 0.2 });
  gsap.from('#eyebrow', { autoAlpha: 0, y: 10, duration: 1, delay: 0.1 });
  gsap.to('.clockwrap', { autoAlpha: 1, duration: 1.6, delay: 0.6, ease: 'power2.out' });
  gsap.to('.bar, .waterline', { autoAlpha: 1, duration: 1, delay: 0.9 });
  gsap.to('.modes', { autoAlpha: 1, y: 0, duration: 1, delay: 1.0, ease: 'power3.out' });
  gsap.to('.dock-idle .begin', { autoAlpha: 1, duration: 1, delay: 1.15 });
  gsap.to('.hint, .marks, .cue', { autoAlpha: 1, duration: 1, delay: 1.4 });
});

// magnetic begin button (pointer devices only)
if (!reduced && matchMedia('(hover: hover)').matches) {
  document.querySelectorAll<HTMLElement>('.dock-idle .begin').forEach((b) => {
    const qx = gsap.quickTo(b, 'x', { duration: 0.4, ease: 'power3.out' });
    const qy = gsap.quickTo(b, 'y', { duration: 0.4, ease: 'power3.out' });
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); qx((e.clientX - (r.left + r.width / 2)) * 0.22); qy((e.clientY - (r.top + r.height / 2)) * 0.3); });
    b.addEventListener('pointerleave', () => { qx(0); qy(0); });
  });
}

initLanding({ reduced, pick: (m: number) => { setDuration(m); scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' }); } });

(window as unknown as { __tidewell: unknown }).__tidewell = {
  get fps() { return scene?.fpsLog ?? []; },
  get scene() { return scene; },
  get phase() { return phase; },
};
