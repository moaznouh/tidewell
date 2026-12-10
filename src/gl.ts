import { FRAG, VERT } from './shader';
import type { Sky } from './palette';

export const UNIFORMS = ['uRes', 'uTime', 'uHorizon', 'uCalm', 'uOct', 'uClouds', 'uTop', 'uMid', 'uHor', 'uSunCol', 'uSunDir', 'uMoonDir', 'uStars', 'uDeep', 'uShallow', 'uWave', 'uBloom', 'uExposure', 'uPointer'];

export interface DrawParams {
  w: number; h: number; time: number; horizon: number; calm: number;
  oct: number; clouds: number; sky: Sky; wave: number; bloom: number; px: number; py: number; mirror?: boolean;
}

export interface Program { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'compile');
  return s;
}

/** Compile the sea shader, bind a full-screen triangle, return the uniform table. */
export function buildProgram(gl: WebGL2RenderingContext): Program {
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link');
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u: Record<string, WebGLUniformLocation | null> = {};
  UNIFORMS.forEach((n) => (u[n] = gl.getUniformLocation(prog, n)));
  return { prog, u };
}

const aspectUp = (y: number, az: number): [number, number, number] => {
  const l = Math.hypot(az, y, -1);
  return [az / l, y / l, -1 / l];
};

export function applyUniforms(gl: WebGL2RenderingContext, u: Program['u'], p: DrawParams) {
  const k = p.sky;
  gl.uniform2f(u.uRes, p.w, p.h);
  gl.uniform1f(u.uTime, p.time);
  gl.uniform1f(u.uHorizon, p.horizon);
  gl.uniform1f(u.uCalm, p.calm);
  gl.uniform1i(u.uOct, [0, 3, 5, 6][p.oct]);
  gl.uniform1i(u.uClouds, [0, 0, 2, 3][p.clouds]);
  gl.uniform3fv(u.uTop, k.top); gl.uniform3fv(u.uMid, k.mid); gl.uniform3fv(u.uHor, k.hor);
  gl.uniform3fv(u.uSunCol, k.sun);
  const ar = p.w / p.h;
  const m = p.mirror ? -1 : 1;
  gl.uniform3fv(u.uSunDir, aspectUp(k.sunY, 0.24 * ar * m));
  gl.uniform3fv(u.uMoonDir, aspectUp(k.moonY, -0.2 * ar * m));
  gl.uniform1f(u.uStars, k.stars);
  gl.uniform3fv(u.uDeep, k.deep); gl.uniform3fv(u.uShallow, k.shallow);
  gl.uniform1f(u.uWave, p.wave);
  gl.uniform1f(u.uBloom, p.bloom);
  gl.uniform1f(u.uExposure, k.exposure);
  gl.uniform2f(u.uPointer, p.px, p.py);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
