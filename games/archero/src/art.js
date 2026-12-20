/* ============================================================
   art.js — 动漫赛璐璐材质系统 / 描边 / 几何与网格工具
   - MeshToonMaterial + 注入边缘光(rim)与高光(spec)的卡通着色
   - 反向外壳描边，墨线色随主题切换
   ============================================================ */
import * as THREE from 'three';
import { texGlow, texBlobShadow } from './textures.js';

/* ---------------- toon gradient ramps ---------------- */
function makeGradient(steps) {
  const data = new Uint8Array(steps.map((v) => Math.round(v * 255)));
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RedFormat);
  t.minFilter = THREE.NearestFilter; t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
export const TOON_GRADIENT = makeGradient([0.34, 0.48, 0.65, 0.83, 0.94, 1.0]);
export const TOON_SOFT = makeGradient([0.55, 0.68, 0.82, 0.93, 0.98, 1.0]);

/* ---------------- global art state ---------------- */
export const art = {
  rimColor: 0xffeccb, rimStrength: 0.40, rimStart: 0.60,
  specColor: 0xffffff, outlineColor: 0x3b2a4a, hazeColor: 0xc9e4f2
};
export function setArtTheme(theme) {
  art.rimColor = theme.rim.color; art.rimStrength = theme.rim.strength; art.rimStart = theme.rim.start;
  art.outlineColor = theme.outline; art.hazeColor = theme.haze;
  OUTLINE_MAT.color.set(theme.outline);
}

/* ---------------- anime toon material ---------------- */
const MAT_CACHE = new Map();
const ANIME_DECL = `
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimStart;
uniform vec3 uSpecColor;
uniform float uSpecStrength;
uniform float uSpecPower;
`;
const ANIME_FRAG = `
{
  vec3 anN = normalize( normal );
  vec3 anV = normalize( vViewPosition );
  float anRim = 1.0 - saturate( dot( anN, anV ) );
  anRim = smoothstep( uRimStart, uRimStart + 0.24, anRim );
  outgoingLight += uRimColor * ( anRim * uRimStrength );
  #if NUM_DIR_LIGHTS > 0
  if ( uSpecStrength > 0.0 ) {
    vec3 anL = directionalLights[ 0 ].direction;
    vec3 anH = normalize( anL + anV );
    float anS = pow( saturate( dot( anN, anH ) ), uSpecPower );
    anS = smoothstep( 0.22, 0.5, anS );
    outgoingLight += uSpecColor * directionalLights[ 0 ].color * ( anS * uSpecStrength * 0.32 );
  }
  #endif
}
`;

function patchAnime(m, params) {
  const uni = {
    uRimColor: { value: new THREE.Color(params.rimColor) },
    uRimStrength: { value: params.rimStrength },
    uRimStart: { value: params.rimStart },
    uSpecColor: { value: new THREE.Color(params.specColor) },
    uSpecStrength: { value: params.specStrength },
    uSpecPower: { value: params.specPower }
  };
  m.userData.anime = uni;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uni);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + ANIME_DECL)
      .replace('#include <opaque_fragment>', ANIME_FRAG + '\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'animeToon_v1';
}

export function mat(color = 0xffffff, opts = {}) {
  if (color && color.isMaterial) return color;
  const P = {
    rimColor: opts.rim ?? art.rimColor,
    rimStrength: opts.rimStrength ?? art.rimStrength,
    rimStart: opts.rimStart ?? art.rimStart,
    specColor: opts.spec ?? art.specColor,
    specStrength: opts.specStrength ?? 0,
    specPower: opts.specPower ?? 28
  };
  const unique = !!opts.unique;
  const gradient = opts.soft ? TOON_SOFT : TOON_GRADIENT;
  let key = null;
  if (!unique) {
    key = [
      color, gradient.uuid, opts.map ? opts.map.uuid : '', opts.bumpMap ? opts.bumpMap.uuid : '',
      opts.emissive ?? '', opts.emissiveIntensity ?? '', opts.opacity ?? 1, opts.transparent ? 1 : 0,
      opts.side ?? 0, opts.vertexColors ? 1 : 0, opts.alphaTest ?? 0, opts.fog === false ? 0 : 1,
      P.rimColor, P.rimStrength, P.rimStart, P.specColor, P.specStrength, P.specPower, opts.bumpScale ?? 1,
      opts.depthWrite === false ? 0 : 1, opts.emissiveMap ? 1 : 0
    ].join('|');
    const hit = MAT_CACHE.get(key);
    if (hit) return hit;
  }
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient });
  if (!unique) m.userData.cached = true;
  if (opts.map) m.map = opts.map;
  if (opts.bumpMap) { m.bumpMap = opts.bumpMap; m.bumpScale = opts.bumpScale ?? 1; }
  if (opts.emissive !== undefined) m.emissive.set(opts.emissive);
  if (opts.emissiveIntensity !== undefined) m.emissiveIntensity = opts.emissiveIntensity;
  if (opts.opacity !== undefined) m.opacity = opts.opacity;
  if (opts.transparent) m.transparent = true;
  if (opts.side !== undefined) m.side = opts.side;
  if (opts.vertexColors) m.vertexColors = true;
  if (opts.alphaTest !== undefined) { m.alphaTest = opts.alphaTest; m.transparent = false; }
  if (opts.depthWrite === false) m.depthWrite = false;
  if (opts.fog === false) m.fog = false;
  if (P.rimStrength > 0 || P.specStrength > 0) patchAnime(m, P);
  if (key) MAT_CACHE.set(key, m);
  return m;
}

export function basicMat(color = 0xffffff, opts = {}) {
  const p = { color, ...opts };
  if (p.map === undefined) delete p.map;
  return new THREE.MeshBasicMaterial(p);
}
/** HDR 自发光颜色（可被 Bloom 捕捉） */
const HDR_CACHE = new Map();
export function hdr(color, intensity = 2) {
  return new THREE.Color(color).multiplyScalar(intensity);
}
/** HDR 自发光材质（同色同强度共享缓存，方便静态合批） */
export function basicHDR(color, intensity = 2, opts = {}) {
  const keys = Object.keys(opts);
  if (keys.length === 0) {
    const key = color + '|' + intensity;
    let m = HDR_CACHE.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: hdr(color, intensity) });
      m.userData.cached = true;
      HDR_CACHE.set(key, m);
    }
    return m;
  }
  return new THREE.MeshBasicMaterial({ color: hdr(color, intensity), ...opts });
}

/* ---------------- outline ---------------- */
export const OUTLINE_MAT = new THREE.MeshBasicMaterial({ color: art.outlineColor, side: THREE.BackSide });
OUTLINE_MAT.name = 'inkOutline';

export function addOutlines(root, opts = {}) {
  const scale = opts.scale ?? 1.05;
  const minRadius = opts.minRadius ?? 0.3;
  const list = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline) list.push(o); });
  for (const mesh of list) {
    const ud = mesh.userData;
    if (ud.outline === false || ud.noOutline) continue;
    const m = mesh.material;
    if (!m || Array.isArray(m) || !m.isMeshToonMaterial) continue;
    if (m.side === THREE.DoubleSide || m.transparent) continue;
    if (ud.outline !== true) {
      const geo = mesh.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const r = geo.boundingSphere ? geo.boundingSphere.radius : 0;
      if (r < minRadius) continue;
    }
    // avoid double outlines on instanced / skinned
    if (mesh.isInstancedMesh || mesh.isSkinnedMesh) continue;
    const outline = new THREE.Mesh(mesh.geometry, OUTLINE_MAT);
    outline.scale.setScalar(scale);
    outline.userData.isOutline = true;
    outline.castShadow = false; outline.receiveShadow = false;
    outline.raycast = () => {};
    const prev = mesh.userData.outlineScale;
    if (prev) outline.scale.setScalar(prev);
    mesh.add(outline);
  }
}

/* ---------------- geometry helpers (cached) ---------------- */
const GEO = new Map();
function cg(key, make) {
  if (!GEO.has(key)) { const g = make(); g.userData.shared = true; GEO.set(key, g); }
  return GEO.get(key);
}

export const G = {
  box: (w, h, d) => cg(`box:${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)),
  /** 立方体，UV 按世界尺寸缩放（让贴图密度一致） */
  boxUV: (w, h, d, k = 1) => cg(`boxUV:${w},${h},${d},${k}`, () => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      const [du, dv] = dims[f];
      for (let i = 0; i < 4; i++) {
        const idx = f * 4 + i;
        uv.setXY(idx, uv.getX(idx) * du * k, uv.getY(idx) * dv * k);
      }
    }
    uv.needsUpdate = true;
    return g;
  }),
  sphere: (r, w = 16, h = 12) => cg(`sph:${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h)),
  cone: (r, h, seg = 12, open = false) => cg(`cone:${r},${h},${seg},${open}`, () => new THREE.ConeGeometry(r, h, seg, 1, open)),
  cyl: (rt, rb, h, seg = 14, open = false) => cg(`cyl:${rt},${rb},${h},${seg},${open}`, () => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open)),
  capsule: (r, len, cap = 5, rad = 12) => cg(`cap:${r},${len},${cap},${rad}`, () => new THREE.CapsuleGeometry(r, len, cap, rad)),
  ico: (r, detail = 1) => cg(`ico:${r},${detail}`, () => new THREE.IcosahedronGeometry(r, detail)),
  dodeca: (r, detail = 0) => cg(`dod:${r},${detail}`, () => new THREE.DodecahedronGeometry(r, detail)),
  torus: (r, tube, rs = 8, ts = 20, arc = Math.PI * 2) => cg(`tor:${r},${tube},${rs},${ts},${arc}`, () => new THREE.TorusGeometry(r, tube, rs, ts, arc)),
  plane: (w, h) => cg(`pl:${w},${h}`, () => new THREE.PlaneGeometry(w, h)),
  circle: (r, seg = 24) => cg(`ci:${r},${seg}`, () => new THREE.CircleGeometry(r, seg)),
  ring: (inner, outer, seg = 48) => cg(`ri:${inner},${outer},${seg}`, () => new THREE.RingGeometry(inner, outer, seg)),
  lathe: (pts, seg = 16) => cg(`lathe:${pts.map((p) => p.join(',')).join(';')}:${seg}`, () => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg))
};

/* ---------------- mesh helper ---------------- */
const _defMats = new Map();
export function add(parent, geometry, colorOrMat, x = 0, y = 0, z = 0, o = {}) {
  let material;
  if (colorOrMat && colorOrMat.isMaterial) material = colorOrMat;
  else if (colorOrMat && colorOrMat.isTexture) material = mat(0xffffff, o.unique ? { ...o, map: colorOrMat, unique: true } : { ...o, map: colorOrMat });
  else material = mat(colorOrMat ?? 0xffffff, pickMatOpts(o));
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rz) m.rotation.z = o.rz;
  if (o.scale !== undefined) m.scale.setScalar(o.scale);
  else if (o.sx !== undefined || o.sy !== undefined || o.sz !== undefined) m.scale.set(o.sx ?? 1, o.sy ?? 1, o.sz ?? 1);
  m.castShadow = !(o.cast === false || o.noShadow);
  m.receiveShadow = o.receive !== false;
  if (o.outline === false || o.noOutline) m.userData.outline = false;
  else if (o.outline === true) { m.userData.outline = true; if (o.outlineScale) m.userData.outlineScale = o.outlineScale; }
  if (o.name) m.name = o.name;
  if (o.renderOrder !== undefined) m.renderOrder = o.renderOrder;
  if (o.depthTest === false) { material = material.clone(); material.depthTest = false; m.material = material; }
  parent.add(m);
  return m;
}

function pickMatOpts(o) {
  const out = {};
  for (const k of ['unique', 'rim', 'rimStrength', 'rimStart', 'spec', 'specStrength', 'specPower', 'soft', 'map', 'bumpMap', 'bumpScale', 'emissive', 'emissiveIntensity', 'opacity', 'transparent', 'side', 'vertexColors', 'alphaTest', 'depthWrite', 'fog', 'emissiveMap']) {
    if (o[k] !== undefined) out[k] = o[k];
  }
  return out;
}

/* ---------------- glow sprite ---------------- */
export function glowSprite(parent, color, size = 1.5, opacity = 0.8, x = 0, y = 0, z = 0, intensity = 1) {
  const m = new THREE.SpriteMaterial({
    map: texGlow(), color: hdr(color, intensity), blending: THREE.AdditiveBlending,
    transparent: true, opacity, depthWrite: false, fog: false
  });
  const s = new THREE.Sprite(m);
  s.scale.set(size, size, 1);
  s.position.set(x, y, z);
  s.userData.outline = false;
  parent.add(s);
  return s;
}

/* ---------------- contact shadow decal ---------------- */
let _blobMat = null;
export function blobShadow(parent, radius = 0.75, y = 0.035, opacity = 0.42) {
  if (!_blobMat) {
    _blobMat = new THREE.MeshBasicMaterial({
      map: texBlobShadow(), color: 0xffffff, transparent: true, opacity, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, fog: false
    });
  }
  const m = new THREE.Mesh(G.circle(1, 24), _blobMat.clone());
  m.material.opacity = opacity;
  m.rotation.x = -Math.PI / 2;
  m.scale.set(radius * 1.15, radius * 0.95, 1);
  m.position.y = y;
  m.renderOrder = 2;
  m.userData.outline = false;
  parent.add(m);
  return m;
}

/* ---------------- disposal for per-actor materials / geometry ---------------- */
export function disposeObject(root) {
  if (!root) return;
  root.traverse((o) => {
    if (!(o.isMesh || o.isSprite || o.isPoints)) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!m || m === OUTLINE_MAT || m.userData.cached) continue;
      m.dispose();
    }
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
  });
}

/* ---------------- flash helper ---------------- */
export function setFlashGroup(group, amount) {
  group.traverse((obj) => {
    if (obj.isMesh && !obj.userData.isOutline && obj.material && obj.material.emissive && !obj.userData.noFlash) {
      obj.material.emissive.setRGB(amount * 1.0, amount * 0.92, amount * 0.86);
    }
  });
}
