/* 共享数学与随机工具 */
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const TAU = Math.PI * 2;

/** 可复现随机数（mulberry32） */
export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 在 rng 上包一层常用取值 */
export function makeRand(seed = 1) {
  const r = rng(seed);
  const rr = (a = 1, b) => (b === undefined ? r() * a : a + r() * (b - a));
  rr.int = (a, b) => Math.floor(rr(a, b + 1));
  rr.pick = (arr) => arr[Math.floor(r() * arr.length)];
  rr.sign = () => (r() < 0.5 ? -1 : 1);
  rr.raw = r;
  return rr;
}

/* ---------------- color helpers (CSS hex strings) ---------------- */
export function hexToRgb(hex) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgba(hex, a = 1) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r | 0},${g | 0},${b | 0},${a})`;
}
/** k>0 向白混合，k<0 向黑/深色混合 */
export function shade(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  const t = k >= 0 ? 255 : 0;
  const p = Math.abs(k);
  return `rgb(${Math.round(r + (t - r) * p)},${Math.round(g + (t - g) * p)},${Math.round(b + (t - b) * p)})`;
}
export function mixHex(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${Math.round(A[0] + (B[0] - A[0]) * t)},${Math.round(A[1] + (B[1] - A[1]) * t)},${Math.round(A[2] + (B[2] - A[2]) * t)})`;
}
export function hexMix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return (c[0] << 16) | (c[1] << 8) | c[2];
}
