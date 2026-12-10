export type V3 = [number, number, number];
const hex = (h: string): V3 => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export interface Sky {
  top: V3; mid: V3; hor: V3; sun: V3; deep: V3; shallow: V3;
  sunY: number; moonY: number; stars: number; exposure: number;
}

interface Key extends Omit<Sky, 'top' | 'mid' | 'hor' | 'sun' | 'deep' | 'shallow'> {
  p: number; top: string; mid: string; hor: string; sun: string; deep: string; shallow: string;
}

const RAW: Key[] = [
  { p: 0.00, top: '#1b5583', mid: '#4a97b6', hor: '#b3dcdc', sun: '#fff1cf', deep: '#0b4a5e', shallow: '#2fa3a4', sunY: 0.34, moonY: -0.3, stars: 0, exposure: 1.0 },
  { p: 0.34, top: '#255a86', mid: '#68a4b8', hor: '#d6e3cf', sun: '#ffe6b0', deep: '#0d465a', shallow: '#3b9fa0', sunY: 0.22, moonY: -0.3, stars: 0, exposure: 1.0 },
  { p: 0.60, top: '#3b5c8a', mid: '#d99d7a', hor: '#ffc880', sun: '#ffb25c', deep: '#1a3a4d', shallow: '#c98456', sunY: 0.075, moonY: -0.3, stars: 0, exposure: 1.02 },
  { p: 0.77, top: '#1d2754', mid: '#7b4f80', hor: '#f08c6c', sun: '#ff8a58', deep: '#141f3b', shallow: '#53406c', sunY: -0.04, moonY: -0.1, stars: 0.15, exposure: 1.0 },
  { p: 0.90, top: '#070d24', mid: '#10204a', hor: '#2a3a6c', sun: '#ff7a4a', deep: '#060d20', shallow: '#18305a', sunY: -0.2, moonY: 0.14, stars: 0.85, exposure: 1.08 },
  { p: 1.00, top: '#040816', mid: '#0a1634', hor: '#192a52', sun: '#ff7a4a', deep: '#040a1a', shallow: '#142a52', sunY: -0.3, moonY: 0.2, stars: 1, exposure: 1.12 },
];

const KEYS = RAW.map((k) => ({
  ...k, top: hex(k.top), mid: hex(k.mid), hor: hex(k.hor), sun: hex(k.sun), deep: hex(k.deep), shallow: hex(k.shallow),
}));

const mix3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);

export function skyAt(p: number): Sky {
  p = Math.min(1, Math.max(0, p));
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1].p) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const t = ease((p - a.p) / (b.p - a.p));
  return {
    top: mix3(a.top, b.top, t), mid: mix3(a.mid, b.mid, t), hor: mix3(a.hor, b.hor, t),
    sun: mix3(a.sun, b.sun, t), deep: mix3(a.deep, b.deep, t), shallow: mix3(a.shallow, b.shallow, t),
    sunY: mix(a.sunY, b.sunY, t), moonY: mix(a.moonY, b.moonY, t),
    stars: mix(a.stars, b.stars, t), exposure: mix(a.exposure, b.exposure, t),
  };
}

export const toCss = (c: V3, a = 1) =>
  `rgba(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)},${a})`;

/** Horizon height (fraction from bottom) for a progress value. */
export const horizonAt = (p: number) => 0.44 + 0.26 * (p * 0.7 + ease(p) * 0.3);
