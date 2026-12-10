import { FRAG, VERT } from './shader';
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
    const vs = this.compile(gl.VERTEX_SHADER, VERT);
    const fs = this.compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    ['uRes', 'uTime', 'uHorizon', 'uCalm', 'uOct', 'uClouds', 'uTop', 'uMid', 'uHor', 'uSunCol', 'uSunDir', 'uMoonDir', 'uStars', 'uDeep', 'uShallow', 'uWave', 'uBloom', 'uExposure', 'uPointer']
      .forEach((n) => (this.u[n] = gl.getUniformLocation(prog, n)));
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

  private compile(type: number, src: string) {
    const gl = this.gl;
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'compile');
    return s;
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
    const gl = this.gl, u = this.u, s = this.state, k = s.sky;
    const aspectUp = (y: number, az: number): [number, number, number] => {
      const l = Math.hypot(az, y, -1);
      return [az / l, y / l, -1 / l];
    };
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(u.uTime, this.clock);
    gl.uniform1f(u.uHorizon, s.horizon);
    gl.uniform1f(u.uCalm, s.calm);
    gl.uniform1i(u.uOct, [0, 3, 5, 6][this.quality]);
    gl.uniform1i(u.uClouds, [0, 0, 2, 3][this.quality]);
    gl.uniform3fv(u.uTop, k.top); gl.uniform3fv(u.uMid, k.mid); gl.uniform3fv(u.uHor, k.hor);
    gl.uniform3fv(u.uSunCol, k.sun);
    const ar = this.canvas.width / this.canvas.height;
    gl.uniform3fv(u.uSunDir, aspectUp(k.sunY, 0.24 * ar));
    gl.uniform3fv(u.uMoonDir, aspectUp(k.moonY, -0.2 * ar));
    gl.uniform1f(u.uStars, k.stars);
    gl.uniform3fv(u.uDeep, k.deep); gl.uniform3fv(u.uShallow, k.shallow);
    gl.uniform1f(u.uWave, s.wave);
    gl.uniform1f(u.uBloom, s.bloom);
    gl.uniform1f(u.uExposure, k.exposure);
    gl.uniform2f(u.uPointer, this.pointer.x, this.pointer.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

export const initialState = (): SceneState => ({ horizon: 0.4, calm: 1, progress: 0, wave: -1, bloom: 0, sky: skyAt(0) });
