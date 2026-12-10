/** Ambient surf made from filtered noise with slow swells. Nothing is downloaded. */
export class Surf {
  private ctx?: AudioContext;
  private master?: GainNode;
  private swellGain?: GainNode;
  private hissGain?: GainNode;
  private lp?: BiquadFilterNode;
  private timer = 0;
  on = false;
  private level = 1;

  private build() {
    const ctx = new AudioContext();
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
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;

    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 700; this.lp.Q.value = 0.4;
    this.swellGain = ctx.createGain(); this.swellGain.gain.value = 0.5;
    src.connect(this.lp).connect(this.swellGain).connect(this.master);

    // airy hiss layer, shaped by the same swell
    const src2 = ctx.createBufferSource(); src2.buffer = buf; src2.loop = true; src2.playbackRate.value = 1.7;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
    this.hissGain = ctx.createGain(); this.hissGain.gain.value = 0.06;
    src2.connect(bp).connect(this.hissGain).connect(this.master);

    this.master.connect(ctx.destination);
    src.start(); src2.start();
    this.swellLoop();
  }

  /** A new swell every 7 to 11 seconds: rise, crest, recede. */
  private swellLoop() {
    if (!this.ctx || !this.swellGain || !this.lp || !this.hissGain) return;
    const t = this.ctx.currentTime;
    const dur = 7 + Math.random() * 4;
    const peak = (0.55 + Math.random() * 0.45) * this.level;
    this.swellGain.gain.cancelScheduledValues(t);
    this.swellGain.gain.setTargetAtTime(0.18 * this.level, t, 1.2);
    this.swellGain.gain.setTargetAtTime(peak, t + dur * 0.12, dur * 0.18);
    this.swellGain.gain.setTargetAtTime(0.2 * this.level, t + dur * 0.55, dur * 0.16);
    this.lp.frequency.cancelScheduledValues(t);
    this.lp.frequency.setTargetAtTime(420, t, 0.8);
    this.lp.frequency.setTargetAtTime(1100 + Math.random() * 500, t + dur * 0.15, dur * 0.2);
    this.lp.frequency.setTargetAtTime(480, t + dur * 0.58, dur * 0.18);
    this.hissGain.gain.cancelScheduledValues(t);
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
      this.master!.gain.setTargetAtTime(0.5, this.ctx!.currentTime, 0.6);
      this.on = true;
    } else if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
      this.on = false;
      window.setTimeout(() => { if (!this.on) this.ctx?.suspend(); }, 1500);
    }
    return this.on;
  }

  /** 1 normal, lower when paused, higher when the wave arrives. */
  setLevel(v: number) { this.level = v; }
  /** One big surge for the finish wave. */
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
  }
}
