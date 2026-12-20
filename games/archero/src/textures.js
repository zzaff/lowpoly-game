/* ============================================================
   textures.js — 程序化手绘质感贴图（全部 Canvas 实时绘制并缓存）
   日式动漫赛璐璐风：高明度、暖色高光、冷色阴影、手绘笔触
   ============================================================ */
import * as THREE from 'three';
import { makeRand, rgba, shade, mixHex, hexToRgb, TAU } from './utils.js';

let MAX_ANISO = 8;
export function setMaxAnisotropy(v) { MAX_ANISO = v; }

const CACHE = new Map();
export function clearTextureCache() {
  for (const t of CACHE.values()) { try { t.dispose(); } catch (e) { /* ignore */ } }
  CACHE.clear();
}
function tex(key, make) {
  if (!CACHE.has(key)) CACHE.set(key, make());
  return CACHE.get(key);
}
function mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
  return c;
}
export function canvasTexture(canvas, opts = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = opts.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = opts.wrapS ?? (opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  t.wrapT = opts.wrapT ?? (opts.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping);
  t.anisotropy = Math.min(MAX_ANISO, opts.aniso ?? 8);
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1]);
  t.needsUpdate = true;
  return t;
}

/* ---------------- low-level drawing helpers ---------------- */
function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function speckle(ctx, r, x, y, w, h, n, a0, a1, s0, s1, cols) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = cols ? cols[Math.floor(r() * cols.length)] : (r() < 0.5 ? '#ffffff' : '#000000');
    ctx.globalAlpha = r() * (a1 - a0) + a0;
    const s = r() * (s1 - s0) + s0;
    ctx.beginPath();
    ctx.ellipse(x + r() * w, y + r() * h, s, s * (0.5 + r() * 0.7), r() * 3.14, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function petalPath(ctx, x, y, len, wid, rot, notch = 0.18) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(rot);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(wid, -len * 0.25, wid, -len * 0.75, wid * notch, -len);
  ctx.lineTo(0, -len * (1 - notch * 0.8));
  ctx.lineTo(-wid * notch, -len);
  ctx.bezierCurveTo(-wid, -len * 0.75, -wid, -len * 0.25, 0, 0);
  ctx.closePath();
  ctx.restore();
}

/* ============================================================
   ARENA FLOOR — 整间房一张独一无二的手绘石板地面
   ============================================================ */
function floorSpecs(theme) {
  const rand = makeRand(9173 + theme.id.length * 31);
  const list = [];
  const sw = 1.56, sd = 1.24, gap = 0.062;
  const X0 = -10.0, X1 = 10.0, Z0 = -14.1, Z1 = 14.1;
  let row = 0;
  for (let z = Z0; z < Z1; z += sd, row++) {
    const off = (row % 2) * sw * 0.5;
    for (let x = X0 - off; x < X1; x += sw) {
      const x0 = x, z0 = z, x1 = x + sw, z1 = z + sd;
      const cx0 = Math.max(x0 + gap / 2, -9.64), cx1 = Math.min(x1 - gap / 2, 9.64);
      const cz0 = Math.max(z0 + gap / 2, -13.64), cz1 = Math.min(z1 - gap / 2, 13.64);
      if (cx1 - cx0 < 0.25 || cz1 - cz0 < 0.25) continue;
      const s = {
        x: (cx0 + cx1) / 2, z: (cz0 + cz1) / 2, w: cx1 - cx0, d: cz1 - cz0,
        ci: Math.floor(rand() * 5), tone: rand() * 0.14 - 0.07,
        seed: Math.floor(rand() * 1e9), crack: rand() < 0.22 ? Math.floor(rand() * 4) : 0
      };
      list.push(s);
    }
  }
  return list;
}

export function texFloor(theme, size = 1024) {
  return tex(`floor:${theme.id}:${size}`, () => {
    const W = size, H = Math.round(size * 27.4 / 19.4);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    const C = theme.colors;
    const S = W / 19.4, SH = H / 27.4;
    const px = (x) => (x + 9.7) * S, py = (z) => (z + 13.7) * SH;
    const specs = floorSpecs(theme);
    const rand = makeRand(5521);

    // ---- base joint / mortar ----
    ctx.fillStyle = C.floorJoint; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 0, W, H);

    // ---- individual painted slabs ----
    for (const s of specs) {
      const r = makeRand(s.seed);
      const x = px(s.x - s.w / 2), y = py(s.z - s.d / 2), w = s.w * S, h = s.d * SH;
      const base = C.floorSlabs[s.ci];
      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, shade(base, 0.15 + s.tone));
      grad.addColorStop(0.5, base);
      grad.addColorStop(1, shade(base, -0.17 + s.tone));
      rr(ctx, x, y, w, h, Math.min(w, h) * 0.09);
      ctx.fillStyle = grad; ctx.fill();
      // crisp bevel highlight (top-left) + soft bottom-right shade
      ctx.save(); rr(ctx, x, y, w, h, Math.min(w, h) * 0.09); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = Math.max(1.2, S * 0.035);
      ctx.beginPath(); ctx.moveTo(x + w * 0.04, y + h - w * 0.05); ctx.lineTo(x + w * 0.04, y + w * 0.05); ctx.lineTo(x + w * 0.95, y + w * 0.05); ctx.stroke();
      ctx.strokeStyle = 'rgba(30,20,50,0.14)'; ctx.lineWidth = Math.max(1.5, S * 0.045);
      ctx.beginPath(); ctx.moveTo(x + w * 0.05, y + h * 0.965); ctx.lineTo(x + w * 0.965, y + h * 0.965); ctx.lineTo(x + w * 0.965, y + h * 0.06); ctx.stroke();
      // painterly color washes & speckles / pigment grains
      const g2 = ctx.createRadialGradient(x + w * (0.25 + r() * 0.5), y + h * (0.25 + r() * 0.5), 0, x + w * 0.5, y + h * 0.5, w * 0.85);
      g2.addColorStop(0, r() < 0.5 ? 'rgba(255,250,235,0.16)' : 'rgba(90,70,110,0.10)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2; ctx.fillRect(x, y, w, h);
      speckle(ctx, r, x, y, w, h, 22, 0.03, 0.11, S * 0.012, S * 0.05, ['#ffffff', '#3a2c50', C.floorMoss, C.floorEdge]);
      // crack
      if (s.crack) {
        ctx.strokeStyle = rgba('#2c2338', 0.30); ctx.lineWidth = Math.max(1, S * 0.022);
        let cx = x + w * (0.15 + r() * 0.3), cy = y + h * (r() < 0.5 ? 0.0 : 0.9), ang = (r() < 0.5 ? 1 : -1) * (0.4 + r() * 0.3);
        ctx.beginPath(); ctx.moveTo(cx, cy);
        for (let i = 0; i < 5; i++) { cx += Math.cos(ang + (r() - 0.5) * 0.9) * w * 0.13; cy += Math.sin(ang + (r() - 0.5) * 0.9) * h * 0.16; ctx.lineTo(cx, cy); }
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
    }

    // ---- moss / frost / soot creeping through joints ----
    const jointN = 130;
    for (let i = 0; i < jointN; i++) {
      const gx = (Math.round(rand() * 11) / 11 - 0.5) * 17.6 + (rand() - 0.5) * 0.9;
      const gz = (rand() * 2 - 1) * 12.6;
      const rad = (0.12 + rand() * 0.32) * S;
      ctx.globalAlpha = 0.16 + rand() * 0.24;
      const g = ctx.createRadialGradient(px(gx), py(gz), 0, px(gx), py(gz), rad);
      const mc = theme.flags.lava ? '#241a20' : C.floorMoss;
      g.addColorStop(0, mc); g.addColorStop(1, rgba(mc, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px(gx), py(gz), rad, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ---- border inlay frame ----
    const bx = 0.62 * S, by = 0.62 * SH;
    ctx.lineWidth = Math.max(2, S * 0.055);
    ctx.strokeStyle = rgba(C.emblemB, 0.42);
    rr(ctx, bx, by, W - bx * 2, H - by * 2, S * 0.25); ctx.stroke();
    ctx.lineWidth = Math.max(1, S * 0.024);
    ctx.strokeStyle = rgba(C.emblemA, 0.36);
    rr(ctx, bx - S * 0.13, by - S * 0.13, W - bx * 2 + S * 0.26, H - by * 2 + S * 0.26, S * 0.32); ctx.stroke();
    // corner ornaments
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const cx = sx ? W - bx * 1.9 : bx * 1.9, cy = sy ? H - by * 1.9 : by * 1.9;
      ctx.save(); ctx.translate(cx, cy);
      ctx.strokeStyle = rgba(C.emblemB, 0.5); ctx.lineWidth = Math.max(1.5, S * 0.045);
      ctx.beginPath(); ctx.arc(0, 0, S * 0.42, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, S * 0.24, 0, TAU); ctx.stroke();
      ctx.fillStyle = rgba(C.emblemA, 0.55);
      for (let k = 0; k < 4; k++) { ctx.save(); ctx.rotate(k * Math.PI / 2 + Math.PI / 4); ctx.beginPath(); ctx.ellipse(0, -S * 0.33, S * 0.09, S * 0.2, 0, 0, TAU); ctx.fill(); ctx.restore(); }
      ctx.restore();
    }

    // ---- central emblem (和风罗盘樱花纹) ----
    drawFloorEmblem(ctx, px(0), py(0), S, C, theme, rand);

    // ---- wear over emblem: let slab joints & grain show through inlay ----
    ctx.save();
    ctx.globalAlpha = 0.22; ctx.strokeStyle = C.floorJoint; ctx.lineWidth = Math.max(1.5, S * 0.03);
    for (const s of specs) {
      if (Math.hypot(s.x, s.z) < 4.9) { ctx.strokeRect(px(s.x - s.w / 2) + 2, py(s.z - s.d / 2) + 2, s.w * S - 4, s.d * SH - 4); }
    }
    ctx.restore();
    speckle(ctx, rand, px(-5.2), py(-5.2), 10.4 * S, 10.4 * SH, 120, 0.03, 0.10, S * 0.015, S * 0.05, ['#ffffff', '#2c2338']);

    // ---- edge ambient occlusion (walls cast soft darkness) ----
    const aoW = 1.5;
    const edges = [
      [0, 0, 1, 0, aoW * SH], [0, H, 1, 0, -aoW * SH], [0, 0, 0, 1, aoW * S * 1.1], [W, 0, 0, 1, -aoW * S * 1.1]
    ];
    for (const [x0, y0, dx, dy, len] of edges) {
      const g = ctx.createLinearGradient(x0, y0, x0 + dx * len * (dx ? 1 : 0) + (dx ? 0 : 0), y0 + dy * len + (dx ? 0 : 0) * 1);
      const gg = dx ? ctx.createLinearGradient(x0, y0, x0 + len, y0) : ctx.createLinearGradient(x0, y0, x0, y0 + len);
      gg.addColorStop(0, 'rgba(22,16,40,0.42)'); gg.addColorStop(0.45, 'rgba(22,16,40,0.16)'); gg.addColorStop(1, 'rgba(22,16,40,0)');
      ctx.fillStyle = gg; ctx.fillRect(Math.min(x0, x0 + (dx ? len : 0)), Math.min(y0, y0 + (dy ? len : 0)), dx ? Math.abs(len) : W, dy ? Math.abs(len) : H);
    }
    // corner vignette blobs
    for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 4.2);
      g.addColorStop(0, 'rgba(18,12,36,0.30)'); g.addColorStop(1, 'rgba(18,12,36,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // ---- theme scatter on floor ----
    if (theme.flags.snow) {
      for (let i = 0; i < 46; i++) {
        const x = rand() * W, y = rand() * H, rad = (0.25 + rand() * 0.6) * S;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.7, 'rgba(240,248,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
      }
    } else if (theme.flags.lava) {
      // glowing cracks running in from the edges
      ctx.save(); ctx.shadowColor = C.emblemA; ctx.shadowBlur = S * 0.25;
      for (let i = 0; i < 12; i++) {
        let x = rand() < 0.5 ? rand() * W : (rand() < 0.5 ? S * (0.2 + rand() * 1.4) : W - S * (0.2 + rand() * 1.4));
        let y = rand() * H;
        let ang = rand() * TAU;
        ctx.strokeStyle = rand() < 0.5 ? '#ff8a3c' : '#ffb84e'; ctx.lineWidth = S * (0.025 + rand() * 0.035);
        ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y);
        for (let k = 0; k < 7; k++) { ang += (rand() - 0.5) * 1.3; x += Math.cos(ang) * S * 0.38; y += Math.sin(ang) * S * 0.38; ctx.lineTo(x, y); }
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // fallen petals / leaves
      const n = theme.foliage === 'maple' ? 110 : 95;
      for (let i = 0; i < n; i++) {
        const edgeBias = rand();
        let x = rand() * W, y = rand() * H;
        if (edgeBias < 0.72) {
          // concentrate near walls
          if (rand() < 0.5) { x = rand() < 0.5 ? (0.15 + rand() * 1.5) * S : W - (0.15 + rand() * 1.5) * S; y = rand() * H; }
          else { y = rand() < 0.5 ? (0.15 + rand() * 1.3) * SH : H - (0.15 + rand() * 1.3) * SH; x = rand() * W; }
        }
        const len = (0.10 + rand() * 0.10) * S, wid = len * (0.42 + rand() * 0.2);
        ctx.globalAlpha = 0.65 + rand() * 0.3;
        const col = theme.colors.leaf[Math.floor(rand() * theme.colors.leaf.length)];
        ctx.fillStyle = col;
        petalPath(ctx, x, y, len, wid, rand() * TAU, 0.22); ctx.fill();
        ctx.globalAlpha = 0.5; ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath(); ctx.ellipse(x - len * 0.12, y - len * 0.3, len * 0.09, len * 0.3, 0.4, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    return canvasTexture(c, { clamp: true, aniso: 16 });
  });
}

function drawFloorEmblem(ctx, cx, cy, S, C, theme, rand) {
  const U = S; // px per world unit
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  const ring = (r, w, col, a = 1) => { ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w * U; ctx.beginPath(); ctx.arc(0, 0, r * U, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; };
  const fillCircle = (r, col, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r * U, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; };

  // 外环色带
  ctx.globalAlpha = 0.80;
  ctx.strokeStyle = C.emblemA; ctx.lineWidth = 0.34 * U;
  ctx.beginPath(); ctx.arc(0, 0, 4.42 * U, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  ring(4.62, 0.07, C.emblemB, 0.9);
  ring(4.22, 0.055, C.emblemB, 0.85);
  ring(3.98, 0.035, C.emblemA, 0.65);
  // 外环刻度
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * TAU;
    const big = i % 4 === 0;
    ctx.save(); ctx.rotate(a);
    ctx.globalAlpha = big ? 0.95 : 0.55; ctx.strokeStyle = big ? C.emblemC : C.emblemB;
    ctx.lineWidth = (big ? 0.075 : 0.04) * U;
    ctx.beginPath(); ctx.moveTo(0, -4.24 * U); ctx.lineTo(0, -(big ? 4.60 : 4.46) * U); ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // 十六瓣日轮光芒
  for (let i = 0; i < 16; i++) {
    ctx.save(); ctx.rotate((i / 16) * TAU);
    const long = i % 2 === 0;
    const r0 = 3.36 * U, r1 = (long ? 3.94 : 3.72) * U, hw = (long ? 0.22 : 0.15) * U;
    ctx.beginPath(); ctx.moveTo(0, -r0);
    ctx.quadraticCurveTo(hw * 1.5, -(r0 + r1) / 2, 0, -r1);
    ctx.quadraticCurveTo(-hw * 1.5, -(r0 + r1) / 2, 0, -r0);
    ctx.closePath();
    ctx.globalAlpha = long ? 0.72 : 0.52;
    ctx.fillStyle = long ? C.emblemB : C.emblemA; ctx.fill();
    ctx.globalAlpha = 0.5; ctx.strokeStyle = C.emblemC; ctx.lineWidth = 0.022 * U; ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  ring(3.30, 0.075, C.emblemB, 0.95);
  ring(3.16, 0.03, C.emblemA, 0.7);

  // 八角星（两枚叠合方阵）
  for (let k = 0; k < 2; k++) {
    ctx.save(); ctx.rotate(k * Math.PI / 4);
    const R = (k === 0 ? 2.92 : 2.92) * U;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const x = Math.cos(a) * R, y = Math.sin(a) * R; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.closePath();
    ctx.globalAlpha = k === 0 ? 0.20 : 0.12; ctx.fillStyle = C.emblemA; ctx.fill();
    ctx.globalAlpha = 0.82; ctx.strokeStyle = C.emblemB; ctx.lineWidth = 0.05 * U; ctx.stroke();
    ctx.restore();
  }
  // 星角小圆点
  for (let i = 0; i < 8; i++) {
    ctx.save(); ctx.rotate((i / 8) * TAU + Math.PI / 8);
    const r = 2.56 * U;
    ctx.globalAlpha = 0.9; ctx.fillStyle = C.emblemC;
    ctx.beginPath(); ctx.arc(0, -r, 0.15 * U, 0, TAU); ctx.fill();
    ctx.strokeStyle = C.emblemA; ctx.lineWidth = 0.045 * U; ctx.stroke();
    ctx.restore();
  }
  // 内盘
  fillCircle(2.14, C.emblemB, 0.85);
  fillCircle(2.04, C.emblemC, 0.92);
  ring(2.14, 0.06, C.emblemC, 0.8);
  ring(1.86, 0.035, C.emblemA, 0.55);

  // 风车状五瓣樱纹
  for (let k = 0; k < 5; k++) {
    ctx.save(); ctx.rotate((k / 5) * TAU - Math.PI / 2);
    ctx.globalAlpha = 0.92; ctx.fillStyle = C.emblemA;
    petalPath(ctx, 0, -0.22 * U, 1.52 * U, 0.66 * U, 0, 0.26); ctx.fill();
    ctx.globalAlpha = 0.85; ctx.strokeStyle = C.emblemB; ctx.lineWidth = 0.04 * U; ctx.stroke();
    // petal inner highlight
    ctx.globalAlpha = 0.26; ctx.fillStyle = C.emblemC;
    petalPath(ctx, 0, -0.44 * U, 0.92 * U, 0.32 * U, 0, 0.3); ctx.fill();
    // stamen
    ctx.globalAlpha = 0.9; ctx.strokeStyle = C.emblemB; ctx.lineWidth = 0.035 * U;
    ctx.beginPath(); ctx.moveTo(0, -0.55 * U); ctx.lineTo(0, -1.16 * U); ctx.stroke();
    ctx.fillStyle = C.emblemB; ctx.beginPath(); ctx.arc(0, -1.2 * U, 0.075 * U, 0, TAU); ctx.fill();
    ctx.restore();
  }
  fillCircle(0.5, C.emblemB, 1);
  fillCircle(0.36, C.emblemC, 0.95);
  fillCircle(0.15, C.emblemB, 1);
  ctx.restore();
}

export function texFloorBump(theme) {
  return tex(`floorBump:${theme.id}`, () => {
    const W = 512, H = Math.round(512 * 27.4 / 19.4);
    const c = mkCanvas(W, H), ctx = c.getContext('2d');
    const S = W / 19.4, SH = H / 27.4;
    const px = (x) => (x + 9.7) * S, py = (z) => (z + 13.7) * SH;
    const specs = floorSpecs(theme);
    const rand = makeRand(771);
    ctx.fillStyle = '#1c1c1c'; ctx.fillRect(0, 0, W, H);
    for (const s of specs) {
      const x = px(s.x - s.w / 2), y = py(s.z - s.d / 2), w = s.w * S, h = s.d * SH;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#d8d8d8'); g.addColorStop(0.5, '#b4b4b4'); g.addColorStop(1, '#7e7e7e');
      rr(ctx, x + 1, y + 1, w - 2, h - 2, Math.min(w, h) * 0.09);
      ctx.fillStyle = g; ctx.fill();
      speckle(ctx, rand, x + 4, y + 4, w - 8, h - 8, 8, 0.05, 0.22, 1, 4, ['#ffffff', '#000000']);
      if (s.crack) {
        ctx.strokeStyle = 'rgba(20,20,20,0.7)'; ctx.lineWidth = 1.5;
        let cx = x + w * 0.4, cy = y, ang = 1.1; ctx.beginPath(); ctx.moveTo(cx, cy);
        for (let i = 0; i < 4; i++) { cx += Math.cos(ang + (rand() - 0.5)) * w * 0.16; cy += Math.sin(ang + (rand() - 0.5)) * h * 0.22; ctx.lineTo(cx, cy); }
        ctx.stroke();
      }
    }
    // emblem: engraved grooves
    ctx.save(); ctx.translate(px(0), py(0));
    ctx.strokeStyle = 'rgba(40,40,40,0.4)'; ctx.lineWidth = 2;
    for (const r of [4.42, 3.3, 2.14, 1.86]) { ctx.beginPath(); ctx.arc(0, 0, r * S, 0, TAU); ctx.stroke(); }
    ctx.restore();
    const t = canvasTexture(c, { linear: true, clamp: true, aniso: 8 });
    return t;
  });
}

/* ============================================================
   EXTERIOR GROUND — 可平铺的手绘草地 / 金秋 / 雪地 / 焦土
   ============================================================ */
export function texGround(theme) {
  return tex(`ground:${theme.id}`, () => {
    const S = 512, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(31 + theme.id.length * 7);
    ctx.fillStyle = C.grassA; ctx.fillRect(0, 0, S, S);
    const isLava = theme.flags.lava, isSnow = theme.flags.snow;
    // large soft color patches (wrapped for seamless tiling)
    const blob = (x, y, rad, col, a) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const X = x + dx * S, Y = y + dy * S;
        if (X + rad < 0 || X - rad > S || Y + rad < 0 || Y - rad > S) continue;
        const g = ctx.createRadialGradient(X, Y, 0, X, Y, rad);
        g.addColorStop(0, rgba(col, a)); g.addColorStop(0.55, rgba(col, a * 0.55)); g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g; ctx.fillRect(X - rad, Y - rad, rad * 2, rad * 2);
      }
    };
    for (let i = 0; i < 34; i++) blob(rand() * S, rand() * S, 40 + rand() * 100, [C.grassB, C.grassC, C.grassD, shade(C.grassA, 0.14), shade(C.grassA, -0.12)][i % 5], 0.34 + rand() * 0.26);
    // painterly grass blade strokes (wrapped)
    const stroke = (x, y, len, ang, col, a, lw, ctrl) => {
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const X = x + dx * S, Y = y + dy * S;
        if (X < -20 || X > S + 20 || Y < -20 || Y > S + 20) continue;
        ctx.strokeStyle = rgba(col, a); ctx.lineWidth = lw; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.quadraticCurveTo(X + Math.cos(ang) * len * 0.5 + ctrl, Y + Math.sin(ang) * len * 0.5, X + Math.cos(ang) * len, Y + Math.sin(ang) * len); ctx.stroke();
      }
    };
    const cols = isSnow ? [C.grassB, C.grassC, C.grassD, shade(C.grassA, 0.2), '#ffffff'] : [C.grassB, C.grassC, C.grassD, shade(C.grassA, 0.2), shade(C.grassB, -0.16)];
    for (let i = 0; i < 520; i++) {
      stroke(rand() * S, rand() * S, 6 + rand() * 12, -1.0 - rand() * 0.9 + (i % 3) * 0.08, cols[i % 5], 0.26 + rand() * 0.3, 1 + rand() * 1.5, (rand() - 0.5) * 8);
    }
    // tuft clusters (fan of blades)
    if (!isLava) {
      for (let i = 0; i < 30; i++) {
        const x = rand() * S, y = rand() * S, col = i % 2 ? shade(C.grassC, 0.1) : shade(C.grassD, -0.08);
        for (let k = 0; k < 7; k++) {
          const a = -Math.PI / 2 + (k - 3) * 0.22 + (rand() - 0.5) * 0.15, l = 7 + rand() * 8;
          stroke(x, y, l, a, col, 0.55, 1.4, 0);
        }
      }
    }
    // flowers / sparkles / lava details
    if (isLava) {
      // basalt plates
      for (let i = 0; i < 26; i++) {
        const x = rand() * S, y = rand() * S, rx2 = 16 + rand() * 30, ry2 = 10 + rand() * 16, rot = rand() * TAU;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const X = x + dx * S, Y = y + dy * S;
          if (X + rx2 < 0 || X - rx2 > S || Y + rx2 < 0 || Y - rx2 > S) continue;
          ctx.fillStyle = rgba(i % 2 ? '#2c2126' : '#3a2b30', 0.42);
          ctx.beginPath(); ctx.ellipse(X, Y, rx2, ry2, rot, 0, TAU); ctx.fill();
          ctx.strokeStyle = 'rgba(255,140,60,0.16)'; ctx.lineWidth = 1.4; ctx.stroke();
        }
      }
      // short glowing fissures (properly wrapped)
      ctx.save(); ctx.shadowColor = '#ff7a2e'; ctx.shadowBlur = 7;
      for (let i = 0; i < 13; i++) {
        let x = rand() * S, y = rand() * S, ang = rand() * TAU;
        const pts = [[x, y]];
        for (let k = 0; k < 5; k++) { ang += (rand() - 0.5) * 1.1; x += Math.cos(ang) * 11; y += Math.sin(ang) * 11; pts.push([x, y]); }
        const col = rand() < 0.5 ? '#ff8a3a' : '#ffb24c', lw = 1.2 + rand() * 1.4;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const ox = dx * S, oy = dy * S;
          ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); pts.forEach(([px, py], k) => { k ? ctx.lineTo(px + ox, py + oy) : ctx.moveTo(px + ox, py + oy); }); ctx.stroke();
        }
      }
      ctx.restore();
      for (let i = 0; i < 36; i++) { ctx.fillStyle = rgba('#ff9a44', 0.35 + rand() * 0.4); ctx.beginPath(); ctx.arc(rand() * S, rand() * S, 0.8 + rand() * 1.4, 0, TAU); ctx.fill(); }
    } else if (isSnow) {
      for (let i = 0; i < 26; i++) {
        const x = rand() * S, y = rand() * S, col = i % 2 ? '#ffffff' : '#cfe2f5';
        ctx.fillStyle = rgba(col, 0.5 + rand() * 0.3);
        ctx.beginPath(); ctx.ellipse(x, y, 8 + rand() * 20, 3 + rand() * 6, rand() * TAU - 0.4, 0, TAU); ctx.fill();
      }
      for (let i = 0; i < 90; i++) { ctx.fillStyle = rgba('#ffffff', 0.6 + rand() * 0.4); ctx.beginPath(); ctx.arc(rand() * S, rand() * S, 0.7 + rand() * 1.2, 0, TAU); ctx.fill(); }
      for (let i = 0; i < 16; i++) { const x = rand() * S, y = rand() * S; ctx.fillStyle = rgba('#ffd6e4', 0.7); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.5; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 2, y + Math.sin(a) * 2, 1.7, 0, TAU); ctx.fill(); } }
    } else {
      const nF = 64;
      for (let i = 0; i < nF; i++) {
        const x = rand() * S, y = rand() * S, col = C.grassDots[Math.floor(rand() * C.grassDots.length)];
        const sz = 1.5 + rand() * 1.4;
        ctx.fillStyle = rgba(col, 0.9);
        for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + 0.3; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * sz * 1.5, y + Math.sin(a) * sz * 1.5, sz, sz * 0.72, a, 0, TAU); ctx.fill(); }
        ctx.fillStyle = rgba('#ffcf4e', 0.95); ctx.beginPath(); ctx.arc(x, y, sz * 0.62, 0, TAU); ctx.fill();
      }
      // tiny clover dots
      for (let i = 0; i < 90; i++) { ctx.fillStyle = rgba(i % 2 ? '#fff6d8' : C.grassD, 0.55); ctx.beginPath(); ctx.arc(rand() * S, rand() * S, 1 + rand() * 1.3, 0, TAU); ctx.fill(); }
    }
    speckle(ctx, rand, 0, 0, S, S, 800, 0.02, 0.09, 0.7, 2.4, ['#ffffff', '#1f2a1e']);
    return canvasTexture(c, { repeat: [1, 1], aniso: 8 });
  });
}

export function texPath(theme) {
  return tex(`path:${theme.id}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(88 + theme.id.length);
    ctx.fillStyle = C.pathJoint; ctx.fillRect(0, 0, S, S);
    const cols = 3, rows = 4, cw = S / cols, ch = S / rows;
    for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
      const jx = (rand() - 0.5) * 8, jy = (rand() - 0.5) * 8;
      const x = k * cw + 3 + jx, y = r * ch + 3 + jy, w = cw - 6, h = ch - 6;
      const base = rand() < 0.5 ? C.pathA : C.pathB;
      const g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, shade(base, 0.14)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.12));
      rr(ctx, x, y, w, h, 12); ctx.fillStyle = g; ctx.fill();
      ctx.save(); rr(ctx, x, y, w, h, 12); ctx.clip();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x + 4, y + h - 10); ctx.lineTo(x + 4, y + 6); ctx.lineTo(x + w - 10, y + 6); ctx.stroke();
      speckle(ctx, rand, x, y, w, h, 10, 0.04, 0.12, 0.8, 2.6, ['#ffffff', '#2a2238', C.floorMoss]);
      ctx.restore();
    }
    // moss/frost in joints
    for (let i = 0; i < 16; i++) {
      const x = rand() * S, y = rand() * S, rad = 8 + rand() * 16;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(C.floorMoss, 0.5)); g.addColorStop(1, rgba(C.floorMoss, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    return canvasTexture(c, { repeat: [1, 1], aniso: 8 });
  });
}

/* ============================================================
   WALL / STONE / WOOD / ROOF / PLASTER
   ============================================================ */
export function texPlaster(theme) {
  return tex(`plaster:${theme.id}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(404 + theme.id.length);
    ctx.fillStyle = C.plaster; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 16; i++) {
      const x = rand() * S, y = rand() * S, rad = 26 + rand() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const col = rand() < 0.5 ? shade(C.plaster, 0.25) : shade(C.plaster, -0.12);
      g.addColorStop(0, rgba(col, 0.35)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // hairline cracks
    ctx.strokeStyle = rgba(shade(C.plaster, -0.35), 0.35); ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) {
      let x = rand() * S, y = rand() * S, a = rand() * TAU;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) { a += (rand() - 0.5) * 1.2; x += Math.cos(a) * 12; y += Math.sin(a) * 12; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    speckle(ctx, rand, 0, 0, S, S, 260, 0.02, 0.07, 0.6, 1.8, ['#ffffff', '#40342c']);
    return canvasTexture(c, { aniso: 8 });
  });
}

export function texStone(theme, scale = 1) {
  return tex(`stone:${theme.id}:${scale}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(1337 + theme.id.length * 3 + scale * 11);
    ctx.fillStyle = C.stoneJoint; ctx.fillRect(0, 0, S, S);
    const rows = 4, cols = 2, ch = S / rows, cw = S / cols;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * cw * 0.5;
      for (let k = -1; k <= cols; k++) {
        const x = k * cw + off + 2.5, y = r * ch + 2.5, w = cw - 5, h = ch - 5;
        // wrap horizontally
        const base = rand() < 0.5 ? C.stoneA : C.stoneB;
        for (const xx of [x, x - S, x + S]) {
          if (xx > S || xx + w < 0) continue;
          const g = ctx.createLinearGradient(xx, y, xx + w, y + h);
          g.addColorStop(0, shade(base, 0.15)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.13));
          rr(ctx, xx, y, w, h, 5); ctx.fillStyle = g; ctx.fill();
          ctx.save(); rr(ctx, xx, y, w, h, 5); ctx.clip();
          ctx.strokeStyle = 'rgba(255,255,255,0.30)'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(xx + 3, y + h - 8); ctx.lineTo(xx + 3, y + 3); ctx.lineTo(xx + w - 8, y + 3); ctx.stroke();
          speckle(ctx, rand, xx, y, w, h, 9, 0.04, 0.12, 1, 3.2, ['#ffffff', '#2a2238', C.moss]);
          ctx.restore();
        }
      }
    }
    // moss / frost / soot accents
    for (let i = 0; i < 14; i++) {
      const x = rand() * S, y = rand() * S, rad = 8 + rand() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(C.moss, 0.42)); g.addColorStop(1, rgba(C.moss, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    return canvasTexture(c, { aniso: 8 });
  });
}

export function texWood(theme, variant = 'timber') {
  return tex(`wood:${theme.id}:${variant}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(220 + variant.length * 13);
    const base = variant === 'crate' ? C.crate : C.timber;
    const dark = variant === 'crate' ? C.crateDark : C.timberDark;
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    // plank divisions
    const planks = 4, pw = S / planks;
    for (let p = 0; p < planks; p++) {
      const x0 = p * pw;
      ctx.fillStyle = rgba(rand() < 0.5 ? shade(base, 0.08) : shade(base, -0.07), 0.5);
      ctx.fillRect(x0, 0, pw, S);
      // grain
      for (let i = 0; i < 16; i++) {
        const gx = x0 + 5 + rand() * (pw - 10), amp = 2 + rand() * 4, ph = rand() * 6, col = rand() < 0.5 ? dark : shade(base, 0.2);
        ctx.strokeStyle = rgba(col, 0.22 + rand() * 0.25); ctx.lineWidth = 0.8 + rand() * 1.6;
        ctx.beginPath();
        for (let y = -4; y <= S + 4; y += 12) { const X = gx + Math.sin(y * 0.045 + ph) * amp; y === -4 ? ctx.moveTo(X, y) : ctx.lineTo(X, y); }
        ctx.stroke();
      }
      // knots
      if (rand() < 0.6) {
        const kx = x0 + pw * (0.3 + rand() * 0.4), ky = rand() * S;
        for (let k = 3; k >= 1; k--) { ctx.strokeStyle = rgba(dark, 0.32); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(kx, ky, k * 2.4, k * 4.5, 0, 0, TAU); ctx.stroke(); }
      }
      // plank edge
      ctx.fillStyle = rgba(dark, 0.65); ctx.fillRect(x0, 0, 2.5, S);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x0 + 2.5, 0, 1.5, S);
    }
    speckle(ctx, rand, 0, 0, S, S, 180, 0.02, 0.08, 0.6, 2, ['#ffffff', '#1a1014']);
    return canvasTexture(c, { aniso: 8 });
  });
}

export function texRoof(theme) {
  return tex(`roof:${theme.id}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(66 + theme.id.length);
    ctx.fillStyle = C.roofB; ctx.fillRect(0, 0, S, S);
    const cols = 8, cw = S / cols, rows = 4, rh = S / rows;
    for (let k = 0; k < cols; k++) {
      const x = k * cw;
      const g = ctx.createLinearGradient(x, 0, x + cw, 0);
      g.addColorStop(0, C.roofB); g.addColorStop(0.2, shade(C.roofA, 0.14)); g.addColorStop(0.42, C.roofA); g.addColorStop(0.5, shade(C.roofA, 0.3));
      g.addColorStop(0.6, C.roofA); g.addColorStop(0.82, shade(C.roofA, -0.2)); g.addColorStop(1, shade(C.roofB, -0.12));
      ctx.fillStyle = g; ctx.fillRect(x, 0, cw, S);
      ctx.fillStyle = rgba(shade(C.roofB, -0.35), 0.85); ctx.fillRect(x, 0, 2.5, S);
    }
    // overlapping tile rows (scalloped)
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      ctx.fillStyle = rgba(shade(C.roofB, -0.32), 0.6); ctx.fillRect(0, y, S, 3.5);
      ctx.fillStyle = rgba(C.roofRidge, 0.22); ctx.fillRect(0, y + 3.5, S, 5);
      for (let k = 0; k < cols; k++) {
        const x = k * cw + cw / 2;
        ctx.strokeStyle = rgba(C.roofRidge, 0.7); ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(x, y + rh * 0.88, cw * 0.43, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        ctx.fillStyle = rgba(C.roofRidge, 0.5); ctx.beginPath(); ctx.arc(x + cw / 2 - 2, y + rh * 0.86, 3, 0, TAU); ctx.fill();
      }
    }
    // snow dusting
    if (theme.flags.snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 12; i++) { const x = rand() * S, y = rand() * S * 0.5, w = 20 + rand() * 40; ctx.beginPath(); ctx.ellipse(x, y, w, 7 + rand() * 6, 0, 0, TAU); ctx.fill(); }
    }
    return canvasTexture(c, { aniso: 8 });
  });
}

export function texBark(theme) {
  return tex(`bark:${theme.id}`, () => {
    const S = 128, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(31);
    ctx.fillStyle = C.trunk; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 34; i++) {
      const x = rand() * S, w = 2 + rand() * 5, col = rand() < 0.55 ? C.trunkDark : shade(C.trunk, 0.22);
      ctx.strokeStyle = rgba(col, 0.35 + rand() * 0.3); ctx.lineWidth = w;
      ctx.beginPath();
      for (let y = 0; y <= S; y += 10) { const X = x + Math.sin(y * 0.07 + i) * 4; y === 0 ? ctx.moveTo(X, y) : ctx.lineTo(X, y); }
      ctx.stroke();
    }
    return canvasTexture(c, { aniso: 4 });
  });
}

/* ============================================================
   FOLIAGE — 手绘叶团 / 樱花 / 枫叶 / 松针
   ============================================================ */
export function texFoliage(theme, kind = 'leaf', seed = 0) {
  return tex(`foliage:${theme.id}:${kind}:${seed}`, () => {
    const S = 384, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(500 + seed * 97 + kind.length * 13);
    let pal = C.leaf, hi = C.leafHi, dark = C.leafDark;
    let style = theme.foliage === 'snow' && kind === 'leaf' ? 'pine' : theme.foliage === 'maple' ? 'maple' : 'blossom';
    if (kind === 'plum') { pal = C.plum || C.leaf; hi = C.plumHi || C.leafHi; dark = shade(pal[4], -0.28); style = 'blossom'; }
    if (kind === 'bush') { pal = C.bush; hi = C.bushHi; dark = shade(C.bush[1], -0.42); style = 'bush'; }
    const at = (i) => pal[Math.min(i, pal.length - 1)];
    let base = at(4);
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    const K = S / 256; // 分辨率缩放
    // 底色大块明暗（手绘体积感）
    for (let i = 0; i < 18; i++) {
      const x = rand() * S, y = rand() * S, rad = (42 + rand() * 70) * K;
      const col = i % 3 === 0 ? dark : (i % 3 === 1 ? at(2) : at(3));
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, rgba(col, 0.62)); g.addColorStop(0.55, rgba(col, 0.34)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    // 叶簇笔触
    const dab = (x, y, size, col, a) => {
      ctx.fillStyle = rgba(col, a);
      if (style === 'pine') {
        const ang = rand() * TAU, len = size * 1.5;
        ctx.strokeStyle = rgba(col, a); ctx.lineWidth = (1.1 + rand() * 1.5) * K; ctx.lineCap = 'round';
        for (let k = 0; k < 3; k++) { const aa = ang + k * 0.5 - 0.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(aa) * len, y + Math.sin(aa) * len); ctx.stroke(); }
      } else if (style === 'maple') {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rand() * TAU);
        ctx.beginPath();
        for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2, rr = k % 2 === 0 ? size : size * 0.4; k === 0 ? ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); ctx.restore();
      } else if (style === 'bush') {
        ctx.beginPath(); ctx.ellipse(x, y, size * 1.2, size * 0.66, rand() * TAU, 0, TAU); ctx.fill();
      } else {
        // 樱瓣 / 花簇
        const r = rand();
        if (r < 0.42) {
          const br = size * 0.7;
          for (let k = 0; k < 5; k++) { const a = k * TAU / 5 + rand() * 0.25; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * br * 0.72, y + Math.sin(a) * br * 0.72, br * 0.68, br * 0.46, a, 0, TAU); ctx.fill(); }
          ctx.fillStyle = rgba('#fff6da', 0.75); ctx.beginPath(); ctx.arc(x, y, br * 0.22, 0, TAU); ctx.fill();
        } else {
          ctx.beginPath(); ctx.ellipse(x, y, size, size * 0.56, rand() * TAU, 0, TAU); ctx.fill();
        }
      }
    };
    const n = style === 'pine' ? 1100 : style === 'maple' ? 760 : 820;
    for (let i = 0; i < n; i++) {
      const x = rand() * S, y = rand() * S;
      const col = pal[Math.floor(rand() * pal.length)];
      dab(x, y, (3.4 + rand() * (style === 'maple' ? 5.4 : 4.4)) * K, col, 0.55 + rand() * 0.42);
    }
    // 亮芯
    for (let i = 0; i < 90; i++) {
      const x = rand() * S, y = rand() * S, r = (1 + rand() * 1.8) * K;
      ctx.fillStyle = rgba(hi, 0.7 + rand() * 0.3);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    // 体积罩染：上亮下暗
    const top = ctx.createLinearGradient(0, 0, 0, S);
    top.addColorStop(0, 'rgba(255,250,240,0.10)'); top.addColorStop(0.45, 'rgba(255,255,255,0)'); top.addColorStop(1, 'rgba(30,8,42,0.32)');
    ctx.fillStyle = top; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 30; i++) {
      const x = rand() * S, y = rand() * S, rad = (8 + rand() * 20) * K;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const col = rand() < 0.55 ? at(1) : dark;
      g.addColorStop(0, rgba(col, 0.42)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
    if (theme.flags.snow && style === 'pine') {
      for (let i = 0; i < 120; i++) {
        const x = rand() * S, y = rand() * S, rad = (4 + rand() * 13) * K;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(236,247,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rad, rad * 0.72, 0, 0, TAU); ctx.fill();
      }
    }
    return canvasTexture(c, { aniso: 4 });
  });
}

/* ============================================================
   PROPS — 陶器纹样 / 旗帜 / 魔法封印 / 准星 / 光晕 / 粒子
   ============================================================ */
export function texPot(theme, variant = 0) {
  return tex(`pot:${theme.id}:${variant}`, () => {
    const W = 256, H = 128, c = mkCanvas(W, H), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(71 + variant * 17);
    const base = variant === 0 ? C.pot : mixHex(C.pot, C.emblemA, 0.35);
    ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
    // glaze shading bands (v: bottom→top is up in canvas? flipY makes canvas top = v=1 = top of lathe)
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, shade(base, 0.22)); g.addColorStop(0.5, base); g.addColorStop(1, shade(base, -0.22));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // decorative bands
    ctx.fillStyle = rgba(C.potBand, 0.85);
    ctx.fillRect(0, 16, W, 7); ctx.fillRect(0, 52, W, 5); ctx.fillRect(0, 76, W, 9); ctx.fillRect(0, 108, W, 6);
    ctx.fillStyle = rgba(C.potAccent, 0.9);
    ctx.fillRect(0, 23, W, 2.5); ctx.fillRect(0, 49, W, 2);
    // zigzag pattern between bands
    ctx.strokeStyle = rgba(C.potAccent, 0.92); ctx.lineWidth = 2.6; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 16; i++) { const x = i * W / 16; const y = i % 2 === 0 ? 36 : 46; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    // seigaiha-ish arcs
    ctx.strokeStyle = rgba(C.potAccent, 0.8); ctx.lineWidth = 2.2;
    for (let i = 0; i < 8; i++) {
      const x = i * 32 + 16;
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x, 104, 10 - k * 3, Math.PI, TAU); ctx.stroke(); }
    }
    // little petals band
    for (let i = 0; i < 12; i++) {
      const x = i * W / 12 + 8;
      ctx.fillStyle = rgba(C.potAccent, 0.85);
      ctx.beginPath(); ctx.ellipse(x, 90, 3.2, 6.5, i % 2 ? 0.5 : -0.5, 0, TAU); ctx.fill();
    }
    speckle(ctx, rand, 0, 0, W, H, 60, 0.03, 0.09, 0.8, 2, ['#ffffff', '#20141c']);
    return canvasTexture(c, { aniso: 8 });
  });
}

export function texBanner(theme, variant = 0) {
  return tex(`banner:${theme.id}:${variant}`, () => {
    const W = 160, H = 320, c = mkCanvas(W, H), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(120 + variant * 7);
    // cloth base
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, variant ? '#f8f0de' : '#fff8ea'); g.addColorStop(0.55, variant ? '#f1e6cf' : '#f8eedb'); g.addColorStop(1, variant ? '#e4d6ba' : '#e8dcc4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // top/bottom accent bands
    ctx.fillStyle = C.accent; ctx.fillRect(0, 0, W, 26); ctx.fillRect(0, H - 30, W, 30);
    ctx.fillStyle = C.gold; ctx.fillRect(0, 26, W, 5); ctx.fillRect(0, H - 36, W, 6);
    // swirl motifs on bands
    ctx.fillStyle = rgba(C.gold, 0.9);
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(16 + i * 32, 13, 5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(16 + i * 32, H - 15, 5, 0, TAU); ctx.fill(); }
    // crest: sun ring + stylized arrow/sakura
    const cx = W / 2, cy = H * 0.42;
    ctx.strokeStyle = C.accent; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(cx, cy, 46, 0, TAU); ctx.stroke();
    ctx.strokeStyle = rgba(C.gold, 0.95); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, 38, 0, TAU); ctx.stroke();
    // arrow crossing crest
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(-Math.PI / 4);
    ctx.strokeStyle = C.accent; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-52, 34); ctx.lineTo(44, -38); ctx.stroke();
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(54, -46); ctx.lineTo(28, -40); ctx.lineTo(46, -20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(C.accent, 0.9); ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(44, -38, 26, Math.PI * 0.55, Math.PI * 1.35); ctx.stroke();
    ctx.restore();
    // 5-petal flower at center
    for (let k = 0; k < 5; k++) { ctx.save(); ctx.translate(cx, cy); ctx.rotate(k * TAU / 5); ctx.fillStyle = rgba(C.accent, 0.92); ctx.beginPath(); ctx.ellipse(0, -13, 6, 11, 0, 0, TAU); ctx.fill(); ctx.restore(); }
    ctx.fillStyle = C.gold; ctx.beginPath(); ctx.arc(cx, cy, 6, 0, TAU); ctx.fill();
    // vertical calligraphy-like brush strokes (abstract kanji feel)
    ctx.strokeStyle = rgba(shade(C.timberDark, -0.1), 0.86); ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      const yy = H * 0.66 + k * 26, cx2 = cx + (rand() - 0.5) * 6;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(cx2 - 24, yy); ctx.lineTo(cx2 + 24, yy + 2); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(cx2, yy - 10); ctx.lineTo(cx2, yy + 15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx2 - 17, yy + 14); ctx.lineTo(cx2 - 26, yy + 20); ctx.moveTo(cx2 + 17, yy + 14); ctx.lineTo(cx2 + 26, yy + 19); ctx.stroke();
    }
    // cloth folds
    for (let i = 0; i < 4; i++) {
      const x = 18 + i * 40 + rand() * 8;
      const fg = ctx.createLinearGradient(x - 10, 0, x + 10, 0);
      fg.addColorStop(0, 'rgba(60,40,30,0)'); fg.addColorStop(0.5, 'rgba(60,40,30,0.13)'); fg.addColorStop(1, 'rgba(60,40,30,0)');
      ctx.fillStyle = fg; ctx.fillRect(x - 10, 0, 20, H);
    }
    return canvasTexture(c, { clamp: true, aniso: 8 });
  });
}

export function texSeal() {
  return tex('seal', () => {
    const S = 512, c = mkCanvas(S, S), ctx = c.getContext('2d');
    ctx.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2;
    ctx.translate(cx, cy);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const U = S / 10; // 5 units radius
    const ring = (r, w, a = 1) => { ctx.globalAlpha = a; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1; };
    ring(4.7 * U, 0.11 * U, 0.95);
    ring(4.45 * U, 0.035 * U, 0.7);
    ring(3.55 * U, 0.06 * U, 0.85);
    ring(2.2 * U, 0.06 * U, 0.8);
    ring(1.05 * U, 0.05 * U, 0.75);
    // radial rune ticks between outer rings
    for (let i = 0; i < 48; i++) {
      ctx.save(); ctx.rotate(i * TAU / 48);
      ctx.globalAlpha = i % 4 === 0 ? 0.95 : 0.6; ctx.lineWidth = i % 4 === 0 ? 0.075 * U : 0.035 * U;
      ctx.beginPath(); ctx.moveTo(0, -4.5 * U); ctx.lineTo(0, -(i % 4 === 0 ? 3.95 : 4.22) * U); ctx.stroke();
      ctx.restore();
    }
    // abstract rune glyphs in the band between 2.7..3.4
    for (let i = 0; i < 12; i++) {
      ctx.save(); ctx.rotate(i * TAU / 12);
      ctx.translate(0, -3.05 * U); ctx.globalAlpha = 0.85; ctx.lineWidth = 0.055 * U;
      const glyph = i % 6;
      ctx.beginPath();
      if (glyph === 0) { ctx.moveTo(-0.18 * U, -0.2 * U); ctx.lineTo(0, 0.2 * U); ctx.lineTo(0.18 * U, -0.2 * U); ctx.moveTo(-0.12 * U, 0.02 * U); ctx.lineTo(0.12 * U, 0.02 * U); }
      else if (glyph === 1) { ctx.arc(0, 0, 0.16 * U, 0.4, 5.4); ctx.moveTo(0.1 * U, -0.1 * U); ctx.lineTo(0, 0.16 * U); }
      else if (glyph === 2) { ctx.moveTo(-0.18 * U, -0.18 * U); ctx.lineTo(0.18 * U, 0.18 * U); ctx.moveTo(0.18 * U, -0.18 * U); ctx.lineTo(-0.18 * U, 0.18 * U); ctx.moveTo(0, -0.22 * U); ctx.lineTo(0, 0.22 * U); }
      else if (glyph === 3) { ctx.moveTo(-0.16 * U, -0.18 * U); ctx.lineTo(-0.16 * U, 0.18 * U); ctx.lineTo(0.18 * U, 0.04 * U); ctx.moveTo(0.05 * U, -0.02 * U); ctx.lineTo(0.18 * U, 0.16 * U); }
      else if (glyph === 4) { ctx.moveTo(-0.2 * U, 0); ctx.quadraticCurveTo(0, -0.26 * U, 0.2 * U, 0); ctx.quadraticCurveTo(0, 0.26 * U, -0.2 * U, 0); }
      else { ctx.moveTo(0, -0.2 * U); ctx.lineTo(0, 0.2 * U); ctx.moveTo(-0.16 * U, -0.08 * U); ctx.lineTo(0.16 * U, -0.08 * U); ctx.moveTo(-0.16 * U, 0.1 * U); ctx.lineTo(0.16 * U, 0.1 * U); }
      ctx.stroke(); ctx.restore();
    }
    // hexagram / octagram
    for (let k = 0; k < 2; k++) {
      ctx.save(); ctx.rotate(k * Math.PI / 4);
      ctx.globalAlpha = 0.8; ctx.lineWidth = 0.06 * U; ctx.beginPath();
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; const x = Math.cos(a) * 2.6 * U, y = Math.sin(a) * 2.6 * U; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.closePath(); ctx.stroke(); ctx.restore();
    }
    // center flower
    for (let k = 0; k < 8; k++) {
      ctx.save(); ctx.rotate(k * TAU / 8);
      ctx.globalAlpha = 0.9; ctx.lineWidth = 0.05 * U;
      ctx.beginPath(); ctx.ellipse(0, -0.75 * U, 0.24 * U, 0.55 * U, 0, 0, TAU); ctx.stroke();
      ctx.restore();
    }
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(0, 0, 0.32 * U, 0, TAU); ctx.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  });
}

export function texReticle() {
  return tex('reticle', () => {
    const S = 128, c = mkCanvas(S, S), ctx = c.getContext('2d');
    ctx.translate(S / 2, S / 2);
    ctx.strokeStyle = '#ffffff'; ctx.fillStyle = '#ffffff'; ctx.lineCap = 'round';
    ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 6;
    ctx.lineWidth = 5; ctx.globalAlpha = 0.95;
    for (let k = 0; k < 4; k++) { ctx.save(); ctx.rotate(k * Math.PI / 2); ctx.beginPath(); ctx.arc(0, 0, 42, 0.22, Math.PI / 2 - 0.22); ctx.stroke(); ctx.restore(); }
    // 4 inward arrow heads
    for (let k = 0; k < 4; k++) {
      ctx.save(); ctx.rotate(k * Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(0, -58); ctx.lineTo(11, -42); ctx.lineTo(0, -47); ctx.lineTo(-11, -42); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0; ctx.globalAlpha = 0.8; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 22, 0, TAU); ctx.stroke();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

export function texGlow() {
  return tex('glow', () => {
    const S = 128, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.32)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.08)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

export function texFlame() {
  return tex('flame', () => {
    const S = 128, c = mkCanvas(S, 192), ctx = c.getContext('2d');
    ctx.translate(S / 2, 192 * 0.62);
    // layered teardrop glow
    const blob = (rx, ry, stops) => {
      ctx.save(); ctx.scale(rx, ry);
      const g = ctx.createRadialGradient(0, 0.15, 0.05, 0, 0, 1);
      stops.forEach(([p, col]) => g.addColorStop(p, col));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill();
      // tongue upward
      ctx.beginPath(); ctx.moveTo(-0.8, -0.1); ctx.quadraticCurveTo(-0.45, -1.0, 0, -2.1); ctx.quadraticCurveTo(0.45, -1.0, 0.8, -0.1); ctx.closePath(); ctx.fill();
      ctx.restore();
    };
    blob(46, 40, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,236,170,0.95)'], [0.7, 'rgba(255,170,60,0.6)'], [1, 'rgba(255,120,30,0)']]);
    blob(30, 30, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,240,0.95)'], [1, 'rgba(255,230,160,0)']]);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

/** 粒子贴图：白色形状，由顶点色调色 */
export function texParticle(type) {
  return tex('particle:' + type, () => {
    const S = 64, c = mkCanvas(S, S), ctx = c.getContext('2d');
    ctx.translate(S / 2, S / 2);
    if (type === 'petal') {
      const g = ctx.createLinearGradient(0, -28, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(245,240,250,0.95)'); g.addColorStop(1, 'rgba(220,200,220,0.85)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(0, 26);
      ctx.bezierCurveTo(24, 12, 22, -20, 5, -26);
      ctx.lineTo(0, -17); ctx.lineTo(-5, -26);
      ctx.bezierCurveTo(-22, -20, -24, 12, 0, 26); ctx.fill();
    } else if (type === 'leaf') {
      const g = ctx.createLinearGradient(0, -26, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(210,190,170,0.92)');
      ctx.fillStyle = g;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU - Math.PI / 2, rr = k % 2 === 0 ? 27 : 11; k === 0 ? ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill();
    } else if (type === 'snow') {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
    } else { // ember / soft dot
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,245,225,0.8)'); g.addColorStop(1, 'rgba(255,200,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

export function texGrassTuft(theme) {
  return tex(`grassTuft:${theme.id}`, () => {
    const S = 96, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(17 + theme.id.length * 5);
    ctx.lineCap = 'round';
    const cols = theme.flags.snow ? ['#bfd8e8', '#8fb7cf', '#dcf0fb'] : theme.flags.lava ? ['#7a4a44', '#a85a42', '#4f3838'] : [C.grassD, C.grassB, shade(C.grassA, 0.2), shade(C.grassC, 0.12)];
    for (let i = 0; i < 15; i++) {
      const x0 = S * (0.2 + rand() * 0.6), x1 = S * (0.08 + rand() * 0.84), h = S * (0.42 + rand() * 0.52);
      ctx.strokeStyle = rgba(cols[i % cols.length], 0.95); ctx.lineWidth = 2.2 + rand() * 2.4;
      ctx.beginPath(); ctx.moveTo(x0, S); ctx.quadraticCurveTo((x0 + x1) / 2 + (rand() - 0.5) * 8, S - h * 0.6, x1, S - h); ctx.stroke();
    }
    // a little flower or highlight
    if (theme.flags.snow) {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(20 + i * 14, S - 20 - (i % 2) * 8, 10, 6, 0, 0, TAU); ctx.fill(); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  });
}

/** 开门光柱（下亮上淡、两侧柔边） */
export function texBeam() {
  return tex('beam', () => {
    const W = 64, H = 160, c = mkCanvas(W, H), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, H, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'destination-in';
    const h = ctx.createLinearGradient(0, 0, W, 0);
    h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.28, 'rgba(0,0,0,0.85)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(0.72, 'rgba(0,0,0,0.85)'); h.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = h; ctx.fillRect(0, 0, W, H);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

/** 贴地柔边色块（用于外部草地打破平铺感） */
export function texGroundPatch(theme, variant = 0) {
  return tex(`groundPatch:${theme.id}:${variant}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(300 + variant * 31 + theme.id.length);
    const cols = variant % 2 === 0 ? [C.grassB, C.grassD] : [C.grassC, shade(C.grassA, 0.12)];
    for (let i = 0; i < 16; i++) {
      const a = rand() * TAU, dist = Math.sqrt(rand()) * S * 0.22, x = S / 2 + Math.cos(a) * dist, y = S / 2 + Math.sin(a) * dist, rad = S * (0.16 + rand() * 0.2);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      const col = cols[i % 2];
      g.addColorStop(0, rgba(col, 0.75)); g.addColorStop(0.55, rgba(col, 0.35)); g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
    // blades
    ctx.lineCap = 'round';
    for (let i = 0; i < 110; i++) {
      const a = rand() * TAU, dist = Math.sqrt(rand()) * S * 0.34, x = S / 2 + Math.cos(a) * dist, y = S / 2 + Math.sin(a) * dist;
      const col = [C.grassB, C.grassC, C.grassD, shade(C.grassA, 0.18)][i % 4];
      ctx.strokeStyle = rgba(col, 0.55); ctx.lineWidth = 1.2 + rand() * 1.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 2, y - 5, x + (rand() - 0.5) * 8, y - 8 - rand() * 5); ctx.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

/** 柔边圆形阴影贴花 */
export function texBlobShadow() {
  return tex('blobShadow', () => {
    const S = 128, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(0,0,0,0.9)'); g.addColorStop(0.5, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.needsUpdate = true;
    return t;
  });
}

/** 史莱姆果冻渐变（白色高光→中间色→底部深色，与材质颜色相乘） */
export function texSlime() {
  return tex('slimeGradient', () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, S);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, '#f6f8ff'); g.addColorStop(0.62, '#d9dff2'); g.addColorStop(0.86, '#b3bbdd'); g.addColorStop(1, '#9aa3cc');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    // soft inner glow blobs
    for (let i = 0; i < 9; i++) {
      const x = 30 + Math.random() * 196, y = 60 + Math.random() * 150, rad = 30 + Math.random() * 50;
      const g2 = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g2.addColorStop(0, 'rgba(255,255,255,0.35)'); g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill();
    }
    return canvasTexture(c, { clamp: true, aniso: 4 });
  });
}

/** 树影斑驳贴花（透过花叶洒下的柔和阴影，用于地面阴影层） */
export function texDapple(seed = 0) {
  return tex('dapple:' + seed, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const rand = makeRand(900 + seed * 37);
    const palette = ['20,24,64', '26,22,66', '18,30,66'];
    for (let i = 0; i < 52; i++) {
      const a = rand() * TAU, dist = Math.pow(rand(), 0.72) * 94;
      const x = S / 2 + Math.cos(a) * dist, y = S / 2 + Math.sin(a) * dist * 0.82;
      const rx = 9 + rand() * 15, ry = 4 + rand() * 8, rot = rand() * TAU;
      const col = palette[i % 3];
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, `rgba(${col},${0.5 + rand() * 0.28})`); g.addColorStop(0.68, `rgba(${col},0.3)`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill(); ctx.restore();
    }
    // a few branch streaks
    for (let i = 0; i < 5; i++) {
      const x = S / 2 + (rand() - 0.5) * 100, y = S / 2 + (rand() - 0.5) * 80;
      ctx.strokeStyle = 'rgba(20,22,60,0.28)'; ctx.lineWidth = 2 + rand() * 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (rand() - 0.5) * 40, y + (rand() - 0.5) * 30, x + (rand() - 0.5) * 70, y + (rand() - 0.5) * 50); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createRadialGradient(S / 2, S / 2, S * 0.08, S / 2, S / 2, S * 0.5);
    mask.addColorStop(0, 'rgba(0,0,0,1)'); mask.addColorStop(0.7, 'rgba(0,0,0,0.85)'); mask.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mask; ctx.fillRect(0, 0, S, S);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
    return t;
  });
}

/** 水面 / 岩浆池波纹（可平铺，自发光风格） */
export function texWater(theme) {
  return tex(`water:${theme.id}`, () => {
    const S = 256, c = mkCanvas(S, S), ctx = c.getContext('2d');
    const C = theme.colors, rand = makeRand(909);
    const isLava = theme.flags.lava;
    if (!isLava) {
      // deep → shallow painterly gradient
      const g = ctx.createLinearGradient(0, 0, S, S);
      g.addColorStop(0, C.waterA); g.addColorStop(0.5, C.waterB); g.addColorStop(1, C.waterA);
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      // broad soft current bands
      for (let i = 0; i < 16; i++) {
        const x = rand() * S, y = rand() * S, rx = 26 + rand() * 50, ry = 5 + rand() * 10, rot = (rand() - 0.5) * 0.5;
        ctx.fillStyle = rgba(i % 2 ? shade(C.waterB, -0.25) : shade(C.waterA, 0.3), 0.28);
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill();
      }
      // wavy highlight strokes
      for (let i = 0; i < 40; i++) {
        const x = rand() * S, y = rand() * S, len = 12 + rand() * 30;
        ctx.strokeStyle = rgba('#ffffff', 0.25 + rand() * 0.5);
        ctx.lineWidth = 1.4 + rand() * 2.2; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + len / 2, y - 4 - rand() * 5, x + len, y); ctx.stroke();
      }
      // sparkles
      for (let i = 0; i < 14; i++) {
        const x = rand() * S, y = rand() * S, r = 2 + rand() * 2.5;
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r, y); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
      }
    } else {
      // molten lava: glowing base + dark crust plates + bright veins
      const g = ctx.createRadialGradient(S * 0.5, S * 0.5, 10, S * 0.5, S * 0.5, S * 0.7);
      g.addColorStop(0, '#ffd35a'); g.addColorStop(0.45, '#ff9a30'); g.addColorStop(1, '#e2441f');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 16; i++) {
        const x = rand() * S, y = rand() * S, rx = 14 + rand() * 26, ry = 9 + rand() * 16, rot = rand() * TAU;
        ctx.fillStyle = rgba(i % 3 === 0 ? '#4a1d16' : '#6b2a1c', 0.85);
        ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, TAU); ctx.fill();
        ctx.strokeStyle = 'rgba(255,214,110,0.75)'; ctx.lineWidth = 2; ctx.stroke();
      }
      for (let i = 0; i < 18; i++) {
        const x = rand() * S, y = rand() * S, r = 2 + rand() * 3;
        ctx.fillStyle = 'rgba(255,244,200,0.9)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
    }
    return canvasTexture(c, { aniso: 4 });
  });
}

