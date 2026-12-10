import { buildProgram, applyUniforms } from './gl';
import { skyAt, type Sky } from './palette';

export interface SceneState {
  horizon: number; calm: number; progress: number; wave: number; bloom: number; sky: Sky;
}

export class Scene {
  gl: WebGL2RenderingContext;
  prog: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null> = {};
  dprMax: number;
  scale = 1; // adaptive step
  quality = 3; // 3 high, 2 mid, 1 low
  clock = 0;
  speed = 1;
  visible = true;
  pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  state: SceneState;
  frames = 0;
  fps = 0;
  private acc = 0;
  private accN = 0;
  private last = 0;
  private slow = 0;
  private fast = 0;
  private raf = 0;
  fpsLog: number[] = [];
  onTick?: (dt: number) => void;
  lastReport = { fps: 0, scale: 1, quality: 3 };

  constructor(private canvas: HTMLCanvasElement, state: SceneState) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.state = state;
    const isTouch = matchMedia('(pointer: coarse)').matches;
    this.dprMax = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2);
    if (isTouch) this.quality = 2;
    const built = buildProgram(gl);
    this.prog = built.prog; this.u = built.u;
    this.resize();
    addEventListener('resize', () => this.resize());
    addEventListener('pointermove', (e) => {
      this.pointer.tx = (e.clientX / innerWidth) * 2 - 1;
      this.pointer.ty = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    new IntersectionObserver(([en]) => {
      this.visible = en.isIntersecting;
      if (this.visible && !document.hidden) this.start(); else this.stop();
    }).observe(canvas);
  }

  resize() {
    const dpr = this.dprMax * this.scale;
    const w = Math.max(2, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(2, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  start() { if (!this.raf && this.visible) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const dtMs = now - this.last; this.last = now;
    const dt = Math.min(dtMs / 1000, 0.1);
    this.frames++;
    this.acc += dtMs; this.accN++;
    if (this.acc >= 1000) {
      this.fps = (this.accN * 1000) / this.acc;
      this.fpsLog.push(this.fps);
      if (this.fpsLog.length > 600) this.fpsLog.shift();
      this.adapt(this.acc / this.accN);
      this.lastReport = { fps: this.fps, scale: this.scale, quality: this.quality };
      this.acc = 0; this.accN = 0;
    }
    this.clock += dt * this.speed * (0.25 + 0.75 * this.state.calm);
    this.pointer.x += (this.pointer.tx - this.pointer.x) * 0.04;
    this.onTick?.(dt);
    this.draw();
  };

  /** Step quality down after sustained slow frames, back up after sustained headroom. */
  private adapt(avgMs: number) {
    if (avgMs > 24) { this.slow++; this.fast = 0; } else if (avgMs < 12) { this.fast++; this.slow = 0; } else { this.slow = 0; this.fast = 0; }
    if (this.slow >= 2) {
      this.slow = 0;
      if (this.scale > 0.6) { this.scale = Math.max(0.5, this.scale - 0.15); this.resize(); }
      else if (this.quality > 1) this.quality--;
    } else if (this.fast >= 8) {
      this.fast = 0;
      if (this.quality < 3 && this.scale >= 0.8) this.quality++;
      else if (this.scale < 1) { this.scale = Math.min(1, this.scale + 0.15); this.resize(); }
    }
  }

  draw() {
    const s = this.state;
    applyUniforms(this.gl, this.u, {
      w: this.canvas.width, h: this.canvas.height, time: this.clock, horizon: s.horizon, calm: s.calm,
      oct: this.quality, clouds: this.quality, sky: s.sky, wave: s.wave, bloom: s.bloom, px: this.pointer.x, py: this.pointer.y,
    });
  }
}

export const initialState = (): SceneState => ({ horizon: 0.4, calm: 1, progress: 0, wave: -1, bloom: 0, sky: skyAt(0) });
