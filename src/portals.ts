import { buildProgram, applyUniforms, type Program } from './gl';
import { skyAt, toCss } from './palette';

export interface Portal {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** light progress 0..1 and the target it eases toward */
  p: number; target: number; ease: number;
  horizon: number;
  scale: number;       // render pixels per css pixel
  interval: number;    // ms between frames (33 = 30 fps)
  oct: number; clouds: number;
  time: number; last: number;
  visible: boolean;
  w: number; h: number;
  mirror: boolean;
}

/**
 * Small live windows onto the same sea shader. One shared WebGL context renders
 * into the corner of an off-screen canvas, then each result is copied into the
 * portal's own 2D canvas. Portals that are off screen cost nothing, and the loop
 * stops when none is visible or the tab is hidden.
 */
export class Portals {
  private gl: WebGL2RenderingContext | null = null;
  private pr: Program | null = null;
  private gc = document.createElement('canvas');
  private items: Portal[] = [];
  private raf = 0;
  private tPrev = 0;
  private io: IntersectionObserver;
  readonly ok: boolean;
  frames = 0;

  constructor(private reduced: boolean) {
    const gl = this.gc.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false });
    this.ok = !!gl;
    if (gl) { this.gl = gl; this.pr = buildProgram(gl); }
    this.io = new IntersectionObserver((es) => {
      for (const e of es) {
        const it = this.items.find((i) => i.canvas === e.target);
        if (!it) continue;
        it.visible = e.isIntersecting;
        if (e.isIntersecting && this.reduced) this.paint(it, 0);
      }
      this.kick();
    }, { rootMargin: '80px 0px' });
    document.addEventListener('visibilitychange', () => this.kick());
    addEventListener('resize', () => this.items.forEach((i) => { this.size(i); if (this.reduced && i.visible) this.paint(i, 0); }));
  }

  add(canvas: HTMLCanvasElement, o: { p: number; horizon: number; scale?: number; fps?: number; oct?: number; clouds?: number; mirror?: boolean }) {
    const ctx = canvas.getContext('2d')!;
    const it: Portal = {
      canvas, ctx, p: o.p, target: o.p, ease: 3, horizon: o.horizon, scale: o.scale ?? 0.6, interval: 1000 / (o.fps ?? 30),
      oct: o.oct ?? 2, clouds: o.clouds ?? 2, time: Math.random() * 40, last: 0, visible: false, w: 0, h: 0, mirror: !!o.mirror,
    };
    // while the shader is not on screen, the parent shows the same light as a plain gradient
    const k = skyAt(o.p), hz = (1 - o.horizon) * 100;
    const holder = canvas.parentElement!;
    holder.style.background = `linear-gradient(to bottom,${toCss(k.top)} 0%,${toCss(k.mid)} ${hz * 0.55}%,${toCss(k.hor)} ${hz}%,${toCss(k.shallow)} ${hz}%,${toCss(k.deep)} 100%)`;
    this.items.push(it);
    this.size(it);
    this.io.observe(canvas);
    return it;
  }

  private size(it: Portal) {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(it.canvas.clientWidth * it.scale * dpr));
    const h = Math.max(2, Math.round(it.canvas.clientHeight * it.scale * dpr));
    if (it.canvas.width !== w || it.canvas.height !== h) { it.canvas.width = w; it.canvas.height = h; }
    it.w = w; it.h = h;
    if (this.gc.width < w) this.gc.width = w;
    if (this.gc.height < h) this.gc.height = h;
  }

  private paint(it: Portal, dt: number) {
    const gl = this.gl, pr = this.pr;
    if (!gl || !pr) return;
    if (it.canvas.clientWidth && (it.w !== Math.round(it.canvas.clientWidth * it.scale * Math.min(devicePixelRatio || 1, 2)))) this.size(it);
    it.time += dt;
    it.p += (it.target - it.p) * (1 - Math.exp(-dt * it.ease));
    if (Math.abs(it.target - it.p) < 0.0004) it.p = it.target;
    gl.viewport(0, 0, it.w, it.h);
    applyUniforms(gl, pr.u, { w: it.w, h: it.h, time: it.time, horizon: it.horizon, calm: 1, oct: it.oct, clouds: it.clouds, sky: skyAt(it.p), wave: -1, bloom: 0, px: 0, py: 0, mirror: it.mirror });
    it.ctx.drawImage(this.gc, 0, this.gc.height - it.h, it.w, it.h, 0, 0, it.w, it.h);
    this.frames++;
  }

  private kick() {
    const any = this.items.some((i) => i.visible);
    if (any && !document.hidden && !this.raf && !this.reduced) { this.tPrev = performance.now(); this.raf = requestAnimationFrame(this.loop); }
    if ((!any || document.hidden) && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min((now - this.tPrev) / 1000, 0.1); this.tPrev = now;
    for (const it of this.items) {
      if (!it.visible) continue;
      const since = now - it.last;
      if (since < it.interval - 2) continue;
      it.last = now;
      this.paint(it, Math.min(since / 1000, 0.1) || dt);
    }
  };
}
