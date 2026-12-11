/** Tidewell sound, all synthesized with Web Audio: ambient surf bed on slow swells, plus crisp UI cues
 *  (mode select, water-line ticks, begin bell, pause hush, finish wave crash with a long tail).
 *  Chain: voices -> master -> highpass -> limiter -> soft clip -> destination, with a shared long reverb. Nothing is downloaded. */
const clamp = (x: number, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Surf {
  private ctx?: AudioContext;
  private master?: GainNode;
  private bus?: GainNode;       // ambient bed
  private ui?: GainNode;        // cues
  private verbIn?: GainNode;
  private noise?: AudioBuffer;
  private swellGain?: GainNode;
  private hissGain?: GainNode;
  private lp?: BiquadFilterNode;
  private timer = 0;
  on = false;
  private level = 1;
  private lastTick = 0;
  private voices = 0;
  private reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private gain() { return this.reduced ? 0.7 : 1.3; }

  private build() {
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    const len = ctx.sampleRate * 6;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02; // brown noise
        d[i] = last * 3.2;
      }
    }
    this.noise = buf;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 55; hp.Q.value = 0.5;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 10; lim.attack.value = 0.003; lim.release.value = 0.25;
    const clip = ctx.createWaveShaper(); const cv = new Float32Array(2049); for (let i = 0; i < cv.length; i++) cv[i] = 0.85 * Math.tanh((i / 1024 - 1) / 0.85); clip.curve = cv; clip.oversample = '2x';
    this.master.connect(hp); hp.connect(lim); lim.connect(clip); clip.connect(ctx.destination);
    const bhp = ctx.createBiquadFilter(); bhp.type = 'highpass'; bhp.frequency.value = 95; bhp.Q.value = 0.5;
    this.bus = ctx.createGain(); this.bus.gain.value = 0.6; this.bus.connect(bhp); bhp.connect(this.master);
    this.ui = ctx.createGain(); this.ui.gain.value = 1.5; this.ui.connect(this.master);
    // long cave-like reverb for bells and the crash tail
    const rl = Math.floor(ctx.sampleRate * 3.4), ir = ctx.createBuffer(2, rl, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < rl; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.42 * (i / rl)); d[i] = lp * Math.pow(1 - i / rl, 2.4) * 1.7; } }
    const conv = ctx.createConvolver(); conv.buffer = ir; this.verbIn = ctx.createGain(); const vo = ctx.createGain(); vo.gain.value = 0.65; this.verbIn.connect(conv); conv.connect(vo); vo.connect(this.master);

    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 700; this.lp.Q.value = 0.4;
    this.swellGain = ctx.createGain(); this.swellGain.gain.value = 0.5;
    src.connect(this.lp).connect(this.swellGain).connect(this.bus);
    // airy hiss layer, shaped by the same swell
    const src2 = ctx.createBufferSource(); src2.buffer = buf; src2.loop = true; src2.playbackRate.value = 1.7;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0.06;
    src2.connect(bp).connect(this.hissGain).connect(this.bus);
    src.start(); src2.start();
    this.swellLoop();
  }

  /** A new swell every 7 to 11 seconds: rise, crest, recede. */
  private swellLoop() {
    if (!this.ctx || !this.swellGain || !this.lp || !this.hissGain) return;
    const t = this.ctx.currentTime;
    const dur = 7 + Math.random() * 4;
    const peak = (0.55 + Math.random() * 0.45) * this.level;
    this.swellGain.gain.cancelAndHoldAtTime?.(t) ?? this.swellGain.gain.cancelScheduledValues(t);
    this.swellGain.gain.setTargetAtTime(0.18 * this.level, t, 1.2);
    this.swellGain.gain.setTargetAtTime(peak, t + dur * 0.12, dur * 0.18);
    this.swellGain.gain.setTargetAtTime(0.2 * this.level, t + dur * 0.55, dur * 0.16);
    this.lp.frequency.cancelAndHoldAtTime?.(t) ?? this.lp.frequency.cancelScheduledValues(t);
    this.lp.frequency.setTargetAtTime(420, t, 0.8);
    this.lp.frequency.setTargetAtTime(1100 + Math.random() * 500, t + dur * 0.15, dur * 0.2);
    this.lp.frequency.setTargetAtTime(480, t + dur * 0.58, dur * 0.18);
    this.hissGain.gain.cancelAndHoldAtTime?.(t) ?? this.hissGain.gain.cancelScheduledValues(t);
    this.hissGain.gain.setTargetAtTime(0.012, t, 1.0);
    this.hissGain.gain.setTargetAtTime(0.085 * this.level, t + dur * 0.28, dur * 0.12);
    this.hissGain.gain.setTargetAtTime(0.012, t + dur * 0.62, dur * 0.12);
    this.timer = window.setTimeout(() => this.swellLoop(), dur * 1000);
  }

  async toggle(force?: boolean) {
    const want = force ?? !this.on;
    if (want) {
      if (!this.ctx) this.build();
      await this.ctx!.resume();
      this.master!.gain.cancelScheduledValues(this.ctx!.currentTime);
      this.master!.gain.setTargetAtTime(this.gain(), this.ctx!.currentTime, 0.5);
      this.on = true;
      this.drop(659, 0.8); this.drop(988, 0.6, 0.12);
    } else if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
      this.on = false;
      window.setTimeout(() => { if (!this.on) this.ctx?.suspend(); }, 1500);
    }
    return this.on;
  }
  hidden(h: boolean) { if (!this.ctx || !this.on) return; this.master!.gain.setTargetAtTime(h ? 0 : this.gain(), this.ctx.currentTime, h ? 0.05 : 0.4); }

  /** 1 normal, lower when paused, higher when the wave arrives. */
  setLevel(v: number) { this.level = v; }

  /* ---------- primitives ---------- */
  private ok() { return !!this.ctx && this.on && this.voices < 36; }
  private tone(f: number, t: number, o: { d: number; peak: number; to?: number; a?: number; pan?: number; send?: number; type?: OscillatorType; lp?: number }) {
    const c = this.ctx!, osc = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.d * 0.8); p.pan.value = clamp(o.pan || 0, -1, 1);
    const a = o.a ?? 0.004; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + o.d);
    let n: AudioNode = osc; if (o.lp) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = o.lp; osc.connect(l); n = l; }
    n.connect(g).connect(p).connect(this.ui!); if (o.send) { const s = c.createGain(); s.gain.value = o.send; p.connect(s).connect(this.verbIn!); }
    osc.start(t); osc.stop(t + a + o.d + 0.05); this.voices++; osc.onended = () => { this.voices--; try { g.disconnect(); p.disconnect(); } catch { /* done */ } };
  }
  private wash(t: number, o: { type?: BiquadFilterType; f: number; fTo?: number; q?: number; a: number; d: number; peak: number; pan?: number; send?: number; fAt?: number }) {
    const c = this.ctx!, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner();
    s.buffer = this.noise!; s.playbackRate.value = rnd(0.95, 1.1); fl.type = o.type || 'bandpass'; fl.Q.value = o.q ?? 0.8; p.pan.value = clamp(o.pan || 0, -1, 1);
    fl.frequency.setValueAtTime(o.f, t); if (o.fTo) fl.frequency.exponentialRampToValueAtTime(o.fTo, t + (o.fAt ?? o.a + o.d));
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.peak, t + o.a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.a + o.d);
    s.connect(fl).connect(g).connect(p).connect(this.ui!); if (o.send) { const sg = c.createGain(); sg.gain.value = o.send; p.connect(sg).connect(this.verbIn!); }
    s.start(t, Math.random() * 3, o.a + o.d + 0.05); this.voices++; s.onended = () => { this.voices--; try { g.disconnect(); p.disconnect(); } catch { /* done */ } };
  }
  /** a water drop: a quick upward pitch glide with a soft tail */
  private drop(f: number, v = 1, delay = 0, pan = 0) {
    if (!this.ok()) return; const t = this.ctx!.currentTime + 0.01 + delay;
    this.tone(f * 0.72, t, { d: 0.16, peak: 0.26 * v, to: f * 1.18, pan, send: 0.55, a: 0.003 });
    this.tone(f * 2.01, t + 0.005, { d: 0.07, peak: 0.07 * v, to: f * 2.5, pan, a: 0.002 });
  }

  /* ---------- cues ---------- */
  /** a duration mode was chosen: a droplet, higher for longer tides */
  select(min: number) { this.drop(440 * Math.pow(2, clamp((min - 10) / 110) * 1.1), 1); }
  /** the water line is dragged: crisp tick pitched by the value */
  tick(min: number) {
    if (!this.ok()) return; const c = this.ctx!, t = c.currentTime; if (t - this.lastTick < 0.035) return; this.lastTick = t;
    this.wash(t, { type: 'highpass', f: 3500, a: 0.001, d: 0.012, peak: 0.12, q: 0.7 });
    this.tone(500 + (min - 10) * 5.5, t, { d: 0.07, peak: 0.2, to: 400 + (min - 10) * 5, a: 0.002, type: 'triangle', send: 0.2 });
  }
  /** begin: a warm bell over a droplet */
  bell() {
    if (!this.ok()) return; const t = this.ctx!.currentTime + 0.02;
    [[392, 1, 3.2], [784.5, 0.5, 2.4], [1175, 0.32, 1.8], [1650, 0.14, 1.1], [2347, 0.08, 0.7]].forEach(([f, k, d]) => this.tone(f, t, { d, peak: 0.24 * k, send: 0.8, a: 0.003 }));
    this.wash(t, { type: 'highpass', f: 4500, a: 0.001, d: 0.02, peak: 0.12 });
    this.drop(523, 0.7, 0.05, -0.2);
  }
  /** pause: a long exhale as the water stills */
  hush() { if (!this.ok()) return; const t = this.ctx!.currentTime; this.wash(t, { f: 2200, fTo: 380, q: 0.7, a: 0.2, d: 1.2, peak: 0.3, send: 0.4 }); this.tone(330, t + 0.1, { d: 1.1, peak: 0.07, send: 0.7, type: 'triangle', lp: 900 }); }
  /** resume: it breathes back in */
  unhush() { if (!this.ok()) return; const t = this.ctx!.currentTime; this.wash(t, { f: 380, fTo: 2000, q: 0.7, a: 0.7, d: 0.6, peak: 0.26, send: 0.4, fAt: 0.9 }); this.drop(587, 0.6, 0.75); }
  /** soft closing figure when the card appears */
  chime() { if (!this.ok()) return; const t = this.ctx!.currentTime + 0.02; [392, 493.9, 587.3, 784].forEach((f, i) => this.tone(f, t + i * 0.16, { d: 2.4, peak: 0.16, send: 0.9, pan: (i - 1.5) * 0.25, a: 0.01 })); }

  /** One big surge for the finish wave: a rising wash, a deep crash at the crest and a long recede. */
  surge() {
    if (!this.on || !this.ctx || !this.swellGain || !this.lp) return;
    const t = this.ctx.currentTime;
    this.swellGain.gain.cancelScheduledValues(t);
    this.swellGain.gain.setTargetAtTime(1.1, t, 0.9);
    this.swellGain.gain.setTargetAtTime(0.2, t + 3.2, 1.2);
    this.lp.frequency.setTargetAtTime(1500, t, 0.8);
    this.lp.frequency.setTargetAtTime(480, t + 3.2, 1.4);
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.swellLoop(), 6500);
    if (!this.ok()) return;
    const k = this.reduced ? 0.6 : 1, crest = t + 2.4;
    this.wash(t, { type: 'bandpass', f: 250, fTo: 2600, q: 0.6, a: 2.3, d: 0.1, peak: 0.38 * k, send: 0.35, fAt: 2.4, pan: -0.15 });          // rising wash
    this.tone(78, crest, { d: 1.6, peak: 0.7 * k, to: 36, a: 0.012, send: 0.4 });                                                              // the crash
    this.wash(crest, { type: 'lowpass', f: 2400, fTo: 260, q: 0.5, a: 0.04, d: 4.8, peak: 0.55 * k, send: 0.6, fAt: 5, pan: 0.1 });            // body, receding
    this.wash(crest, { type: 'bandpass', f: 4200, fTo: 1800, q: 0.7, a: 0.03, d: 3.2, peak: 0.26 * k, send: 0.5, fAt: 4, pan: -0.2 });         // foam
    for (let i = 0; i < 9; i++) this.wash(crest + 0.15 + i * rnd(0.12, 0.3), { type: 'highpass', f: rnd(4500, 8000), a: 0.004, d: rnd(0.05, 0.14), peak: rnd(0.05, 0.12) * k, pan: rnd(-0.8, 0.8), send: 0.3 }); // spray
  }
}
