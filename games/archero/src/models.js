/* ============================================================
   models.js — 角色模型：动漫风弓箭手主角 + 8 种敌人 / Boss
   全部由 three.js 基础几何体程序化拼装，带描边、接触阴影与
   专属色板；输出 parts 供 main.js 做程序化动画。
   ============================================================ */
import * as THREE from 'three';
import { G, add, mat, basicMat, basicHDR, hdr, addOutlines, blobShadow, glowSprite } from './art.js';
import { texSlime, texPot } from './textures.js';

const SKIN = 0xffd9b6;
const U = (extra) => ({ unique: true, ...extra });

/* ---------------- face helpers ---------------- */
function animeEye(parent, x, y, z, r, o = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g);
  const flip = o.flip ? -1 : 1;
  add(g, G.sphere(r, 14, 10), o.white ?? 0xffffff, 0, 0, 0, U({ sx: o.sx ?? 0.88, sy: o.sy ?? 1.1, sz: 0.38, emissive: 0x666677, emissiveIntensity: 0.4, noOutline: true, receive: false, cast: false, rimStrength: 0 }));
  add(g, G.sphere(r * 0.8, 12, 9), o.iris ?? 0x3a9e6c, 0, -r * 0.02, r * 0.26, U({ sx: 0.92, sy: 1.04, sz: 0.38, emissive: o.iris ?? 0x3a9e6c, emissiveIntensity: o.glow ?? 0.5, noOutline: true, receive: false, cast: false, rimStrength: 0 }));
  if (!o.noPupil) add(g, G.sphere(r * 0.44, 10, 8), o.pupil ?? 0x1b2030, 0, -r * 0.04, r * 0.42, U({ sx: 0.95, sy: 1.12, sz: 0.36, noOutline: true, receive: false, cast: false, rimStrength: 0 }));
  add(g, G.sphere(r * 0.3, 8, 6), basicHDR(0xffffff, 1.3), -0.3 * r * flip, 0.36 * r, 0.54 * r, { cast: false, receive: false, outline: false });
  add(g, G.sphere(r * 0.14, 6, 5), basicHDR(0xffffff, 1.05), 0.24 * r * flip, -0.24 * r, 0.52 * r, { cast: false, receive: false, outline: false });
  if (o.lid) {
    // heavy upper eyelid/lash
    add(g, G.box(r * 1.9, r * 0.32, r * 0.3), o.lid, 0, r * 0.98 * (o.sy ?? 1.1) * 0.82, r * 0.1, U({ rz: -0.12 * flip, noOutline: true, cast: false, receive: false, rimStrength: 0 }));
  }
  return g;
}

function brow(parent, x, y, z, w, color = 0x4a2c24, tilt = 0.3, thick = 0.05) {
  return add(parent, G.box(w, thick, 0.05), color, x, y, z, U({ rz: tilt * Math.sign(x), noOutline: true, cast: false, receive: false, rimStrength: 0 }));
}

function blush(parent, x, y, z, r = 0.07, o = {}) {
  return add(parent, G.sphere(r, 10, 6), 0xff8fa3, x, y, z, U({ sx: 1.3, sy: 0.58, sz: 0.25, transparent: true, opacity: 0.6, noOutline: true, cast: false, receive: false, rimStrength: 0, ...o }));
}

/* ---------------- bow ---------------- */
export function buildBow(opts = {}) {
  const g = new THREE.Group();
  const s = opts.scale ?? 1;
  const wood = opts.wood ?? 0x9a5a32, dark = opts.dark ?? 0x6e3d20, accent = opts.accent ?? 0xf2c14e;
  const pts = [[0, 0.88, -0.2], [0, 0.7, 0.09], [0, 0.44, 0.2], [0, 0.17, 0.09], [0, 0.03, 0.0], [0, -0.03, 0.0], [0, -0.17, 0.09], [0, -0.44, 0.2], [0, -0.7, 0.09], [0, -0.88, -0.2]].map((p) => new THREE.Vector3(p[0], p[1] * s, p[2] * s));
  const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), 44, 0.048 * s, 8, false);
  add(g, tube, wood, 0, 0, 0, U({ outline: true, rimStrength: 0.55, spec: 0xffffff, specStrength: 0.35, specPower: 24 }));
  // grip
  add(g, G.cyl(0.06 * s, 0.06 * s, 0.3 * s, 12), dark, 0, 0, 0.04 * s, U({ outline: true }));
  for (const yy of [-0.16, 0.16]) add(g, G.torus(0.062 * s, 0.02 * s, 6, 14), accent, 0, yy * s, 0.045 * s, U({ rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 }));
  // golden limb ornaments
  for (const side of [-1, 1]) {
    add(g, G.sphere(0.088 * s, 10, 8), accent, 0, side * 0.47 * s, 0.2 * s, U({ sx: 0.55, sy: 1.3, sz: 0.85, spec: 0xffffff, specStrength: 0.65, outline: true }));
    add(g, G.cone(0.05 * s, 0.17 * s, 8), accent, 0, side * 0.83 * s, 0.16 * s, U({ rx: side * 0.85, spec: 0xffffff, specStrength: 0.65 }));
    add(g, G.sphere(0.055 * s, 8, 6), accent, 0, side * 0.88 * s, -0.2 * s, U({ spec: 0xffffff, specStrength: 0.6 }));
  }
  // string
  add(g, G.cyl(0.016 * s, 0.016 * s, 1.76 * s, 6), opts.string ?? 0xfff6e2, 0, 0, -0.2 * s, U({ emissive: 0x665544, emissiveIntensity: 0.3, noOutline: true, cast: false }));
  return g;
}

/* ============================================================
   HERO — 森林弓手（绿披风、羽毛帽、红棕短发、大眼）
   ============================================================ */
export function buildHero(g) {
  const parts = {};
  const T = (geo, color, x, y, z, o = {}) => add(g, geo, color, x, y, z, U(o));
  const green = 0x46aa6c, greenD = 0x2f8554, greenL = 0x8fe090, cream = 0xf5e8cc, leather = 0x7a4a2e, leatherD = 0x5a341f, gold = 0xf2c14e;

  /* ---- legs (pivot at hip) ---- */
  const mkLeg = (side) => {
    const leg = new THREE.Group(); leg.position.set(side * 0.19, 0.78, 0); g.add(leg);
    const L = (geo, color, x, y, z, o = {}) => add(leg, geo, color, x, y, z, U(o));
    L(G.capsule(0.13, 0.2, 4, 10), cream, 0, -0.16, 0, { outline: true });
    L(G.cyl(0.135, 0.152, 0.3, 12), leather, 0, -0.46, 0, { outline: true });
    L(G.torus(0.142, 0.046, 6, 14), 0xcb9558, 0, -0.33, 0, { rx: Math.PI / 2 });
    L(G.sphere(0.15, 12, 8), leatherD, 0, -0.655, 0.075, { sx: 1.0, sy: 0.62, sz: 1.38, outline: true });
    L(G.sphere(0.04, 8, 6), gold, 0, -0.44, 0.145, { sx: 1, sy: 1.2, sz: 0.5, spec: 0xffffff, specStrength: 0.6 });
    return leg;
  };
  parts.legL = mkLeg(-1); parts.legR = mkLeg(1);

  /* ---- skirt / tunic hem ---- */
  const skirtProf = [[0.2, 0], [0.5, 0], [0.6, 0.08], [0.635, 0.2], [0.56, 0.36], [0.43, 0.44]];
  T(G.lathe(skirtProf, 20), greenD, 0, 0.7, 0, { outline: true, rimStrength: 0.42 });
  T(G.torus(0.6, 0.045, 8, 24), cream, 0, 0.725, 0, { rx: Math.PI / 2 });
  T(G.torus(0.612, 0.018, 6, 24), gold, 0, 0.765, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.5 });
  // front tabard
  T(G.box(0.3, 0.44, 0.05), green, 0, 0.9, 0.44, { rx: -0.22, rz: 0 });
  T(G.box(0.34, 0.06, 0.06), gold, 0, 0.715, 0.52, { rx: -0.22, spec: 0xffffff, specStrength: 0.5 });
  T(G.sphere(0.055, 8, 6), gold, 0, 0.93, 0.5, { sx: 1, sy: 1.5, sz: 0.4, spec: 0xffffff, specStrength: 0.7 });

  /* ---- torso ---- */
  const torsoProf = [[0.2, 0], [0.4, 0], [0.445, 0.1], [0.43, 0.3], [0.4, 0.46], [0.33, 0.58], [0.22, 0.65]];
  T(G.lathe(torsoProf, 20), green, 0, 1.04, 0, { outline: true });
  // chest panel
  T(G.sphere(0.3, 14, 10), greenL, 0, 1.44, 0.235, { sx: 0.72, sy: 0.8, sz: 0.42, outline: true });
  T(G.sphere(0.06, 8, 6), gold, 0, 1.48, 0.365, { sx: 0.9, sy: 1.45, sz: 0.35, spec: 0xffffff, specStrength: 0.7 });
  // diagonal leather strap + buckle
  T(G.box(0.085, 0.98, 0.045), leather, 0.0, 1.37, 0.355, { rz: Math.PI / 4, rx: 0 });
  T(G.sphere(0.045, 8, 6), gold, 0.16, 1.47, 0.4, { sx: 1, sy: 1.2, sz: 0.4, spec: 0xffffff, specStrength: 0.7 });
  // belt + buckle
  T(G.torus(0.455, 0.058, 8, 24), leather, 0, 1.075, 0, { rx: Math.PI / 2, outline: true });
  T(G.box(0.17, 0.15, 0.06), gold, 0, 1.075, 0.45, { spec: 0xffffff, specStrength: 0.75 });
  T(G.sphere(0.045, 8, 6), 0xff6b5a, 0, 1.075, 0.485, { sz: 0.5, emissive: 0xff3b2e, emissiveIntensity: 0.5 });

  /* ---- shoulders ---- */
  for (const side of [-1, 1]) {
    T(G.sphere(0.2, 14, 10), 0x8a5636, side * 0.5, 1.52, 0.03, { sx: 1.06, sy: 0.64, sz: 1.02, outline: true });
    T(G.torus(0.165, 0.026, 6, 18), gold, side * 0.53, 1.49, 0.03, { rx: Math.PI / 2, rz: side * -0.25, spec: 0xffffff, specStrength: 0.6 });
  }

  /* ---- arms (pivot at shoulder) ---- */
  const mkArm = (side) => {
    const arm = new THREE.Group(); arm.position.set(side * 0.52, 1.46, 0.04); g.add(arm);
    const A = (geo, color, x, y, z, o = {}) => add(arm, geo, color, x, y, z, U(o));
    A(G.sphere(0.18, 14, 10), green, side * 0.02, -0.12, 0, { sx: 1.0, sy: 1.15, sz: 1.0, outline: true });
    A(G.cyl(0.115, 0.105, 0.28, 12), cream, 0, -0.38, 0, { outline: true });
    A(G.cyl(0.122, 0.118, 0.1, 12), leather, 0, -0.47, 0, { outline: true });
    A(G.torus(0.122, 0.022, 6, 14), gold, 0, -0.42, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
    A(G.sphere(0.115, 12, 9), SKIN, 0, -0.61, 0, { outline: true });
    return arm;
  };
  parts.armL = mkArm(-1); parts.armR = mkArm(1);

  /* ---- head ---- */
  const HY = 1.87;
  T(G.sphere(0.35, 22, 16), SKIN, 0, HY, 0.02, { sy: 0.97, sz: 0.95 });
  // ears
  for (const side of [-1, 1]) T(G.sphere(0.07, 8, 6), SKIN, side * 0.345, HY - 0.02, 0.0, { sx: 0.6, sy: 1, sz: 0.8 });
  // eyes
  animeEye(g, -0.15, HY + 0.0, 0.322, 0.102, { iris: 0x2fae86, glow: 0.62, lid: 0x3f2418, sx: 0.9, sy: 1.12 });
  animeEye(g, 0.15, HY + 0.0, 0.322, 0.102, { iris: 0x2fae86, glow: 0.62, lid: 0x3f2418, flip: true, sx: 0.9, sy: 1.12 });
  // brows
  T(G.box(0.145, 0.03, 0.04), 0x7a4322, -0.155, HY + 0.16, 0.34, { rz: -0.1, noOutline: true, cast: false, receive: false, rimStrength: 0 });
  T(G.box(0.145, 0.03, 0.04), 0x7a4322, 0.155, HY + 0.16, 0.34, { rz: 0.1, noOutline: true, cast: false, receive: false, rimStrength: 0 });
  // blush, nose, mouth
  blush(g, -0.235, HY - 0.075, 0.285, 0.062);
  blush(g, 0.235, HY - 0.075, 0.285, 0.062);
  T(G.sphere(0.028, 6, 5), 0xf2bd98, 0, HY - 0.055, 0.362, { noOutline: true, cast: false, receive: false });
  T(G.sphere(0.05, 10, 6), 0x9a3f48, 0, HY - 0.165, 0.332, { sx: 1.25, sy: 0.42, sz: 0.3, noOutline: true, cast: false, receive: false });

  // hair — back volume
  T(G.sphere(0.372, 20, 14), 0xb5653a, 0, HY + 0.065, -0.055, { sx: 1.05, sy: 0.98, sz: 0.94, outline: true });
  // bangs
  const bangCols = [0xc27444, 0xa95a30, 0xb96a3c, 0xa95a30, 0xc27444];
  for (let i = 0; i < 6; i++) {
    const t = (i - 2.5) / 2.5;
    T(G.cone(0.086, 0.3, 7), bangCols[i % 3], t * 0.235, HY + 0.185, 0.295 - Math.abs(t) * 0.06, { rx: Math.PI - 0.46, rz: -t * 0.44, outline: true });
  }
  // side locks
  for (const side of [-1, 1]) {
    T(G.cone(0.08, 0.36, 7), 0xa95a30, side * 0.335, HY + 0.02, 0.12, { rx: Math.PI - 0.12, rz: -side * 0.16, outline: true });
    T(G.cone(0.075, 0.3, 7), 0xb5653a, side * 0.27, HY - 0.02, -0.22, { rx: Math.PI + 0.25, rz: -side * 0.25, outline: true });
  }
  // ahoge curl
  T(G.torus(0.115, 0.032, 6, 14, Math.PI * 1.15), 0xb5653a, 0.03, HY + 0.44, 0.03, { rz: -0.5, rx: 0.25, outline: true, spec: 0xffffff, specStrength: 0.35 });

  // feather cap
  T(G.torus(0.36, 0.07, 10, 24), 0x2e8557, 0, HY + 0.2, 0.0, { rx: Math.PI / 2 - 0.2, outline: true });
  T(G.torus(0.365, 0.024, 6, 24), gold, 0, HY + 0.225, 0.0, { rx: Math.PI / 2 - 0.2, spec: 0xffffff, specStrength: 0.6 });
  T(G.cone(0.42, 0.58, 16), 0x35925e, 0, HY + 0.42, -0.07, { rx: -0.36, outline: true });
  T(G.sphere(0.24, 12, 8), 0x3fa56a, 0, HY + 0.26, 0.12, { sy: 0.5, sz: 0.95 });
  // gold feather badge on the cap brim
  T(G.sphere(0.075, 8, 6), gold, 0, HY + 0.225, 0.36, { sx: 0.85, sy: 1.4, sz: 0.4, rz: 0.0, spec: 0xffffff, specStrength: 0.75 });
  T(G.sphere(0.045, 8, 6), 0xfff1b8, 0, HY + 0.225, 0.385, { sx: 0.7, sy: 1.25, sz: 0.35, rz: 0.7 });
  // feather
  const feather = new THREE.Group(); feather.position.set(0.28, HY + 0.3, 0.06); feather.rotation.set(0.3, 0.0, -0.72); g.add(feather);
  add(feather, G.sphere(0.12, 12, 8), 0xfff2d4, 0, 0.36, 0, U({ sx: 0.34, sy: 2.65, sz: 0.13, outline: true, rimStrength: 0.6 }));
  add(feather, G.sphere(0.1, 10, 8), 0xffd08a, 0, 0.68, 0, U({ sx: 0.28, sy: 1.1, sz: 0.09 }));
  add(feather, G.sphere(0.085, 10, 8), 0xd9a45e, -0.04, 0.16, 0, U({ sx: 0.34, sy: 1.2, sz: 0.11, rz: 0.42 }));
  add(feather, G.cyl(0.018, 0.018, 0.86, 6), 0xe0b974, 0, 0.3, 0, U({ noOutline: true, cast: false }));
  T(G.sphere(0.07, 10, 8), gold, 0.3, HY + 0.31, 0.13, { sx: 1, sy: 1, sz: 0.6, spec: 0xffffff, specStrength: 0.8 });

  /* ---- cape ---- */
  const capeShape = new THREE.Shape();
  capeShape.moveTo(-0.4, 0);
  capeShape.lineTo(0.4, 0);
  capeShape.quadraticCurveTo(0.62, -0.5, 0.52, -1.02);
  capeShape.lineTo(0.28, -1.12); capeShape.lineTo(0, -1.05); capeShape.lineTo(-0.28, -1.12);
  capeShape.lineTo(-0.52, -1.02);
  capeShape.quadraticCurveTo(-0.62, -0.5, -0.4, 0);
  capeShape.closePath();
  const capeGeo = new THREE.ExtrudeGeometry(capeShape, { depth: 0.05, bevelEnabled: false, curveSegments: 6 });
  T(capeGeo, 0x2f8757, 0, 1.62, -0.33, { rx: 0.17, outline: true, rimStrength: 0.5 });
  // cape gold hem
  T(G.box(0.7, 0.05, 0.06), gold, 0, 0.545, -0.485, { rx: 0.17, spec: 0xffffff, specStrength: 0.5 });

  /* ---- scarf ---- */
  T(G.torus(0.265, 0.088, 10, 22), 0xffd46a, 0, 1.705, 0.03, { rx: Math.PI / 2 - 0.12, outline: true, rimStrength: 0.5 });
  const scarf = new THREE.Group(); scarf.position.set(0.22, 1.7, -0.2); g.add(scarf);
  add(scarf, G.box(0.15, 0.52, 0.05), 0xffd46a, 0.02, -0.22, 0, U({ rx: 0.35, rz: 0.18, outline: true }));
  add(scarf, G.box(0.12, 0.36, 0.045), 0xffdf8a, 0.14, -0.3, -0.07, U({ rx: 0.5, rz: -0.25, outline: true }));
  parts.scarf = scarf;

  /* ---- quiver + arrows ---- */
  const qv = new THREE.Group(); qv.position.set(0.24, 1.36, -0.4); qv.rotation.set(0.26, 0.25, -0.38); g.add(qv);
  add(qv, G.cyl(0.145, 0.115, 0.62, 14), 0x7c4a2e, 0, 0, 0, U({ outline: true, rimStrength: 0.45 }));
  add(qv, G.torus(0.145, 0.028, 6, 16), gold, 0, 0.3, 0, U({ rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 }));
  add(qv, G.cyl(0.13, 0.125, 0.08, 14), 0x5a341f, 0, -0.26, 0, U({}));
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + 0.4, rr = 0.06;
    add(qv, G.cyl(0.024, 0.024, 0.52, 6), 0xd9b380, Math.cos(a) * rr, 0.5, Math.sin(a) * rr, U({ noOutline: true }));
    add(qv, G.box(0.1, 0.16, 0.025), i === 1 ? 0xfff1d6 : 0xff6b5a, Math.cos(a) * rr, 0.72, Math.sin(a) * rr, U({ ry: a, outline: true }));
  }

  /* ---- bow & nock ---- */
  const bow = buildBow({ scale: 1 });
  bow.position.set(-0.55, 1.32, 0.55);
  g.add(bow); parts.bow = bow;

  const nock = new THREE.Group(); nock.position.set(-0.55, 1.32, 0.55); g.add(nock);
  add(nock, G.cyl(0.028, 0.028, 0.95, 8), 0xd9b380, 0, 0, 0.26, U({ rx: Math.PI / 2, outline: true }));
  add(nock, G.cone(0.075, 0.2, 8), 0xcfd8de, 0, 0, 0.83, U({ rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 }));
  add(nock, G.box(0.15, 0.025, 0.16), 0xff6b5a, 0, 0, -0.12, U({}));
  add(nock, G.box(0.13, 0.02, 0.07), 0xfff1d6, 0, 0, -0.03, U({}));
  add(nock, G.sphere(0.035, 8, 6), 0xff6b5a, 0, 0, -0.2, U({}));
  nock.visible = false;
  parts.nock = nock;

  addOutlines(g, { scale: 1.045, minRadius: 0.2 });
  return parts;
}

/* ============================================================
   ENEMIES
   ============================================================ */
export function buildEnemyMesh(type, opts = {}) {
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const parts = {};
  const theme = opts.theme;
  const slimes = (theme && theme.colors.slimes) || ['#7fd96a', '#63d6b8', '#b9e05a', '#79c8ef'];
  const variant = opts.variant ?? 0;
  let outlineScale = 1.055, minRadius = 0.22, blobR = 0.6, hasBlob = true;

  const make = (parent, geo, color, x, y, z, o = {}) => add(parent, geo, color, x, y, z, U(o));

  switch (type) {
    /* ---------------- 史莱姆 ---------------- */
    case 'slime': {
      const tint = slimes[variant % slimes.length];
      const body = make(inner, G.sphere(0.62, 26, 18), tint, 0, 0.52, 0, {
        map: texSlime(), sx: 1.03, sy: 0.85, sz: 1.0, rim: 0xfffbe8, rimStrength: 0.55, rimStart: 0.5,
        spec: 0xffffff, specStrength: 1.1, specPower: 36, outline: true
      });
      parts.body = body;
      // face
      animeEye(inner, -0.2, 0.63, 0.565, 0.135, { iris: 0x2c7a52, glow: 0.45, noPupil: false });
      animeEye(inner, 0.2, 0.63, 0.565, 0.135, { iris: 0x2c7a52, glow: 0.45, flip: true });
      blush(inner, -0.37, 0.5, 0.515, 0.085, { rz: -0.45 });
      blush(inner, 0.37, 0.5, 0.515, 0.085, { rz: 0.45 });
      make(inner, G.torus(0.075, 0.024, 6, 12, Math.PI), 0x23402f, 0, 0.455, 0.6, { rz: Math.PI, rx: -0.2, noOutline: true, cast: false, receive: false, rimStrength: 0 });
      // glossy highlights
      make(inner, G.sphere(0.13, 12, 8), 0xffffff, -0.22, 0.86, 0.4, { sx: 1.35, sy: 0.42, sz: 0.5, rz: 0.5, rx: -0.5, transparent: true, opacity: 0.66, noOutline: true, cast: false, receive: false, rimStrength: 0 });
      make(inner, G.sphere(0.06, 8, 6), 0xffffff, -0.34, 0.92, 0.32, { sx: 1.1, sy: 0.5, sz: 0.4, rz: 0.6, transparent: true, opacity: 0.55, noOutline: true, cast: false, receive: false, rimStrength: 0 });
      // sprout
      const sprout = new THREE.Group(); sprout.position.set(0.02, 1.0, -0.04); inner.add(sprout);
      add(sprout, G.cyl(0.035, 0.04, 0.2, 8), 0x4aa85c, 0, 0.08, 0, U({ outline: true }));
      add(sprout, G.sphere(0.13, 10, 8), 0x6fd06e, -0.11, 0.17, 0, U({ sx: 1.25, sy: 0.36, sz: 0.72, rz: 0.5, outline: true, rimStrength: 0.5 }));
      add(sprout, G.sphere(0.11, 10, 8), 0x8ae07e, 0.1, 0.2, 0.02, U({ sx: 1.2, sy: 0.34, sz: 0.7, rz: -0.55, outline: true, rimStrength: 0.5 }));
      blobR = 0.62;
      break;
    }

    /* ---------------- 蝙蝠 ---------------- */
    case 'bat': {
      hasBlob = false;
      const bodyCol = [0x8a6cc8, 0x7c74d2, 0x9a66c2][variant % 3];
      make(inner, G.sphere(0.38, 20, 14), bodyCol, 0, 0.98, 0, { sy: 0.96, outline: true, rimStrength: 0.5 });
      make(inner, G.sphere(0.25, 14, 10), 0xd8c6f4, 0, 0.9, 0.22, { sy: 1.05, sz: 0.6 });
      // ears
      for (const s of [-1, 1]) {
        make(inner, G.cone(0.145, 0.36, 8), bodyCol, s * 0.22, 1.44, -0.02, { rz: -s * 0.3, outline: true });
        make(inner, G.cone(0.085, 0.24, 7), 0xf2a0c0, s * 0.22, 1.42, 0.045, { rz: -s * 0.3, noOutline: true, cast: false });
      }
      // eyes
      animeEye(inner, -0.165, 1.07, 0.3, 0.12, { iris: 0xffc24a, glow: 0.7, pupil: 0x3a2412, lid: 0x3f2c5c });
      animeEye(inner, 0.165, 1.07, 0.3, 0.12, { iris: 0xffc24a, glow: 0.7, pupil: 0x3a2412, lid: 0x3f2c5c, flip: true });
      brow(inner, -0.17, 1.2, 0.31, 0.16, 0x3f2c5c, 0.28, 0.045);
      brow(inner, 0.17, 1.2, 0.31, 0.16, 0x3f2c5c, 0.28, 0.045);
      // fangs + tiny nose
      for (const s of [-1, 1]) make(inner, G.cone(0.035, 0.1, 6), 0xffffff, s * 0.06, 0.83, 0.37, { rx: Math.PI, outline: true });
      make(inner, G.sphere(0.03, 6, 5), 0xff9fc0, 0, 0.9, 0.41, { noOutline: true, cast: false });
      // wings
      const wingShape = new THREE.Shape();
      wingShape.moveTo(0, 0.04);
      wingShape.quadraticCurveTo(-0.42, 0.4, -0.86, 0.3);
      wingShape.quadraticCurveTo(-0.72, 0.14, -0.98, -0.04);
      wingShape.quadraticCurveTo(-0.72, -0.1, -0.8, -0.32);
      wingShape.quadraticCurveTo(-0.5, -0.26, -0.44, -0.46);
      wingShape.quadraticCurveTo(-0.24, -0.22, 0.02, -0.16);
      wingShape.closePath();
      const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.05, bevelEnabled: false, curveSegments: 5 });
      const mkWL = (side) => {
        const w = new THREE.Group(); w.position.set(side * 0.32, 1.04, -0.08); inner.add(w);
        const mesh = make(w, wingGeo, 0x5b4598, 0, 0, 0, { outline: true, rimStrength: 0.55 });
        if (side > 0) w.scale.x = -1;
        // bone fingers
        if (side < 0) {
          add(w, G.cone(0.035, 0.72, 6), 0x47367c, -0.33, 0.22, 0.08, U({ rz: 1.05, outline: true }));
          add(w, G.cone(0.03, 0.66, 6), 0x47367c, -0.32, 0.08, 0.08, U({ rz: 1.62, outline: true }));
        }
        // inner membrane highlight
        add(w, G.sphere(0.17, 10, 8), 0x8069c4, -0.3, 0.07, 0.05, U({ sx: 1.35, sy: 0.75, sz: 0.2, noOutline: true, cast: false }));
        if (side > 0) w.scale.x = -1;
        return w;
      };
      parts.wingL = mkWL(-1); parts.wingR = mkWL(1);
      blobR = 0.5;
      break;
    }

    /* ---------------- 蜘蛛 ---------------- */
    case 'spider': {
      const colA = 0x6b4f93, colB = 0x8364ae;
      make(inner, G.sphere(0.47, 20, 14), colA, 0, 0.66, -0.2, { sx: 1.0, sy: 0.9, sz: 1.05, outline: true, rimStrength: 0.48 });
      make(inner, G.sphere(0.32, 16, 12), colB, 0, 0.55, 0.32, { sy: 0.9, outline: true });
      // abdomen markings (diamond + stripes)
      make(inner, G.sphere(0.13, 8, 6), 0x5fe0cf, 0, 0.98, -0.1, { sx: 1, sy: 0.3, sz: 1.35, rz: Math.PI / 4, emissive: 0x2bb8a8, emissiveIntensity: 0.45 });
      make(inner, G.sphere(0.09, 8, 6), 0xffcb5a, 0, 0.99, -0.42, { sx: 1, sy: 0.3, sz: 1.2, rz: Math.PI / 4, emissive: 0xcc8a20, emissiveIntensity: 0.4 });
      make(inner, G.sphere(0.07, 8, 6), 0x5fe0cf, 0, 0.9, 0.1, { sx: 1, sy: 0.3, sz: 1.2, rz: Math.PI / 4 });
      // eyes: 2 big + 2 small
      animeEye(inner, -0.14, 0.62, 0.58, 0.11, { iris: 0xffc857, glow: 0.7, pupil: 0x33221a });
      animeEye(inner, 0.14, 0.62, 0.58, 0.11, { iris: 0xffc857, glow: 0.7, pupil: 0x33221a, flip: true });
      make(inner, G.sphere(0.05, 8, 6), 0x241a33, -0.27, 0.58, 0.52, { noOutline: true, cast: false });
      make(inner, G.sphere(0.05, 8, 6), 0x241a33, 0.27, 0.58, 0.52, { rz: 12, noOutline: true, cast: false });
      make(inner, G.sphere(0.03, 6, 5), 0xffffff, -0.25, 0.6, 0.555, { noOutline: true, cast: false });
      make(inner, G.sphere(0.03, 6, 5), 0xffffff, 0.29, 0.6, 0.555, { noOutline: true, cast: false });
      // little fangs
      for (const s of [-1, 1]) make(inner, G.cone(0.045, 0.16, 6), 0xe8dff5, s * 0.08, 0.36, 0.56, { rx: Math.PI - 0.2, outline: true });
      // legs (3 per side), animated by rotating each leg group on X
      parts.legs = [];
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const leg = new THREE.Group();
          leg.position.set(side * 0.24, 0.52, 0.34 - i * 0.26);
          inner.add(leg);
          add(leg, G.capsule(0.052, 0.3, 4, 8), colA, side * 0.24, 0.14, 0, U({ rz: side * -1.0, outline: true }));
          add(leg, G.capsule(0.042, 0.42, 4, 8), colB, side * 0.5, -0.12, 0, U({ rz: side * 0.44, outline: true }));
          add(leg, G.sphere(0.06, 8, 6), 0xffcb5a, side * 0.24, 0.28, 0, U({ noOutline: true, cast: false }));
          parts.legs.push(leg);
        }
      }
      blobR = 0.72;
      break;
    }

    /* ---------------- 骷髅弓手 ---------------- */
    case 'skeleton': {
      const bone = 0xefe7d2, boneD = 0xd6c9ae, cloth = 0x474b88, clothD = 0x33366a, trim = 0xf2c14e;
      // legs
      for (const s of [-1, 1]) {
        make(inner, G.cyl(0.075, 0.065, 0.5, 8), bone, s * 0.16, 0.34, 0, { outline: true });
        make(inner, G.sphere(0.09, 8, 6), bone, s * 0.16, 0.62, 0.02, {});
        make(inner, G.sphere(0.115, 8, 6), clothD, s * 0.16, 0.06, 0.04, { sx: 1, sy: 0.55, sz: 1.4, outline: true });
      }
      // ragged tunic + ribs
      make(inner, G.cyl(0.28, 0.42, 0.72, 12), cloth, 0, 0.98, -0.02, { sz: 0.72, outline: true });
      // tattered hem
      for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.36; make(inner, G.cone(0.09, 0.26, 5), clothD, Math.sin(a) * 0.34, 0.58, 0.22 - Math.abs(a) * 0.1, { rx: Math.PI, rz: a * 0.6 }); }
      for (let i = 0; i < 3; i++) make(inner, G.box(0.36 - i * 0.02, 0.065, 0.3), bone, 0, 0.92 + i * 0.15, 0.14, { outline: true });
      make(inner, G.box(0.075, 0.66, 0.1), boneD, 0, 1.06, -0.19, {});
      // shoulders + cape
      for (const s of [-1, 1]) make(inner, G.sphere(0.135, 10, 8), cloth, s * 0.34, 1.33, 0, { sy: 0.8, outline: true });
      make(inner, G.cone(0.5, 0.9, 8), clothD, 0, 1.0, -0.3, { rx: 0.24, sz: 0.55, outline: true });
      // arms
      for (const s of [-1, 1]) {
        make(inner, G.capsule(0.055, 0.26, 4, 8), bone, s * 0.4, 1.12, 0.05, { rz: s * 0.22, outline: true });
        make(inner, G.capsule(0.05, 0.24, 4, 8), boneD, s * 0.46, 0.88, 0.2, { rx: -0.7, outline: true });
        make(inner, G.sphere(0.08, 8, 6), cloth, s * 0.48, 0.78, 0.3, {});
      }
      // skull
      make(inner, G.sphere(0.33, 20, 14), bone, 0, 1.78, 0.02, { sx: 1.0, sy: 1.02, sz: 0.95, outline: true });
      make(inner, G.box(0.3, 0.14, 0.24), boneD, 0, 1.56, 0.1, { outline: true });
      for (let i = 0; i < 4; i++) make(inner, G.box(0.04, 0.08, 0.03), 0xb9ab90, (i - 1.5) * 0.07, 1.56, 0.225, {});
      // eye sockets + glowing pupils
      for (const s of [-1, 1]) {
        make(inner, G.sphere(0.105, 12, 8), 0x211a33, s * 0.135, 1.79, 0.25, { sx: 0.95, sy: 1.1, sz: 0.45, noOutline: true, receive: false, rimStrength: 0 });
        make(inner, G.sphere(0.05, 8, 6), basicHDR(0x7fe8ff, 2.6), s * 0.13, 1.79, 0.315, { noOutline: true, cast: false, receive: false });
        make(inner, G.sphere(0.018, 6, 5), basicHDR(0xffffff, 2.2), s * 0.13 - 0.015, 1.81, 0.34, { noOutline: true, cast: false, receive: false });
      }
      make(inner, G.cone(0.045, 0.08, 6), 0x2c2438, 0, 1.68, 0.32, { rx: Math.PI, noOutline: true, cast: false });
      // pointed straw hat / hood
      make(inner, G.cone(0.52, 0.72, 16), cloth, 0, 2.28, -0.05, { rx: -0.18, outline: true, rimStrength: 0.5 });
      make(inner, G.torus(0.47, 0.055, 8, 22), clothD, 0, 2.03, 0.02, { rx: Math.PI / 2 - 0.14, outline: true });
      make(inner, G.torus(0.455, 0.024, 6, 22), trim, 0, 2.065, 0.02, { rx: Math.PI / 2 - 0.14, spec: 0xffffff, specStrength: 0.6 });
      make(inner, G.sphere(0.075, 8, 6), trim, 0, 2.16, 0.47, { sz: 0.5, spec: 0xffffff, specStrength: 0.7 });
      // dark bow
      const bow = buildBow({ scale: 0.92, wood: 0x4d3d5e, dark: 0x2f2540, accent: 0x8fe0e8, string: 0xcfe6f2 });
      bow.position.set(-0.5, 1.12, 0.42); inner.add(bow); parts.bow = bow;
      blobR = 0.62;
      break;
    }

    /* ---------------- 食人花 ---------------- */
    case 'plant': {
      // pot
      const potProf = [[0.02, 0], [0.38, 0], [0.46, 0.08], [0.53, 0.34], [0.47, 0.58], [0.56, 0.66], [0.56, 0.76], [0.46, 0.76]];
      make(inner, G.lathe(potProf, 18), 0xffffff, 0, 0, 0, { map: texPot(theme || {}, 1), outline: true, rimStrength: 0.45 });
      make(inner, G.cyl(0.43, 0.43, 0.06, 16), 0x4a3326, 0, 0.74, 0, {});
      // collar leaves
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        make(inner, G.sphere(0.17, 10, 8), i % 2 ? 0x5fbf62 : 0x79d276, Math.cos(a) * 0.42, 0.95 + (i % 2) * 0.05, Math.sin(a) * 0.42, { sx: 1.75, sy: 0.3, sz: 0.8, ry: -a, rz: 0.12, outline: true, rimStrength: 0.45 });
      }
      // stem
      make(inner, G.cyl(0.095, 0.125, 0.62, 12), 0x57b85c, 0, 1.14, 0, { outline: true });
      // head attached at upper stem; swings via parts.head
      const head = new THREE.Group(); head.position.set(0, 1.42, 0.02); inner.add(head);
      const HM = (geo, color, x, y, z, o = {}) => add(head, geo, color, x, y, z, U(o));
      // back petal ring
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + 0.2;
        HM(G.sphere(0.25, 12, 8), i % 2 ? 0xff86ad : 0xf2608f, Math.cos(a) * 0.48, 0.1 + Math.sin(a) * 0.48, -0.16, { sx: 1.65, sy: 0.52, sz: 0.4, rz: a, outline: true, rimStrength: 0.5 });
      }
      // front petal ring
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.55;
        HM(G.sphere(0.19, 10, 8), 0xffb3c8, Math.cos(a) * 0.36, 0.1 + Math.sin(a) * 0.36, 0.1, { sx: 1.6, sy: 0.5, sz: 0.34, rz: a, outline: true, rimStrength: 0.52 });
      }
      // core
      HM(G.sphere(0.44, 20, 14), 0xea5a84, 0, 0.1, 0, { sx: 1.0, sy: 0.98, sz: 0.86, outline: true });
      HM(G.sphere(0.3, 14, 10), 0xff8ba8, 0, 0.18, 0.14, { sx: 1.0, sy: 0.86, sz: 0.7 });
      // face
      animeEye(head, -0.165, 0.2, 0.37, 0.115, { iris: 0x2f7a44, glow: 0.5, lid: 0x6a1f3c });
      animeEye(head, 0.165, 0.2, 0.37, 0.115, { iris: 0x2f7a44, glow: 0.5, lid: 0x6a1f3c, flip: true });
      brow(head, -0.17, 0.34, 0.375, 0.17, 0x7a2244, 0.34, 0.055);
      brow(head, 0.17, 0.34, 0.375, 0.17, 0x7a2244, 0.34, 0.055);
      // mouth
      HM(G.sphere(0.15, 14, 10), 0x5a1736, 0, -0.06, 0.345, { sx: 1.25, sy: 0.78, sz: 0.3, noOutline: true, receive: false, rimStrength: 0 });
      HM(G.sphere(0.085, 10, 8), 0xff7d9c, 0, -0.13, 0.37, { sx: 1.1, sy: 0.6, sz: 0.3, noOutline: true });
      for (const s of [-1, 1]) HM(G.cone(0.05, 0.16, 6), 0xfff8ee, s * 0.09, -0.025, 0.4, { rx: 0.1, outline: true });
      HM(G.cone(0.04, 0.12, 6), 0xfff8ee, 0, -0.14, 0.41, { rx: Math.PI, outline: true });
      blush(head, -0.31, 0.08, 0.27, 0.075);
      blush(head, 0.31, 0.08, 0.27, 0.075);
      // top bud leaves
      HM(G.sphere(0.16, 10, 8), 0x5fbf62, -0.1, 0.56, -0.02, { sx: 1.2, sy: 0.4, sz: 0.75, rz: 0.55, outline: true });
      HM(G.sphere(0.16, 10, 8), 0x7bd276, 0.12, 0.55, -0.02, { sx: 1.2, sy: 0.4, sz: 0.75, rz: -0.55, outline: true });
      parts.head = head;
      blobR = 0.7;
      break;
    }

    /* ---------------- 暗影法师 ---------------- */
    case 'mage': {
      hasBlob = false;
      const robe = 0x5e49a8, robeD = 0x3b2e78, robeL = 0x8d76d8, trim = 0xf2c14e;
      // floating robe (lathe)
      const robeProf = [[0.03, 0.0], [0.24, 0.1], [0.46, 0.34], [0.52, 0.62], [0.48, 0.9], [0.36, 1.14], [0.24, 1.24]];
      make(inner, G.lathe(robeProf, 18), robe, 0, 0.14, 0, { outline: true, rimStrength: 0.52 });
      // robe front panel
      make(inner, G.sphere(0.3, 14, 10), robeL, 0, 0.82, 0.28, { sx: 0.62, sy: 1.25, sz: 0.42 });
      // belt with diamond buckle
      make(inner, G.torus(0.48, 0.05, 8, 22), trim, 0, 0.94, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
      make(inner, G.sphere(0.085, 8, 6), 0x8ff0ff, 0, 0.94, 0.46, { sx: 1, sy: 1.3, sz: 0.45, emissive: 0x3aa8cc, emissiveIntensity: 0.8 });
      // hem glow trims
      make(inner, G.torus(0.3, 0.035, 6, 18), robeL, 0, 0.3, 0, { rx: Math.PI / 2 });
      // mantle
      make(inner, G.cone(0.56, 0.4, 16, true), robeD, 0, 1.32, 0, { outline: true });
      make(inner, G.torus(0.42, 0.03, 6, 20), trim, 0, 1.16, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.5 });
      // head + shadowed face with glowing eyes
      make(inner, G.sphere(0.29, 16, 12), 0xf5d7bd, 0, 1.58, 0.03, {});
      make(inner, G.sphere(0.25, 12, 10), 0x241a44, 0, 1.6, 0.16, { sz: 0.55, noOutline: true });
      for (const s of [-1, 1]) {
        make(inner, G.sphere(0.062, 10, 8), basicHDR(0xa8f0ff, 2.6), s * 0.1, 1.6, 0.29, { sx: 1.15, sy: 0.85, sz: 0.4, noOutline: true, cast: false, receive: false });
      }
      // wide witch hat
      make(inner, G.cyl(0.64, 0.72, 0.07, 22), robeD, 0, 1.86, 0, { rx: 0.1, outline: true });
      make(inner, G.cyl(0.33, 0.36, 0.14, 18), robe, 0, 1.93, -0.02, { outline: true });
      make(inner, G.torus(0.345, 0.032, 6, 20), trim, 0, 1.9, -0.02, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.65 });
      make(inner, G.cone(0.35, 0.82, 16), robe, 0.02, 2.4, -0.06, { rx: -0.22, outline: true, rimStrength: 0.5 });
      make(inner, G.cone(0.13, 0.44, 10), robe, 0.2, 2.77, -0.18, { rx: -0.6, rz: -0.95, outline: true });
      // star charm on hat
      make(inner, G.sphere(0.085, 8, 6), basicHDR(0xffd76a, 1.7), 0, 1.95, 0.37, { sz: 0.5, noOutline: true, cast: false });
      // staff + orb
      const staff = new THREE.Group(); staff.position.set(0.56, 0.92, 0.22); staff.rotation.z = -0.14; inner.add(staff);
      add(staff, G.cyl(0.042, 0.05, 1.62, 10), 0x4a3560, 0, 0.05, 0, U({ outline: true }));
      add(staff, G.torus(0.16, 0.045, 8, 18, Math.PI * 1.5), trim, 0, 0.96, 0, U({ rz: -Math.PI * 0.25 + Math.PI, spec: 0xffffff, specStrength: 0.6, outline: true }));
      // curved cat-like horns on staff top
      for (const s of [-1, 1]) add(staff, G.cone(0.05, 0.24, 8), robeD, s * 0.16, 1.06, 0, U({ rz: -s * 0.5, outline: true }));
      const orbMat = mat(0xc9b0ff, { unique: true, emissive: 0x9a6cff, emissiveIntensity: 2.4, transparent: true, opacity: 0.96, rimStrength: 0.8, rim: 0xffffff });
      const orb = add(staff, G.sphere(0.17, 16, 12), orbMat, 0, 1.02, 0.06, { outline: true });
      add(orb, G.sphere(0.075, 8, 6), basicHDR(0xffffff, 2.4), -0.04, 0.04, 0.11, { noOutline: true, cast: false });
      add(orb, G.torus(0.25, 0.02, 6, 20), basicHDR(0xb79aff, 1.4), 0, 1.02, 0.06, { rx: Math.PI / 2 - 0.4, rz: 0.3, cast: false, noOutline: true });
      glowSprite(staff, 0xa77aff, 1.7, 0.6, 0, 1.02, 0.06, 1.3);
      parts.staff = staff; parts.orb = orb;
      blobR = 0.66;
      break;
    }

    /* ---------------- 重甲武士（蛮兵） ---------------- */
    case 'brute': {
      const steel = 0x6d80b2, steelD = 0x4c5a88, steelL = 0x9fb2dc, gold = 0xf2c14e, cloth = 0x8f2f3f;
      // legs
      for (const s of [-1, 1]) {
        make(inner, G.cyl(0.24, 0.27, 0.56, 12), steelD, s * 0.32, 0.36, 0, { outline: true });
        make(inner, G.sphere(0.27, 12, 8), steel, s * 0.32, 0.68, 0.06, { sx: 1.0, sy: 0.62, sz: 1.0, outline: true });
        make(inner, G.sphere(0.3, 12, 8), steelD, s * 0.32, 0.09, 0.08, { sx: 1.0, sy: 0.42, sz: 1.3, outline: true });
        make(inner, G.sphere(0.08, 8, 6), gold, s * 0.32, 0.6, 0.3, { sz: 0.5, spec: 0xffffff, specStrength: 0.7 });
      }
      // waist armor skirt plates
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * 0.52;
        make(inner, G.box(0.36, 0.52, 0.09), i % 2 ? steel : steelD, Math.sin(a) * 0.56, 0.82, Math.cos(a) * 0.44 - 0.08, { ry: a, rx: -0.12, outline: true });
        make(inner, G.box(0.38, 0.07, 0.11), gold, Math.sin(a) * 0.57, 0.6, Math.cos(a) * 0.47 - 0.08, { ry: a, spec: 0xffffff, specStrength: 0.5 });
      }
      // sash
      make(inner, G.torus(0.56, 0.085, 8, 22), cloth, 0, 1.02, 0, { rx: Math.PI / 2, sz: 0.8, outline: true });
      make(inner, G.sphere(0.12, 8, 6), gold, 0, 1.02, 0.52, { sz: 0.5, spec: 0xffffff, specStrength: 0.8 });
      // torso
      make(inner, G.box(0.98, 0.86, 0.7), steel, 0, 1.44, 0, { outline: true });
      make(inner, G.sphere(0.5, 16, 12), steelL, 0, 1.52, 0.24, { sx: 0.95, sy: 0.74, sz: 0.42, outline: true });
      make(inner, G.torus(0.19, 0.045, 8, 18), gold, 0, 1.56, 0.45, { spec: 0xffffff, specStrength: 0.7, outline: true });
      make(inner, G.sphere(0.1, 8, 6), 0xff6b5a, 0, 1.56, 0.47, { sz: 0.5, emissive: 0xff3b2e, emissiveIntensity: 0.6 });
      // huge pauldrons
      for (const s of [-1, 1]) {
        make(inner, G.sphere(0.34, 16, 10), steelD, s * 0.66, 1.86, 0, { sx: 1.2, sy: 0.7, sz: 1.15, outline: true });
        make(inner, G.sphere(0.27, 14, 10), steel, s * 0.7, 1.98, 0, { sx: 1.15, sy: 0.62, sz: 1.05, outline: true });
        make(inner, G.torus(0.25, 0.04, 6, 18), gold, s * 0.7, 1.9, 0, { rx: Math.PI / 2, rz: s * -0.22, spec: 0xffffff, specStrength: 0.6 });
        make(inner, G.cone(0.11, 0.34, 8), gold, s * 0.88, 2.2, 0, { rz: -s * 0.55, spec: 0xffffff, specStrength: 0.65, outline: true });
      }
      // head: helmet + mask + glowing visor
      make(inner, G.sphere(0.33, 18, 12), steel, 0, 2.27, 0.02, { sy: 1.0, outline: true });
      make(inner, G.sphere(0.28, 14, 10), 0x2a2f48, 0, 2.22, 0.2, { sy: 1.0, sz: 0.6 });
      make(inner, G.box(0.4, 0.075, 0.07), basicHDR(0xff5544, 2.6), 0, 2.25, 0.4, { outline: true, cast: false });
      for (const s of [-1, 1]) {
        make(inner, G.sphere(0.045, 8, 6), basicHDR(0xfff0c8, 3), s * 0.11, 2.25, 0.44, { noOutline: true, cast: false });
        // gold horns
        make(inner, G.cone(0.085, 0.52, 10), gold, s * 0.3, 2.62, 0.02, { rz: -s * 0.62, rx: -0.1, spec: 0xffffff, specStrength: 0.7, outline: true });
        make(inner, G.sphere(0.075, 8, 6), gold, s * 0.25, 2.44, 0.06, { spec: 0xffffff, specStrength: 0.7 });
      }
      // helmet crest
      make(inner, G.box(0.1, 0.5, 0.42), gold, 0, 2.66, -0.02, { spec: 0xffffff, specStrength: 0.65, outline: true });
      // bulging jaw
      make(inner, G.sphere(0.2, 12, 8), 0xcfc5b4, 0, 2.02, 0.22, { sy: 0.6, sz: 0.8 });
      // tower shield (left)
      const shield = new THREE.Group(); shield.position.set(-0.78, 1.32, 0.22); shield.rotation.y = 0.28; inner.add(shield);
      add(shield, G.box(0.2, 1.22, 0.94), steelD, 0, 0, 0, U({ outline: true }));
      add(shield, G.box(0.1, 1.04, 0.76), steel, -0.09, 0, 0, U({ outline: true }));
      add(shield, G.box(0.12, 0.16, 0.82), gold, -0.11, 0.34, 0, U({ spec: 0xffffff, specStrength: 0.6 }));
      add(shield, G.box(0.12, 0.16, 0.82), gold, -0.11, -0.34, 0, U({ spec: 0xffffff, specStrength: 0.6 }));
      add(shield, G.torus(0.2, 0.05, 8, 20), gold, -0.14, 0, 0, U({ ry: Math.PI / 2, spec: 0xffffff, specStrength: 0.7, outline: true }));
      add(shield, G.sphere(0.09, 10, 8), 0xff6b5a, -0.16, 0, 0, U({ sx: 0.5, emissive: 0xff3b2e, emissiveIntensity: 0.6 }));
      // sword arm (pivot at right shoulder)
      const arm = new THREE.Group(); arm.position.set(0.68, 1.72, 0.06); inner.add(arm);
      add(arm, G.sphere(0.22, 12, 10), steelD, 0.06, -0.2, 0, U({ sy: 1.15, outline: true }));
      add(arm, G.cyl(0.16, 0.18, 0.42, 12), steel, 0.08, -0.5, 0.06, U({ rx: -0.2, outline: true }));
      add(arm, G.sphere(0.17, 12, 10), 0x3d4a70, 0.08, -0.74, 0.14, U({ outline: true }));
      // giant cleaver blade
      add(arm, G.box(0.09, 0.42, 0.12), 0x3a2a33, 0.08, -0.98, 0.2, U({ rx: -0.15 }));
      add(arm, G.box(0.34, 0.1, 0.26), gold, 0.08, -1.2, 0.24, U({ rx: -0.15, spec: 0xffffff, specStrength: 0.6, outline: true }));
      add(arm, G.box(0.09, 1.62, 0.42), 0xdbe6f2, 0.08, -1.98, 0.42, U({ rx: -0.15, outline: true, spec: 0xffffff, specStrength: 0.55, specPower: 30, rimStrength: 0.6 }));
      add(arm, G.box(0.11, 1.66, 0.1), 0xffffff, 0.08, -2.0, 0.67, U({ rx: -0.15, noOutline: true, emissive: 0xbfe0ff, emissiveIntensity: 0.55 }));
      make(inner, G.sphere(0.07, 8, 6), 0xffffff, 0.08 - 0.2, 1.0 + 0.1, 0.36, {});
      parts.arm = arm;
      // slam telegraph ring (visible during windup)
      const ring = new THREE.Mesh(G.ring(0.86, 1.0, 40), new THREE.MeshBasicMaterial({ color: hdr(0xff5040, 2.2), transparent: true, opacity: 0.7, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0.07, 0); ring.visible = false; ring.userData.outline = false;
      inner.add(ring);
      parts.slamRing = ring;
      blobR = 1.08; outlineScale = 1.045;
      break;
    }

    /* ---------------- Boss 史莱姆大王 ---------------- */
    case 'boss': {
      const tint = [0x66c95c, 0x5fc7b0, 0x86cf58][variant % 3];
      const R = 1.68;
      const body = make(inner, G.sphere(R, 32, 22), tint, 0, R * 0.82, 0, {
        map: texSlime(), sx: 1.04, sy: 0.84, sz: 1.0, rim: 0xfffbe8, rimStrength: 0.6, rimStart: 0.46,
        spec: 0xffffff, specStrength: 1.25, specPower: 34, outline: true
      });
      parts.body = body;
      // royal cape behind
      const cape = new THREE.Group(); cape.position.set(0, R * 1.28, -R * 0.55); cape.rotation.x = -0.22; inner.add(cape);
      add(cape, G.box(3.5, 2.35, 0.14), 0xc4384c, 0, -0.7, -0.2, U({ outline: true, rimStrength: 0.5 }));
      add(cape, G.box(3.64, 0.34, 0.2), 0xfff4e2, 0, 0.36, -0.16, U({ outline: true }));
      for (let i = 0; i < 7; i++) add(cape, G.sphere(0.085, 8, 6), 0x2a2033, -1.35 + i * 0.45, 0.42, 0.0, U({ sz: 0.5, noOutline: true, cast: false }));
      add(cape, G.box(3.6, 0.16, 0.18), 0xf2c14e, 0, -1.86, -0.18, U({ spec: 0xffffff, specStrength: 0.5 }));
      // inner cape lining sides visible from front
      for (const s of [-1, 1]) add(inner, G.sphere(0.62, 14, 10), 0xc4384c, s * 1.62, 1.15, -0.35, U({ sx: 0.55, sy: 1.5, sz: 0.85, rz: s * 0.16, outline: true, rimStrength: 0.5 }));
      // ermine collar (behind crown)
      add(inner, G.torus(0.96, 0.2, 10, 28), 0xfff4e2, 0, R * 1.52, -0.12, U({ rx: Math.PI / 2 - 0.14, sz: 0.82, outline: true }));
      for (let i = -2; i <= 2; i++) add(inner, G.sphere(0.075, 6, 5), 0x2a2033, i * 0.42, R * 1.52 + 0.14 * (1 - Math.abs(i) * 0.12), -0.3, U({ sz: 0.5, noOutline: true, cast: false }));
      // face — 贴在果冻表面
      animeEye(inner, -0.56, R * 0.98, 1.56, 0.38, { iris: 0x257048, glow: 0.5, lid: 0x3a2a24, sx: 0.96, sy: 1.16 });
      animeEye(inner, 0.56, R * 0.98, 1.56, 0.38, { iris: 0x257048, glow: 0.5, lid: 0x3a2a24, flip: true, sx: 0.96, sy: 1.16 });
      brow(inner, -0.6, R * 1.26, 1.63, 0.62, 0x3a2a24, 0.34, 0.17);
      brow(inner, 0.6, R * 1.26, 1.63, 0.62, 0x3a2a24, 0.34, 0.17);
      blush(inner, -1.1, R * 0.82, 1.22, 0.26, { rz: -0.55 });
      blush(inner, 1.1, R * 0.82, 1.22, 0.26, { rz: 0.55 });
      // mouth: wide grin + fangs
      add(inner, G.torus(0.36, 0.075, 8, 22, Math.PI), 0x23402f, 0, R * 0.68, 1.64, U({ rz: Math.PI, rx: 0.12, noOutline: true, cast: false, receive: false, rimStrength: 0 }));
      for (const s of [-1, 1]) add(inner, G.cone(0.085, 0.24, 8), 0xfff8ee, s * 0.26, R * 0.7, 1.67, U({ rx: 0.1, outline: true }));
      // regal moustache
      for (const s of [-1, 1]) add(inner, G.sphere(0.19, 12, 8), 0x3a2a24, s * 0.3, R * 0.89, 1.61, U({ sx: 1.45, sy: 0.4, sz: 0.3, rz: s * 0.52, outline: true }));
      // jelly gloss highlights
      add(inner, G.sphere(0.36, 14, 10), 0xffffff, -0.66, R * 0.74, 1.58, U({ sx: 1.1, sy: 0.42, sz: 0.28, rz: 0.62, rx: -0.2, transparent: true, opacity: 0.62, noOutline: true, cast: false, receive: false, rimStrength: 0 }));
      add(inner, G.sphere(0.2, 12, 8), 0xffffff, -0.86, R * 0.87, 1.55, U({ sx: 1.0, sy: 0.5, sz: 0.24, rz: 0.68, rx: -0.2, transparent: true, opacity: 0.5, noOutline: true, cast: false, receive: false, rimStrength: 0 }));
      // velvet cushion + crown (wobbles via parts.crown)
      add(inner, G.sphere(0.7, 16, 10), 0xb83246, 0, R * 1.64, -0.04, U({ sy: 0.32, outline: true }));
      const crown = new THREE.Group(); crown.position.set(0, R * 1.76, -0.02); crown.rotation.x = -0.1; crown.scale.setScalar(1.12); inner.add(crown);
      const gold = 0xffcf4a;
      add(crown, G.cyl(0.56, 0.64, 0.36, 20), gold, 0, 0, 0, U({ outline: true, spec: 0xffffff, specStrength: 0.75, specPower: 26, rimStrength: 0.65 }));
      add(crown, G.torus(0.62, 0.055, 8, 24), gold, 0, -0.16, 0, U({ rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.7 }));
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI * 0.1;
        add(crown, G.cone(0.17, 0.46, 8), gold, Math.cos(a) * 0.52, 0.36, Math.sin(a) * 0.52, U({ outline: true, spec: 0xffffff, specStrength: 0.7 }));
        add(crown, G.sphere(0.075, 8, 6), 0xfff0b0, Math.cos(a) * 0.52, 0.6, Math.sin(a) * 0.52, U({ rimStrength: 0.7 }));
      }
      // crown gems
      add(crown, G.sphere(0.145, 12, 10), 0xff4a66, 0, 0.04, 0.6, U({ sz: 0.55, emissive: 0xd92040, emissiveIntensity: 1.3, spec: 0xffffff, specStrength: 0.9, outline: true }));
      add(crown, G.sphere(0.075, 8, 6), 0x6fd0ff, 0.34, 0.04, 0.51, U({ rz: 0.55, sz: 0.55, emissive: 0x2a90e0, emissiveIntensity: 1.2, spec: 0xffffff, specStrength: 0.9 }));
      add(crown, G.sphere(0.075, 8, 6), 0x6fd0ff, -0.34, 0.04, 0.51, U({ rz: -0.55, sz: 0.55, emissive: 0x2a90e0, emissiveIntensity: 1.2, spec: 0xffffff, specStrength: 0.9 }));
      parts.crown = crown;
      // little floating king orbs
      for (const s of [-1, 1]) {
        const orb = add(inner, G.sphere(0.12, 10, 8), 0xfff0a8, s * 1.85, 2.4, 0.3, U({ emissive: 0xffc04a, emissiveIntensity: 1.6, transparent: true, opacity: 0.9, outline: true }));
        parts['orb' + (s < 0 ? 'L' : 'R')] = orb;
      }
      blobR = 1.95; outlineScale = 1.035;
      break;
    }
  }

  addOutlines(inner, { scale: outlineScale, minRadius });
  if (hasBlob) blobShadow(root, blobR, 0.035, type === 'boss' ? 0.5 : 0.42);
  return { root, inner, parts };
}
