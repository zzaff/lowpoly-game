/* ============================================================
   props.js — 和风场景道具模型：樱树/松树/岩石/石灯笼/木箱/陶罐/
   石台/鸟居/神社宝塔/池塘/红桥/旗帜/火盆
   ============================================================ */
import * as THREE from 'three';
import { G, add, mat, hdr, basicHDR, addOutlines, glowSprite } from './art.js';
import {
  texBark, texFoliage, texStone, texPlaster, texWood, texPot, texBanner, texWater, texGrassTuft, texFlame
} from './textures.js';
import { makeRand, shade, TAU } from './utils.js';

/* ---------------- boulder geometry (平滑手绘感 + 顶点色苔藓) ---------------- */
const boulderCache = new Map();
function boulderGeo(theme, seed) {
  const key = `${theme.id}:${seed}`;
  if (boulderCache.has(key)) return boulderCache.get(key);
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const pos = geo.attributes.position;
  const s = seed * 1.37;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 2.7 + s) * Math.cos(z * 3.1 + s * 1.3) * 0.5
      + Math.sin(y * 3.3 + s * 0.7) * 0.32 + Math.sin((x + z) * 4.1 + s) * 0.22;
    const f = 1 + 0.2 * n;
    pos.setXYZ(i, x * f, y * (f * 0.92), z * f);
  }
  geo.computeVertexNormals();
  // vertex colors: painted stone with moss on upward faces
  const cA = new THREE.Color(shade(theme.colors.stoneB, -0.04)), cB = new THREE.Color(shade(theme.colors.stoneB, -0.24));
  const cM = new THREE.Color(theme.colors.moss), cHi = new THREE.Color(shade(theme.colors.stoneA, 0.16));
  const cols = new Float32Array(pos.count * 3);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 3.3 + s) * Math.cos(z * 2.9 + s) * 0.5 + 0.5;
    tmp.copy(cA).lerp(cB, n * 0.8);
    const up = THREE.MathUtils.smoothstep(y, 0.32 + 0.22 * Math.sin(x * 3 + s), 0.92);
    tmp.lerp(cM, up * 0.88);
    if (up < 0.25) tmp.lerp(cHi, 0.18 * n);
    cols[i * 3] = tmp.r; cols[i * 3 + 1] = tmp.g; cols[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.userData.shared = true;
  boulderCache.set(key, geo);
  return geo;
}

export function rock(parent, theme, x, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const rand = makeRand(o.seed ?? (Math.round(x * 13 + z * 7) + 99));
  const m = mat(0xffffff, { vertexColors: true, rimStrength: 0.42, soft: false });
  const n = o.single ? 1 : 2 + (rand() < 0.45 ? 1 : 0);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const seed = 1 + Math.floor(rand() * 5);
    const r = i === 0 ? 1 : 0.45 + rand() * 0.35;
    const mesh = new THREE.Mesh(boulderGeo(theme, seed), m);
    const px = i === 0 ? 0 : (rand() - 0.5) * 1.25 * s, pz = i === 0 ? 0 : (rand() - 0.5) * 1.1 * s;
    mesh.position.set(px, r * s * 0.7, pz);
    mesh.scale.set(s * r * (1.08 + rand() * 0.2), s * r * (0.82 + rand() * 0.18), s * r * (0.95 + rand() * 0.15));
    mesh.rotation.y = rand() * TAU;
    mesh.castShadow = o.cast !== false && !o.noShadow;
    mesh.receiveShadow = true;
    g.add(mesh);
    parts.push(mesh);
  }
  if (o.outline !== false && !o.noShadow) addOutlines(g, { scale: 1.035, minRadius: 0.4 });
  return g;
}

/* ---------------- foliage blobs (蓬松团块几何) ---------------- */
const LUMP = new Map();
function lumpGeo(seed) {
  const key = Math.abs(seed) % 6;
  if (LUMP.has(key)) return LUMP.get(key);
  const g = new THREE.SphereGeometry(1, 16, 12);
  const pos = g.attributes.position;
  const sd = key * 2.13 + 1.7;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = Math.sin(x * 3.1 + sd) * Math.cos(y * 2.7 + sd * 0.7) * 0.5
      + Math.sin(z * 3.9 + sd * 1.9) * 0.34 + Math.sin((x + y + z) * 4.4 + sd) * 0.18;
    const f = 1 + 0.13 * n;
    pos.setXYZ(i, x * f, y * f, z * f);
  }
  g.computeVertexNormals();
  g.userData.shared = true;
  LUMP.set(key, g);
  return g;
}
function blob(parent, theme, x, y, z, rx, ry, rz, seed, kind = 'leaf', o = {}) {
  const m = mat(o.tint ?? 0xffffff, {
    map: texFoliage(theme, kind, seed % 4), soft: false, rimStrength: o.rimStrength ?? 0.24,
    spec: theme.colors.leafHi, specStrength: o.specStrength ?? 0.0, unique: false
  });
  const mesh = new THREE.Mesh(lumpGeo(seed), m);
  mesh.position.set(x, y, z);
  mesh.scale.set(rx, ry, rz);
  mesh.rotation.y = seed * 1.7;
  mesh.castShadow = o.cast !== false;
  mesh.receiveShadow = o.receive !== false;
  mesh.userData.outline = o.outline === true ? true : false;
  if (o.outlineScale) mesh.userData.outlineScale = o.outlineScale;
  parent.add(mesh);
  return mesh;
}

/* ---------------- trees ---------------- */
export function tree(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const s = o.scale ?? 1; g.scale.setScalar(s); g.rotation.y = o.ry ?? 0;
  const seed = o.seed ?? Math.round(x * 7 + z * 3) + 5;
  const rand = makeRand(seed + 11);
  const style = o.style ?? (theme.foliage === 'snow' ? (o.pine ? 'pine' : 'plum') : theme.foliage);
  const bark = mat(0xffffff, { map: texBark(theme), rimStrength: 0.4 });
  const shadow = o.cast !== false && !o.noShadow;
  const grp = new THREE.Group(); g.add(grp);

  if (style === 'pine') {
    // trunk
    add(grp, G.cyl(0.17, 0.3, 1.7, 9), bark, 0, 0.85, 0, { outline: true });
    const tiers = [[1.42, 1.3, 1.65], [1.18, 1.1, 2.38], [0.92, 0.95, 3.06], [0.64, 0.8, 3.66], [0.38, 0.6, 4.14]];
    tiers.forEach(([r, h, y], i) => {
      const kindSeed = (seed + i) % 4;
      const m = mat(0xffffff, { map: texFoliage(theme, 'leaf', kindSeed), soft: false, rimStrength: 0.26 });
      const cone = new THREE.Mesh(G.cone(r, h, 14), m);
      cone.position.set((rand() - 0.5) * 0.12, y, (rand() - 0.5) * 0.12);
      cone.rotation.y = rand() * TAU;
      cone.castShadow = shadow; cone.receiveShadow = true;
      cone.userData.outline = true; cone.userData.outlineScale = 1.035;
      grp.add(cone);
      if (theme.flags.snow) {
        const cap = add(grp, G.cone(r * 0.8, h * 0.52, 14), 0xf6fafe, cone.position.x, y + h * 0.24, cone.position.z, {
          ry: rand() * TAU, soft: true, rimStrength: 0.45, unique: false
        });
        cap.userData.outline = false;
      }
    });
    if (o.outline !== false && !o.noShadow) addOutlines(grp, { scale: 1.035, minRadius: 0.35 });
    return g;
  }

  // 阔叶花树：樱 / 枫 / 焰 / 梅
  const kind = style === 'plum' ? 'plum' : 'leaf';
  const pal = style === 'plum' ? (theme.colors.plum || theme.colors.leaf) : theme.colors.leaf;
  // trunk (2 bending segments) + roots + branches
  add(grp, G.cyl(0.22, 0.36, 1.65, 10), bark, 0, 0.8, 0, { rz: 0.05, outline: true });
  add(grp, G.cyl(0.15, 0.23, 1.25, 9), bark, 0.1, 2.1, 0.03, { rz: -0.16, rx: 0.08, outline: true });
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + rand();
    add(grp, G.cone(0.16, 0.52, 7), bark, Math.cos(a) * 0.32, 0.13, Math.sin(a) * 0.32, { rz: Math.sin(a) * 1.15, rx: -Math.cos(a) * 1.15, outline: false });
  }
  add(grp, G.cyl(0.07, 0.13, 1.25, 7), bark, -0.55, 2.62, 0.1, { rz: 1.02, outline: true });
  add(grp, G.cyl(0.07, 0.12, 1.15, 7), bark, 0.62, 2.72, -0.15, { rz: -0.96, rx: 0.3, outline: true });
  add(grp, G.cyl(0.06, 0.1, 1.0, 7), bark, 0.1, 2.9, -0.5, { rx: -0.9, rz: -0.15, outline: true });
  // canopy cluster
  const pos = [
    [0.0, 3.62, 0.0, 1.28, 1.02, 1.22],
    [-0.98, 3.34, 0.22, 0.98, 0.84, 0.92],
    [0.98, 3.42, 0.12, 1.0, 0.86, 0.95],
    [0.16, 3.38, -0.92, 0.95, 0.8, 0.9],
    [0.12, 3.42, 0.92, 0.94, 0.8, 0.88],
    [-0.52, 2.86, -0.5, 0.7, 0.6, 0.68],
    [0.6, 2.9, -0.42, 0.66, 0.58, 0.64],
    [-0.24, 4.32, -0.12, 0.82, 0.62, 0.78]
  ];
  pos.forEach(([bx, by, bz, rx, ry, rz], i) => {
    const m = blob(grp, theme, bx, by, bz, rx, ry, rz, seed + i * 3, kind, { cast: shadow, outline: false });
    if (o.outline !== false && !o.noShadow && i < 4) { m.userData.outline = true; }
  });
  // light blossom puffs on top for extra anime sparkle
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.6;
    blob(grp, theme, Math.cos(a) * 0.7, 4.22 + (i % 2) * 0.18, Math.sin(a) * 0.62, 0.44, 0.34, 0.42, seed + 17 + i, kind, { cast: false, rimStrength: 0.5 });
  }
  // inner shaded puffs for depth (bluish/plum tint like cel-painted foliage)
  const darkTint = style === 'plum' ? 0xa98aa8 : (style === 'maple' ? 0xa8645a : (style === 'ember' ? 0x8a4a52 : 0x9a7d9e));
  [[-0.48, 3.02, -0.3, 0.86, 0.66, 0.82], [0.52, 3.06, 0.42, 0.8, 0.62, 0.78], [0.0, 2.96, 0.18, 0.96, 0.6, 0.88]].forEach(([bx, by, bz, rx, ry, rz], i) => {
    blob(grp, theme, bx, by, bz, rx, ry, rz, seed + 23 + i, kind, { cast: false, tint: darkTint, rimStrength: 0.1 });
  });
  if (style === 'plum' && theme.flags.snow) {
    // snow dusting caps
    for (let i = 0; i < 3; i++) {
      const [bx, by, bz, rx, ry, rz] = pos[i];
      add(grp, G.sphere(1, 14, 10), 0xf8fbff, bx, by + ry * 0.52, bz, { sx: rx * 0.78, sy: ry * 0.42, sz: rz * 0.78, soft: true, rimStrength: 0.5, unique: false });
    }
  }
  if (o.outline !== false && !o.noShadow) addOutlines(grp, { scale: 1.035, minRadius: 0.3 });
  return g;
}

export function bush(parent, theme, x, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  const seed = o.seed ?? Math.round(x * 5 + z * 3) + 3;
  const shadow = o.cast !== false && !o.noShadow;
  const blobs = [[0, 0.44, 0, 0.62, 0.5, 0.58], [-0.45, 0.34, 0.12, 0.46, 0.38, 0.44], [0.44, 0.36, -0.08, 0.5, 0.4, 0.46], [0.06, 0.36, 0.42, 0.42, 0.34, 0.4]];
  blobs.forEach(([bx, by, bz, rx, ry, rz], i) => {
    const m = blob(g, theme, bx, by, bz, rx, ry, rz, seed + i * 2, 'bush', { cast: shadow });
    if (o.outline && i === 0) m.userData.outline = true;
  });
  // little blossoms
  const fc = theme.foliage === 'snow' ? 0xffffff : theme.colors.leaf[0];
  const rand = makeRand(seed * 3);
  for (let i = 0; i < 5; i++) {
    const a = rand() * TAU, r = rand() * 0.5;
    add(g, G.sphere(0.065, 7, 5), fc, Math.cos(a) * r, 0.72 + rand() * 0.1, Math.sin(a) * r, { noOutline: true, cast: false, emissive: fc, emissiveIntensity: 0.15 });
  }
  if (o.outline && shadow) addOutlines(g, { scale: 1.04, minRadius: 0.36 });
  return g;
}

/* ---------------- 石灯笼 (tōrō) ---------------- */
export function stoneLantern(parent, theme, x, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); if (o.ry) g.rotation.y = o.ry; parent.add(g);
  const stoneM = mat(0xffffff, { map: texStone(theme), rimStrength: 0.42 });
  const stoneC = mat(theme.colors.stoneB, { rimStrength: 0.42 });
  const roofM = mat(theme.colors.roofA, { rimStrength: 0.45, spec: theme.colors.roofRidge, specStrength: 0.25 });
  const gold = mat(theme.colors.gold, { spec: 0xffffff, specStrength: 0.6 });
  add(g, G.boxUV(0.62, 0.18, 0.62, 0.8), stoneM, 0, 0.09, 0, { outline: true });
  add(g, G.boxUV(0.46, 0.14, 0.46, 0.8), stoneC, 0, 0.25, 0, { outline: true });
  add(g, G.cyl(0.125, 0.155, 0.62, 10), stoneM, 0, 0.63, 0, { outline: true });
  add(g, G.torus(0.15, 0.035, 6, 12), stoneC, 0, 0.44, 0, { rx: Math.PI / 2 });
  add(g, G.boxUV(0.52, 0.1, 0.52, 0.8), stoneC, 0, 0.99, 0, { outline: true });
  // fire box
  add(g, G.box(0.38, 0.34, 0.38), stoneC, 0, 1.21, 0, { outline: true });
  for (const [dx, dz, ry] of [[0, 0.195, 0], [0, -0.195, Math.PI], [0.195, 0, Math.PI / 2], [-0.195, 0, -Math.PI / 2]]) {
    add(g, G.box(0.19, 0.2, 0.02), basicHDR(theme.colors.lantern, 2.2), dx, 1.22, dz, { ry, cast: false, receive: false, outline: false });
  }
  // curved roof (two-tier pyramid) + finial
  add(g, G.cone(0.62, 0.3, 4), roofM, 0, 1.5, 0, { ry: Math.PI / 4, outline: true });
  add(g, G.cone(0.4, 0.2, 4), roofM, 0, 1.66, 0, { ry: Math.PI / 4, outline: true });
  add(g, G.sphere(0.075, 10, 8), gold, 0, 1.8, 0, { outline: true });
  add(g, G.cone(0.05, 0.14, 8), gold, 0, 1.9, 0, {});
  if (theme.flags.snow) {
    add(g, G.cone(0.5, 0.14, 4), 0xf6fafe, 0, 1.66, 0, { ry: Math.PI / 4, soft: true, rimStrength: 0.5, outline: false });
  }
  glowSprite(g, theme.colors.lantern, 1.5, 0.55, 0, 1.22, 0.05, 1.25);
  addOutlines(g, { scale: 1.04, minRadius: 0.16 });
  return g;
}

/* ---------------- 木箱堆 ---------------- */
export function crate(parent, theme, x, z, hw, hd, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); if (o.ry) g.rotation.y = o.ry; parent.add(g);
  const wood = mat(0xffffff, { map: texWood(theme, 'crate'), rimStrength: 0.4 });
  const dark = mat(theme.colors.crateDark, { rimStrength: 0.36 });
  const metal = mat(theme.colors.crateMetal, { spec: 0xffffff, specStrength: 0.65, specPower: 22, rimStrength: 0.45 });
  const W = hw * 1.86, D = hd * 1.86, H = 1.26;
  // main crate
  add(g, G.boxUV(W - 0.1, H - 0.1, D - 0.1, 0.62), wood, 0, H / 2 + 0.04, 0, { outline: true });
  // frame slats
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    add(g, G.box(0.13, H, 0.13), dark, sx * (W / 2 - 0.045), H / 2 + 0.04, sz * (D / 2 - 0.045), { outline: true });
    add(g, G.box(0.17, 0.16, 0.17), metal, sx * (W / 2 - 0.04), 0.11, sz * (D / 2 - 0.04), {});
    add(g, G.box(0.17, 0.16, 0.17), metal, sx * (W / 2 - 0.04), H - 0.03, sz * (D / 2 - 0.04), {});
  }
  for (const sz of [-1, 1]) {
    add(g, G.box(W, 0.13, 0.09), dark, 0, H - 0.03, sz * (D / 2 - 0.03), { outline: true });
    add(g, G.box(W, 0.13, 0.09), dark, 0, 0.1, sz * (D / 2 - 0.03), { outline: true });
    // diagonal brace
    add(g, G.box(Math.hypot(W - 0.3, H - 0.36) * 0.92, 0.1, 0.06), dark, 0, H / 2 + 0.03, sz * (D / 2 - 0.015), { rz: Math.atan2(H - 0.3, W - 0.2) * sz });
  }
  for (const sx of [-1, 1]) {
    add(g, G.box(0.09, 0.13, D), dark, sx * (W / 2 - 0.03), H - 0.03, 0, { outline: true });
    add(g, G.box(0.09, 0.13, D), dark, sx * (W / 2 - 0.03), 0.1, 0, { outline: true });
  }
  // top planks + gold emblem on front
  add(g, G.boxUV(W - 0.24, 0.08, D - 0.24, 0.62), wood, 0, H + 0.03, 0, {});
  add(g, G.torus(0.14, 0.035, 6, 16), metal, 0, H / 2 + 0.04, D / 2 + 0.03, { spec: 0xffffff, specStrength: 0.7 });
  add(g, G.sphere(0.07, 8, 6), metal, 0, H / 2 + 0.04, D / 2 + 0.05, { sz: 0.5, spec: 0xffffff, specStrength: 0.7 });
  // small crate on top
  add(g, G.boxUV(W * 0.52, 0.52, D * 0.52, 0.7), wood, 0.08, H + 0.31, -0.06, { ry: 0.32, outline: true });
  add(g, G.box(W * 0.56, 0.08, D * 0.56), dark, 0.08, H + 0.56, -0.06, { ry: 0.32, outline: true });
  // rope coil on top
  add(g, G.torus(0.16, 0.055, 6, 18), 0xc9a26a, -W * 0.26, H + 0.13, 0.06, { rx: Math.PI / 2, outline: true });
  add(g, G.torus(0.11, 0.05, 6, 16), 0xb8905a, -W * 0.26, H + 0.21, 0.06, { rx: Math.PI / 2 });
  addOutlines(g, { scale: 1.04, minRadius: 0.3 });
  return g;
}

/* ---------------- 陶罐 ---------------- */
const potProfiles = [
  [[0.02, 0], [0.27, 0], [0.41, 0.1], [0.47, 0.36], [0.41, 0.62], [0.3, 0.76], [0.36, 0.86], [0.36, 0.93], [0.29, 0.93], [0.25, 0.84]],
  [[0.02, 0], [0.3, 0], [0.49, 0.16], [0.52, 0.42], [0.45, 0.64], [0.31, 0.76], [0.35, 0.84], [0.35, 0.9], [0.27, 0.9]]
];
export function pot(parent, theme, x, z, variant = 0, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); if (o.ry) g.rotation.y = o.ry; parent.add(g);
  const v = variant % 2;
  const m = mat(0xffffff, { map: texPot(theme, v), rimStrength: 0.5, spec: 0xfff2e0, specStrength: 0.65, specPower: 26 });
  add(g, G.lathe(potProfiles[v], 22), m, 0, 0, 0, { outline: true });
  // dark inner mouth
  add(g, G.circle(0.27, 16), mat(0x3a2620, { rimStrength: 0 }), 0, 0.855 + v * 0.005, 0, { rx: -Math.PI / 2, outline: false, cast: false });
  // small plant sprig
  const leafCol = theme.colors.bush[0];
  add(g, G.cone(0.05, 0.34, 6), 0x5fae62, 0.02, 1.0, 0.0, { rz: -0.15, outline: true });
  add(g, G.sphere(0.1, 8, 6), leafCol, -0.06, 1.12, 0.02, { sx: 1.35, sy: 0.36, sz: 0.65, rz: 0.5, outline: true });
  add(g, G.sphere(0.09, 8, 6), shade(leafCol, 0.15), 0.1, 1.15, 0.02, { sx: 1.3, sy: 0.34, sz: 0.62, rz: -0.55, outline: true });
  if (theme.flags.autumn || theme.flags.lava) {
    add(g, G.sphere(0.07, 8, 6), theme.colors.leaf[0], 0, 1.24, 0.02, { outline: true });
  }
  addOutlines(g, { scale: 1.045, minRadius: 0.2 });
  return g;
}

/* ---------------- 石台（障碍 block） ---------------- */
export function stoneBlock(parent, theme, x, z, hw, hd, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const C = theme.colors;
  const stone = mat(0xffffff, { map: texStone(theme), rimStrength: 0.42 });
  const stoneB = mat(C.stoneB, { rimStrength: 0.42 });
  const stoneL = mat(shade(C.stoneA, 0.12), { rimStrength: 0.42 });
  const plaster = mat(0xffffff, { map: texPlaster(theme), rimStrength: 0.4 });
  const timber = mat(C.timber, { rimStrength: 0.4 });
  const timberD = mat(C.timberDark, { rimStrength: 0.4 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.7, rimStrength: 0.55 });
  const mossM = mat(C.moss, { soft: true, rimStrength: 0.3 });
  const W = hw * 2, D = hd * 2;
  const big = Math.min(hw, hd) >= 1.2;
  // 1) stepped stone plinth
  add(g, G.boxUV(W + 0.34, 0.36, D + 0.34, 0.42), stone, 0, 0.18, 0, { outline: true });
  add(g, G.boxUV(W + 0.18, 0.12, D + 0.18, 0.42), stoneB, 0, 0.42, 0, { outline: true });
  // 2) body walls (plaster + timber frame)
  const bh = 0.72;
  add(g, G.boxUV(W - 0.1, bh, D - 0.1, 0.56), plaster, 0, 0.48 + bh / 2, 0, { outline: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.17, bh + 0.06, 0.17), timber, sx * (W / 2 - 0.07), 0.48 + bh / 2, sz * (D / 2 - 0.07), { outline: true });
  add(g, G.box(W - 0.04, 0.13, D - 0.04), timberD, 0, 0.48 + bh, 0, { outline: true });
  // gold crest on front & back walls
  for (const sz of [-1, 1]) {
    add(g, G.torus(0.16, 0.035, 6, 16), gold, 0, 0.48 + bh * 0.5, sz * (D / 2 - 0.04), { spec: 0xffffff, specStrength: 0.75 });
    add(g, G.sphere(0.075, 8, 6), gold, 0, 0.48 + bh * 0.5, sz * (D / 2 - 0.02), { sz: 0.5, spec: 0xffffff, specStrength: 0.75 });
  }
  // 3) top deck slab (mossy stone)
  const topY = 0.48 + bh + 0.2;
  add(g, G.boxUV(W + 0.1, 0.2, D + 0.1, 0.42), stoneL, 0, topY, 0, { outline: true });
  add(g, G.boxUV(W - 0.06, 0.05, D - 0.06, 0.36), stone, 0, topY + 0.115, 0, { cast: false });
  const deckY = topY + 0.145;
  // 4) moss patches & decoration on deck
  const rand = makeRand(31 + Math.round(x * 7 + z * 5) + (big ? 3 : 0));
  for (let i = 0; i < 5; i++) {
    const ax = (rand() - 0.5) * (W - 0.7), az = (rand() - 0.5) * (D - 0.7), r = 0.2 + rand() * 0.22;
    add(g, G.sphere(1, 10, 6), mossM, ax, deckY - 0.01, az, { sx: r * 1.25, sy: 0.07, sz: r, ry: rand() * TAU, outline: false, cast: false });
  }
  if (big) {
    // 中央香炉 + 圣火
    add(g, G.lathe([[0.1, 0], [0.3, 0.04], [0.42, 0.12], [0.5, 0.3], [0.54, 0.44], [0.56, 0.5], [0.5, 0.5]], 16), mat(0x4c4350, { rimStrength: 0.5, spec: 0xffd9a0, specStrength: 0.6 }), 0, deckY + 0.02, 0, { outline: true });
    add(g, G.torus(0.54, 0.05, 8, 20), gold, 0, deckY + 0.52, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.75 });
    add(g, G.sphere(0.34, 12, 8), basicHDR(C.lantern, 2.0), 0, deckY + 0.52, 0, { sy: 0.42, cast: false, receive: false, outline: false });
    add(g, G.cone(0.2, 0.44, 8), basicHDR(0xffb347, 2.3), 0, deckY + 0.86, 0, { cast: false, receive: false, outline: false });
    add(g, G.cone(0.11, 0.28, 8), basicHDR(0xfff1c4, 3.0), 0, deckY + 0.8, 0, { cast: false, receive: false, outline: false });
    glowSprite(g, 0xffa050, 2.8, 0.5, 0, deckY + 0.85, 0, 1.25);
    // 四角木桩灯
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const px = sx * (W / 2 - 0.34), pz = sz * (D / 2 - 0.34);
      add(g, G.box(0.13, 0.5, 0.13), timberD, px, deckY + 0.25, pz, { outline: true });
      add(g, G.sphere(0.1, 10, 8), basicHDR(C.lantern, 1.9), px, deckY + 0.58, pz, { cast: false, receive: false });
      add(g, G.cone(0.13, 0.12, 8), gold, px, deckY + 0.7, pz, { spec: 0xffffff, specStrength: 0.7 });
    }
    // 小供品陶壶 + 金币
    for (const [ox, oz] of [[W * 0.3, D * 0.27], [-W * 0.31, -D * 0.24]]) {
      add(g, G.lathe([[0.02, 0], [0.13, 0.03], [0.18, 0.15], [0.13, 0.26], [0.1, 0.3], [0.12, 0.34]], 12), mat(C.pot, { rimStrength: 0.45, spec: 0xffffff, specStrength: 0.5 }), ox, deckY, oz, { outline: true });
      add(g, G.torus(0.12, 0.025, 6, 14), gold, ox, deckY + 0.32, oz, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
    }
    for (let i = 0; i < 5; i++) {
      add(g, G.cyl(0.085, 0.085, 0.035, 10), mat(C.gold, { spec: 0xffffff, specStrength: 0.8, emissive: 0x553300, emissiveIntensity: 0.35 }), -W * 0.2 + i * 0.13, deckY + 0.02 + (i % 2) * 0.035, D * 0.23 + (i % 3) * 0.05, { rz: 0.1 * i });
    }
  } else {
    // 小石台：金色纹章 + 陶壶新芽
    add(g, G.torus(0.36, 0.06, 8, 22), gold, 0, deckY + 0.03, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.75 });
    add(g, G.lathe([[0.05, 0], [0.22, 0.05], [0.3, 0.2], [0.26, 0.34], [0.18, 0.4], [0.22, 0.46]], 14), mat(C.pot, { rimStrength: 0.48, spec: 0xffffff, specStrength: 0.55 }), 0, deckY, 0, { outline: true });
    add(g, G.torus(0.21, 0.03, 6, 16), gold, 0, deckY + 0.44, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.65 });
    add(g, G.cone(0.045, 0.3, 6), 0x5fae62, 0.02, deckY + 0.6, 0, { rz: -0.15, outline: true });
    add(g, G.sphere(0.1, 8, 6), C.bush[0], -0.06, deckY + 0.74, 0.02, { sx: 1.35, sy: 0.36, sz: 0.65, rz: 0.5, outline: true });
    add(g, G.sphere(0.09, 8, 6), shade(C.bush[0], 0.15), 0.1, deckY + 0.77, 0.02, { sx: 1.3, sy: 0.34, sz: 0.62, rz: -0.55, outline: true });
  }
  addOutlines(g, { scale: 1.035, minRadius: 0.3 });
  return g;
}

/* ---------------- 火盆 ---------------- */
export function brazier(parent, theme, x, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); parent.add(g);
  const bronze = mat(0x4a3f4a, { spec: 0xffd9a0, specStrength: 0.55, specPower: 24, rimStrength: 0.5 });
  const gold = mat(theme.colors.gold, { spec: 0xffffff, specStrength: 0.65, rimStrength: 0.5 });
  // pedestal
  add(g, G.cyl(0.36, 0.44, 0.18, 14), mat(theme.colors.stoneB, { rimStrength: 0.4 }), 0, 0.09, 0, { outline: true });
  add(g, G.cyl(0.13, 0.19, 1.05, 12), bronze, 0, 0.7, 0, { outline: true });
  add(g, G.torus(0.16, 0.045, 8, 16), gold, 0, 0.36, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
  add(g, G.torus(0.17, 0.04, 8, 16), gold, 0, 1.06, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
  // bowl
  add(g, G.lathe([[0.12, 0], [0.34, 0.08], [0.52, 0.26], [0.56, 0.36], [0.5, 0.36], [0.42, 0.24], [0.2, 0.12], [0.05, 0.1]], 18), bronze, 0, 1.2, 0, { outline: true });
  add(g, G.torus(0.56, 0.05, 8, 22), gold, 0, 1.56, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.65 });
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + 0.4;
    add(g, G.sphere(0.1, 8, 6), gold, Math.cos(a) * 0.52, 1.42, Math.sin(a) * 0.52, { spec: 0xffffff, specStrength: 0.7, outline: true });
  }
  // coals
  add(g, G.sphere(0.42, 14, 8), 0x2a1c22, 0, 1.52, 0, { sy: 0.34, outline: false });
  const emberM = basicHDR(0xff7a30, 2.6);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, r = 0.14 + (i % 3) * 0.09;
    const e = add(g, G.sphere(0.085, 7, 5), emberM, Math.cos(a) * r, 1.64 + (i % 2) * 0.03, Math.sin(a) * r, { cast: false, receive: false });
    e.userData.outline = false;
  }
  // flame meshes (layered, emissive HDR; flicker animated by world)
  const flames = [];
  const core = basicHDR(0xfff1c4, 3.4);
  const mid = basicHDR(0xffb347, 2.6);
  const outer = new THREE.MeshBasicMaterial({ color: hdr(0xff7a2e, 2.2), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const f1 = add(g, G.cone(0.3, 0.9, 8), outer, 0, 2.12, 0, { cast: false, receive: false }); f1.userData.outline = false;
  const f2 = add(g, G.cone(0.24, 0.72, 8), mid, 0.03, 2.06, 0.02, { cast: false, receive: false }); f2.userData.outline = false;
  const f3 = add(g, G.cone(0.15, 0.52, 8), core, -0.02, 2.0, 0.02, { cast: false, receive: false }); f3.userData.outline = false;
  // secondary side tongues
  const f4 = add(g, G.cone(0.16, 0.52, 7), mid, 0.24, 1.96, 0.08, { rz: -0.42, cast: false, receive: false }); f4.userData.outline = false;
  const f5 = add(g, G.cone(0.14, 0.48, 7), mid, -0.23, 1.94, -0.06, { rz: 0.4, rx: 0.15, cast: false, receive: false }); f5.userData.outline = false;
  flames.push(f1, f2, f3, f4, f5);
  f1.userData.noMerge = f2.userData.noMerge = f3.userData.noMerge = f4.userData.noMerge = f5.userData.noMerge = true;
  // painterly flame billboards (additive, flicker in world.update)
  const fsMat = new THREE.SpriteMaterial({ map: texFlame(), color: hdr(0xffffff, 1.32), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.94, depthWrite: false, fog: false });
  const fs1 = new THREE.Sprite(fsMat); fs1.position.set(0, 2.06, 0.12); fs1.scale.set(1.55, 2.2, 1); g.add(fs1);
  const fs2 = new THREE.Sprite(fsMat.clone()); fs2.position.set(0, 1.96, 0.16); fs2.scale.set(0.86, 1.26, 1); fs2.material.color.copy(hdr(0xfff2cc, 1.55)); g.add(fs2);
  const flameSprites = [fs1, fs2];
  const glow = glowSprite(g, 0xff9a45, 3.3, 0.75, 0, 2.25, 0, 1.45);
  const glowCore = glowSprite(g, 0xffe2a0, 1.4, 0.85, 0, 2.08, 0.05, 1.6);
  addOutlines(g, { scale: 1.04, minRadius: 0.2 });
  return { group: g, flames, flameSprites, glow, glowCore, worldPos: new THREE.Vector3(x, 2.1 * s, z) };
}

/* ---------------- 鸟居 ---------------- */
export function toriiGate(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(o.scale ?? 1); if (o.ry) g.rotation.y = o.ry; parent.add(g);
  const C = theme.colors;
  const red = mat(C.accent, { rimStrength: 0.52, spec: 0xffd0b0, specStrength: 0.25 });
  const redD = mat(C.accentDark, { rimStrength: 0.45 });
  const dark = mat(C.timberDark, { rimStrength: 0.42 });
  const stone = mat(0xffffff, { map: texStone(theme), rimStrength: 0.42 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.65, rimStrength: 0.5 });
  for (const s of [-1, 1]) {
    add(g, G.cyl(0.34, 0.4, 0.32, 12), stone, s * 1.32, 0.16, 0, { outline: true });
    add(g, G.cyl(0.2, 0.25, 3.6, 14), red, s * 1.32, 2.1, 0, { outline: true });
    add(g, G.cyl(0.27, 0.27, 0.24, 14), dark, s * 1.32, 3.52, 0, { outline: true });
    add(g, G.torus(0.27, 0.03, 6, 16), gold, s * 1.32, 0.62, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.6 });
  }
  // nuki lower beam + wedges
  add(g, G.box(3.62, 0.24, 0.22), red, 0, 2.92, 0, { outline: true });
  add(g, G.box(0.14, 0.3, 0.3), dark, -1.32, 2.92, 0, {});
  add(g, G.box(0.14, 0.3, 0.3), dark, 1.32, 2.92, 0, {});
  // shimaki + kasagi (curved lintel)
  add(g, G.box(4.3, 0.22, 0.34), red, 0, 3.62, 0, { outline: true });
  add(g, G.box(3.6, 0.32, 0.46), dark, 0, 3.9, 0, { outline: true });
  add(g, G.box(1.05, 0.32, 0.46), dark, -2.28, 4.0, 0, { rz: 0.24, outline: true });
  add(g, G.box(1.05, 0.32, 0.46), dark, 2.28, 4.0, 0, { rz: -0.24, outline: true });
  add(g, G.box(4.75, 0.075, 0.5), mat(C.roofRidge, { rimStrength: 0.45 }), 0, 4.08, 0, {});
  // plaque
  add(g, G.box(0.56, 0.66, 0.12), dark, 0, 3.28, 0.14, { outline: true });
  add(g, G.box(0.44, 0.54, 0.06), gold, 0, 3.28, 0.2, { spec: 0xffffff, specStrength: 0.7 });
  add(g, G.torus(0.14, 0.028, 6, 16), redD, 0, 3.28, 0.24, {});
  addOutlines(g, { scale: 1.04, minRadius: 0.25 });
  return g;
}

/* ---------------- 神社宝塔（远景地标） ---------------- */
export function pagoda(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(o.scale ?? 1); if (o.ry) g.rotation.y = o.ry; parent.add(g);
  const C = theme.colors;
  const plaster = mat(0xffffff, { map: texPlaster(theme), rimStrength: 0.4 });
  const timber = mat(C.timber, { rimStrength: 0.42 });
  const timberD = mat(C.timberDark, { rimStrength: 0.42 });
  const roof = mat(C.roofA, { rimStrength: 0.5, spec: C.roofRidge, specStrength: 0.28, specPower: 20 });
  const roofT = mat(C.roofRidge, { rimStrength: 0.45 });
  const stone = mat(0xffffff, { map: texStone(theme), rimStrength: 0.4 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.7, rimStrength: 0.55 });
  const red = mat(C.accent, { rimStrength: 0.5 });
  // stone platform + steps
  add(g, G.boxUV(6.4, 0.56, 5.2, 0.3), stone, 0, 0.28, 0, { outline: true });
  add(g, G.boxUV(5.5, 0.36, 4.3, 0.3), stone, 0, 0.74, 0, { outline: true });
  for (let i = 0; i < 3; i++) add(g, G.box(2.3, 0.2, 0.5), stone, 0, 0.1 + i * 0.2, 2.9 - i * 0.38, { outline: true });
  // railing posts
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) add(g, G.cyl(0.07, 0.085, 0.55, 8), red, sx * 2.5, 1.15, -1.8 + k * 1.2, { outline: true });
  for (const sx of [-1, 1]) add(g, G.box(0.1, 0.09, 3.9), red, sx * 2.5, 1.35, 0, { outline: true });

  let y = 0.92;
  const tiers = [[3.3, 2.5, 1.42, 5.4, 4.5, 0.92], [2.7, 2.0, 1.22, 4.6, 3.8, 0.82], [2.1, 1.55, 1.08, 3.8, 3.1, 0.76]];
  tiers.forEach(([w, d, bh, rw, rd, rh], ti) => {
    // body
    add(g, G.boxUV(w, bh, d, 0.5), plaster, 0, y + bh / 2, 0, { outline: true });
    // timber frame
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.18, bh, 0.18), timber, sx * (w / 2 - 0.02), y + bh / 2, sz * (d / 2 - 0.02), { outline: true });
    add(g, G.box(w + 0.14, 0.16, d + 0.14), timber, 0, y + bh - 0.08, 0, { outline: true });
    add(g, G.box(w + 0.1, 0.12, d + 0.1), timberD, 0, y + 0.06, 0, {});
    // glowing doorway / windows on front
    add(g, G.box(0.72 - ti * 0.08, bh * 0.66, 0.06), basicHDR(C.lantern, 2.0), 0, y + bh * 0.42, d / 2 + 0.02, { cast: false, receive: false, outline: false });
    add(g, G.box(0.9 - ti * 0.08, 0.12, 0.1), timberD, 0, y + bh * 0.82, d / 2 + 0.03, {});
    // side windows
    for (const sx of [-1, 1]) add(g, G.box(0.05, bh * 0.42, 0.5 - ti * 0.06), basicHDR(C.lantern, 1.5), sx * (w / 2 + 0.02), y + bh * 0.5, 0, { cast: false, receive: false, outline: false });
    // flared roof (pyramid)
    const ry0 = y + bh - 0.02;
    add(g, G.cone(1, 1, 4), roof, 0, ry0 + rh * 0.62, 0, { ry: Math.PI / 4, sx: rw * 0.7071, sy: rh, sz: rd * 0.7071, outline: true });
    add(g, G.cone(1, 1, 4), roofT, 0, ry0 + rh * 0.9, 0, { ry: Math.PI / 4, sx: rw * 0.6, sy: rh * 0.46, sz: rd * 0.6, outline: false });
    // upturned eave tips + hanging bells
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      add(g, G.cone(0.09, 0.5, 7), roofT, sx * (rw / 2 - 0.14), ry0 + rh * 0.24, sz * (rd / 2 - 0.14), { rz: -sx * 0.85, rx: sz * 0.85, outline: true });
      add(g, G.sphere(0.09, 8, 6), gold, sx * (rw / 2 - 0.06), ry0 + rh * 0.06, sz * (rd / 2 - 0.06), { spec: 0xffffff, specStrength: 0.7 });
    }
    // front eave beam accent
    add(g, G.box(rw * 0.62, 0.12, 0.14), red, 0, ry0 + rh * 0.12, rd * 0.34, { outline: true });
    if (theme.flags.snow) add(g, G.cone(1, 1, 4), 0xf6fafe, 0, ry0 + rh * 0.72, 0, { ry: Math.PI / 4, sx: rw * 0.56, sy: rh * 0.42, sz: rd * 0.56, soft: true, rimStrength: 0.5, outline: false });
    y = ry0 + rh * 0.72;
  });
  // spire (sōrin)
  add(g, G.cyl(0.1, 0.14, 2.1, 10), gold, 0, y + 0.95, 0, { outline: true, spec: 0xffffff, specStrength: 0.75 });
  for (let i = 0; i < 4; i++) add(g, G.torus(0.2 - i * 0.025, 0.045, 6, 16), gold, 0, y + 0.35 + i * 0.34, 0, { rx: Math.PI / 2, spec: 0xffffff, specStrength: 0.75 });
  add(g, G.sphere(0.17, 12, 9), gold, 0, y + 2.08, 0, { spec: 0xffffff, specStrength: 0.8, outline: true });
  add(g, G.cone(0.08, 0.36, 8), gold, 0, y + 2.4, 0, {});
  addOutlines(g, { scale: 1.03, minRadius: 0.45 });
  glowSprite(g, C.lantern, 5.2, 0.5, 0, 2.2, 1.4, 1.2);
  return g;
}

/* ---------------- 旗帜（顶点波动） ---------------- */
const waveMatCache = new Map();
export function bannerMaterial(theme, variant, waveList) {
  const key = `${theme.id}:${variant}:${waveList ? waveList.id : 0}`;
  if (waveMatCache.has(key)) {
    const m = waveMatCache.get(key);
    if (waveList && m.userData.waveTime && !waveList.includes(m.userData.waveTime)) waveList.push(m.userData.waveTime);
    return m;
  }
  const m = mat(0xffffff, { map: texBanner(theme, variant), side: THREE.DoubleSide, soft: true, rimStrength: 0.34, unique: false });
  const uTime = { value: 0 };
  const uPhase = { value: variant * 1.7 + 0.4 };
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (shader) => { if (prev) prev(shader);
    shader.uniforms.uTime = uTime; shader.uniforms.uPhase = uPhase;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uPhase;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float wv = (0.55 - uv.y) * 1.35 + 0.35;
        transformed.z += (sin(uTime * 2.4 + uv.y * 4.6 + uPhase) * 0.085 + sin(uTime * 1.4 + uv.y * 2.1 + uPhase * 1.7) * 0.045) * wv;
        transformed.x += sin(uTime * 1.8 + uv.y * 3.1 + uPhase) * 0.025 * wv;`);
  };
  m.customProgramCacheKey = () => 'bannerWave_v1' + key;
  m.userData.cached = true;
  m.userData.waveTime = uTime;
  if (waveList) waveList.push(uTime);
  waveMatCache.set(key, m);
  return m;
}
const bannerGeo = (() => { const g = new THREE.PlaneGeometry(0.78, 1.62, 4, 10); g.translate(0, -0.81, 0); g.userData.shared = true; return g; })();
export function banner(parent, theme, x, z, ry, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(o.scale ?? 1); parent.add(g);
  const C = theme.colors;
  const pole = mat(C.timberDark, { rimStrength: 0.4 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.65 });
  add(g, G.cyl(0.045, 0.06, 3.15, 8), pole, 0, 1.575, 0, { outline: true });
  add(g, G.cyl(0.14, 0.17, 0.14, 8), mat(C.stoneB, { rimStrength: 0.4 }), 0, 0.07, 0, {});
  add(g, G.sphere(0.09, 8, 6), gold, 0, 3.2, 0, { outline: true });
  add(g, G.cone(0.06, 0.2, 6), gold, 0, 3.36, 0, {});
  // horizontal arm
  add(g, G.box(0.92, 0.06, 0.06), pole, 0.36, 3.02, 0, { outline: true });
  add(g, G.sphere(0.055, 6, 5), gold, 0.82, 3.02, 0, {});
  // cloth
  const cloth = new THREE.Mesh(bannerGeo, bannerMaterial(theme, o.variant ?? 0, o.waveList));
  cloth.position.set(0.4, 2.98, 0.02);
  cloth.castShadow = true; cloth.receiveShadow = true;
  cloth.userData.outline = false;
  cloth.userData.noMerge = true;
  g.add(cloth);
  // small top rod
  add(g, G.cyl(0.025, 0.025, 0.84, 6), pole, 0.4, 2.99, 0.03, { rx: 0, rz: Math.PI / 2 });
  return g;
}

/* ---------------- 池塘 / 熔岩池 ---------------- */
export function pond(parent, theme, x, z, rx, rz, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); parent.add(g);
  const isLava = theme.flags.lava;
  // dark bank rim (slightly larger ellipse underneath)
  const bankM = new THREE.MeshBasicMaterial({ color: isLava ? 0x241a20 : shade(theme.colors.stoneB, -0.3), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const bank = new THREE.Mesh(G.circle(1, 44), bankM);
  bank.rotation.x = -Math.PI / 2; bank.scale.set(rx * 1.05, rz * 1.065, 1); bank.position.y = 0.035; bank.userData.outline = false;
  bank.receiveShadow = true; g.add(bank);
  // water surface (two scrolling layers)
  const wTex = texWater(theme).clone(); wTex.needsUpdate = true;
  wTex.wrapS = wTex.wrapT = THREE.ClampToEdgeWrapping; wTex.repeat.set(1, 1);
  const water = new THREE.Mesh(G.circle(1, 44), new THREE.MeshBasicMaterial({ map: wTex, color: isLava ? hdr(0xffffff, 1.12) : 0xffffff }));
  water.rotation.x = -Math.PI / 2; water.scale.set(rx, rz, 1); water.position.y = 0.075; water.userData.outline = false; g.add(water);
  // foam / glow rim ring
  const rimTex = texWater(theme).clone(); rimTex.needsUpdate = true;
  rimTex.wrapS = rimTex.wrapT = THREE.ClampToEdgeWrapping; rimTex.repeat.set(1, 1);
  const rimMat = new THREE.MeshBasicMaterial({ map: rimTex, transparent: true, opacity: isLava ? 0.5 : 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  const rim = new THREE.Mesh(G.circle(1, 44), rimMat);
  rim.rotation.x = -Math.PI / 2; rim.scale.set(rx * 0.93, rz * 0.93, 1); rim.position.y = 0.085; rim.userData.outline = false; g.add(rim);
  // shoreline stones + lily pads + lotus
  const rand = makeRand(o.seed ?? 42);
  const nStones = Math.round((rx + rz) * 1.12);
  for (let i = 0; i < nStones; i++) {
    const a = (i / nStones) * TAU + rand() * 0.16;
    const px = Math.cos(a) * rx * 1.02, pz = Math.sin(a) * rz * 1.03;
    rock(g, theme, px, pz, 0.19 + rand() * 0.17, { single: true, seed: 1 + (i % 5), outline: false, noShadow: true });
  }
  if (!isLava) {
    const padM = mat(shade(theme.colors.grassB, -0.05), { rimStrength: 0.3, soft: true });
    const padM2 = mat(theme.colors.grassC, { rimStrength: 0.3, soft: true });
    for (let i = 0; i < 6; i++) {
      const a = rand() * TAU, rr = 0.3 + rand() * 0.5;
      const px = Math.cos(a) * rx * rr, pz = Math.sin(a) * rz * rr, s = 0.26 + rand() * 0.2;
      add(g, G.circle(1, 14, 0), padM, px, 0.1, pz, { rx: -Math.PI / 2, sx: s, sy: s * 0.92, sz: 1, ry: rand() * 3, outline: false, cast: false });
      if (i < 3) {
        const fm = mat(i % 2 ? 0xffb6d0 : 0xffe6ef, { soft: true, rimStrength: 0.5, spec: 0xffffff, specStrength: 0.4 });
        for (let k = 0; k < 6; k++) { const fa = k * TAU / 6; add(g, G.cone(0.075, 0.24, 5), fm, px + Math.cos(fa) * 0.09, 0.2, pz + Math.sin(fa) * 0.09, { rz: Math.cos(fa) * 0.65, rx: -Math.sin(fa) * 0.65, outline: false, cast: false }); }
        add(g, G.sphere(0.07, 8, 6), 0xffd45e, px, 0.22, pz, { outline: false, cast: false });
      }
    }
    // reeds
    for (let i = 0; i < 7; i++) {
      const a = rand() * TAU, px = Math.cos(a) * rx * 0.95, pz = Math.sin(a) * rz * 0.95, h = 0.8 + rand() * 0.5;
      add(g, G.cyl(0.025, 0.035, h, 5), 0x5fae62, px, h / 2, pz, { rz: (rand() - 0.5) * 0.25, outline: false, cast: false });
      if (i % 2 === 0) add(g, G.capsule(0.055, 0.16, 3, 6), 0x8a5a36, px + 0.03, h * 0.92, pz, { outline: false, cast: false });
    }
  } else {
    glowSprite(g, 0xff7a2e, rx * 1.8, 0.4, 0, 0.3, 0, 1.2);
  }
  return { group: g, waterTex: wTex, rimTex };
}

/* ---------------- 红色拱桥 ---------------- */
export function redBridge(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); if (o.ry) g.rotation.y = o.ry; g.scale.setScalar(o.scale ?? 1); parent.add(g);
  const C = theme.colors;
  const red = mat(C.accent, { rimStrength: 0.55, spec: 0xffd9c0, specStrength: 0.3, specPower: 20 });
  const redD = mat(C.accentDark, { rimStrength: 0.48 });
  const wood = mat(0xffffff, { map: texWood(theme, 'crate'), rimStrength: 0.42 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.78, rimStrength: 0.55 });
  const L = 6.6, W = 1.74, H = 1.02, baseY = 0.16;
  const yAt = (t) => baseY + H * (1 - t * t);
  // planked arched deck (tight overlap)
  const N = 15;
  for (let i = 0; i < N; i++) {
    const t = -1 + ((i + 0.5) / N) * 2, zz = t * L / 2, yy = yAt(t);
    const rx = Math.atan(4 * H * t / L);
    add(g, G.boxUV(W, 0.12, L / N + 0.1, 0.72), wood, 0, yy, zz, { rx, outline: i === 0 || i === N - 1 || i === 7 });
  }
  // vermilion side stringers under the deck
  for (const sx of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= 10; i++) { const t = -1 + i / 10 * 2; pts.push(new THREE.Vector3(sx * (W / 2 - 0.06), yAt(t) - 0.17, t * L / 2)); }
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.09, 7, false);
    add(g, tube, redD, 0, 0, 0, { outline: true });
  }
  // railings: posts + continuous curved rails + golden finials
  const postTs = [-0.94, -0.7, -0.46, -0.23, 0, 0.23, 0.46, 0.7, 0.94];
  for (const sx of [-1, 1]) {
    for (const t of postTs) {
      const zz = t * L / 2, yy = yAt(t);
      add(g, G.box(0.11, 0.6, 0.11), red, sx * (W / 2 - 0.08), yy + 0.32, zz, { outline: true });
      add(g, G.sphere(0.08, 10, 8), gold, sx * (W / 2 - 0.08), yy + 0.66, zz, { spec: 0xffffff, specStrength: 0.75, outline: true });
      if (Math.abs(t) > 0.9) {
        add(g, G.sphere(0.115, 10, 8), gold, sx * (W / 2 - 0.08), yy + 0.78, zz, { spec: 0xffffff, specStrength: 0.8, outline: true });
        add(g, G.cone(0.06, 0.2, 8), gold, sx * (W / 2 - 0.08), yy + 0.95, zz, {});
      }
    }
    for (const [hOff, rad] of [[0.62, 0.07], [0.34, 0.045]]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = -0.94 + i / 12 * 1.88; pts.push(new THREE.Vector3(sx * (W / 2 - 0.08), yAt(t) + hOff, t * L / 2)); }
      const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, rad, 7, false);
      add(g, tube, red, 0, 0, 0, { outline: true, spec: 0xffd9c0, specStrength: 0.25 });
    }
  }
  // supporting piles standing in the pond
  for (const t of [-0.62, 0.62]) for (const sx of [-1, 1]) {
    const zz = t * L / 2, yy = yAt(t) - 0.18;
    add(g, G.cyl(0.1, 0.12, yy + 0.2, 10), redD, sx * (W / 2 - 0.2), (yy - 0.2) / 2 + 0.05, zz, { outline: true });
  }
  addOutlines(g, { scale: 1.035, minRadius: 0.25 });
  return g;
}

/* ---------------- 远景神社本殿 ---------------- */
export function shrineHall(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(o.scale ?? 1); g.rotation.y = o.ry ?? 0; parent.add(g);
  const C = theme.colors;
  const plaster = mat(0xffffff, { map: texPlaster(theme), rimStrength: 0.4 });
  const timber = mat(C.timber, { rimStrength: 0.42 });
  const timberD = mat(C.timberDark, { rimStrength: 0.42 });
  const roof = mat(C.roofA, { rimStrength: 0.5, spec: C.roofRidge, specStrength: 0.28 });
  const roofT = mat(C.roofRidge, { rimStrength: 0.45 });
  const stone = mat(0xffffff, { map: texStone(theme), rimStrength: 0.4 });
  const red = mat(C.accent, { rimStrength: 0.5 });
  const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.65 });
  // platform + steps
  add(g, G.boxUV(9.4, 0.9, 6.2, 0.25), stone, 0, 0.45, 0, { outline: true });
  for (let i = 0; i < 4; i++) add(g, G.box(3.2 - i * 0.2, 0.22, 0.52), stone, 0, 0.15 + i * 0.22, 3.5 + (3 - i) * 0.36, { outline: true });
  // body (columns + plaster walls + veranda)
  const W = 6.6, D = 4.0, H = 2.35, y0 = 0.92;
  add(g, G.boxUV(W, H, D, 0.42), plaster, 0, y0 + H / 2, 0, { outline: true });
  for (let i = 0; i < 6; i++) add(g, G.cyl(0.15, 0.17, H, 10), red, -W / 2 + 0.25 + i * (W - 0.5) / 5, y0 + H / 2, D / 2 + 0.22, { outline: true });
  for (let i = 0; i < 6; i++) { add(g, G.box(0.2, H, 0.2), timber, -W / 2 + 0.1 + i * (W - 0.2) / 5, y0 + H / 2, -D / 2, { outline: true }); }
  // veranda floor
  add(g, G.box(W + 1.5, 0.16, D + 1.3), timber, 0, y0 + 0.02, 0.35, { outline: true });
  // doors (glowing shoji)
  for (let i = -1; i <= 1; i++) {
    add(g, G.box(1.25, H * 0.66, 0.08), basicHDR(C.lantern, 1.8), i * 1.55, y0 + H * 0.42, D / 2 + 0.04, { cast: false, receive: false, outline: false });
    add(g, G.box(0.08, H * 0.66, 0.12), timberD, i * 1.55 - 0.4, y0 + H * 0.42, D / 2 + 0.05, {});
    add(g, G.box(0.08, H * 0.66, 0.12), timberD, i * 1.55 + 0.4, y0 + H * 0.42, D / 2 + 0.05, {});
  }
  // upper beams
  add(g, G.box(W + 0.5, 0.22, D + 0.5), red, 0, y0 + H - 0.06, 0, { outline: true });
  add(g, G.box(W + 0.2, 0.16, D + 0.2), timberD, 0, y0 + H * 0.56, 0, {});
  // big sweeping roof (two stacked pyramid + ridge)
  const ry0 = y0 + H + 0.1;
  add(g, G.cone(1, 1, 4), roof, 0, ry0 + 1.1, 0, { ry: Math.PI / 4, sx: 11.4 * 0.7071, sy: 2.3, sz: 8.6 * 0.7071, outline: true, scale: undefined });
  add(g, G.cone(1, 1, 4), roofT, 0, ry0 + 1.72, 0, { ry: Math.PI / 4, sx: 7.6 * 0.7071, sy: 1.25, sz: 5.3 * 0.7071, outline: false });
  // ridge ornament + curved front eave with chigi (crossed finials)
  add(g, G.box(4.2, 0.38, 0.5), timberD, 0, ry0 + 2.42, 0, { outline: true });
  add(g, G.box(4.4, 0.1, 0.56), gold, 0, ry0 + 2.64, 0, { spec: 0xffffff, specStrength: 0.6 });
  for (const sx of [-1, 1]) {
    add(g, G.box(0.16, 1.7, 0.14), timberD, sx * 1.7, ry0 + 2.72, 0.25, { rz: sx * 0.4, outline: true });
    add(g, G.box(0.16, 1.7, 0.14), timberD, sx * 1.7, ry0 + 2.72, -0.25, { rz: -sx * 0.4, outline: true });
    add(g, G.box(0.16, 1.2, 0.14), timberD, sx * 2.06, ry0 + 2.5, 0.25, { rz: -sx * 0.4, outline: true });
    add(g, G.cyl(0.07, 0.09, 2.0, 8), gold, sx * 3.1, ry0 + 2.46, 2.1, { rz: sx * 0.5, spec: 0xffffff, specStrength: 0.7 });
  }
  // hanging lanterns along eaves
  for (const sx of [-1, 1]) {
    add(g, G.sphere(0.24, 12, 10), basicHDR(C.lantern, 2.1), sx * 3.0, y0 + H - 0.5, D / 2 + 0.8, { sy: 1.2, cast: false, receive: false });
    add(g, G.cyl(0.14, 0.14, 0.08, 10), timberD, sx * 3.0, y0 + H - 0.2, D / 2 + 0.8, {});
  }
  glowSprite(g, C.lantern, 6.5, 0.55, 0, y0 + H * 0.5, D / 2 + 0.8, 1.2);
  if (theme.flags.snow) {
    add(g, G.cone(1, 1, 4), 0xf6fafe, 0, ry0 + 1.42, 0, { ry: Math.PI / 4, sx: 8.8 * 0.7071, sy: 1.2, sz: 6.4 * 0.7071, soft: true, rimStrength: 0.5, outline: false });
  }
  addOutlines(g, { scale: 1.03, minRadius: 0.45 });
  return g;
}

/* ---------------- 小地藏 / 石像 ---------------- */
export function jizoStatue(parent, theme, x, z, s = 1, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = o.ry ?? 0; parent.add(g);
  const stone = mat(theme.colors.stoneA, { rimStrength: 0.45, soft: true });
  const stoneD = mat(theme.colors.stoneB, { rimStrength: 0.42, soft: true });
  const red = mat(theme.colors.accent, { rimStrength: 0.5 });
  add(g, G.sphere(0.34, 12, 10), stone, 0, 0.56, 0, { sy: 1.35, sz: 0.9, outline: true });
  add(g, G.sphere(0.27, 14, 10), stone, 0, 1.04, 0.02, { outline: true });
  add(g, G.cyl(0.3, 0.4, 0.16, 14), stoneD, 0, 0.08, 0, { outline: true });
  // bib
  add(g, G.torus(0.22, 0.075, 8, 16, Math.PI * 1.1), red, 0, 0.92, 0.06, { rx: Math.PI / 2, rz: 0.1, outline: true });
  // face closed eyes & blush
  for (const sx of [-1, 1]) add(g, G.box(0.1, 0.02, 0.03), 0x4a4650, sx * 0.095, 1.05, 0.255, { rz: sx * 0.18, noOutline: true, cast: false });
  add(g, G.sphere(0.035, 6, 5), 0xff9aa8, 0, 0.99, 0.262, { sx: 1.6, sy: 0.5, sz: 0.3, outline: false });
  if (theme.flags.snow) add(g, G.sphere(0.28, 12, 8), 0xf8fbff, 0, 1.22, 0, { sy: 0.55, soft: true, rimStrength: 0.5, outline: false });
  addOutlines(g, { scale: 1.045, minRadius: 0.2 });
  return g;
}

/* ---------------- 石碑 / 供奉台 ---------------- */
export function offeringTable(parent, theme, x, z, o = {}) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = o.ry ?? 0; parent.add(g);
  const stone = mat(0xffffff, { map: texStone(theme), rimStrength: 0.42 });
  const timber = mat(theme.colors.timberDark, { rimStrength: 0.42 });
  const gold = mat(theme.colors.gold, { spec: 0xffffff, specStrength: 0.65 });
  add(g, G.boxUV(1.5, 0.12, 0.8, 0.8), timber, 0, 0.7, 0, { outline: true });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, G.box(0.13, 0.68, 0.13), timber, sx * 0.6, 0.34, sz * 0.28, { outline: true });
  add(g, G.torus(0.16, 0.05, 6, 14), gold, 0, 0.86, 0.1, { rx: Math.PI / 2, outline: true });
  add(g, G.box(0.5, 0.1, 0.34), timber, 0, 0.82, -0.1, {});
  add(g, G.sphere(0.12, 10, 8), basicHDR(theme.colors.lantern, 2.0), 0, 0.96, -0.1, { cast: false, receive: false });
  add(g, G.cyl(0.2, 0.24, 0.14, 10), stone, 0.45, 0.8, 0.12, {});
  addOutlines(g, { scale: 1.045, minRadius: 0.2 });
  return g;
}
