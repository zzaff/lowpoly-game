/* ============================================================
   world.js — 关卡场景总装：和风神社庭院 + 四季外景 + 走廊大门
   负责：地面/围墙/屋顶/门楼/火盆/障碍物/外景/氛围粒子/灯光
   ============================================================ */
import * as THREE from 'three';
import { art, setArtTheme, mat, add, G, hdr, basicHDR, addOutlines, glowSprite, disposeObject } from './art.js';
import * as TX from './textures.js';
import * as Props from './props.js';
import { AmbientParticles, AmbientMotes } from './fx.js';
import { makeRand, shade, TAU } from './utils.js';

export const ROOM = { hx: 9, hz: 12.5 };

export const LAYOUTS = [
  {
    blocks: [[0, -3, 1.5, 1.5, 'block'], [-5.5, -7, 1.2, 1.2, 'rock'], [5.5, -7, 1.2, 1.2, 'tree'], [-5.5, 2, 1.2, 1.2, 'tree'], [5.5, 2, 1.2, 1.2, 'rock']],
    pots: [[-7.5, -10], [7.5, -10], [0, 5], [-3, 8]]
  },
  {
    blocks: [[-3.5, -4, 2.2, 1.1, 'block'], [3.5, -4, 2.2, 1.1, 'block'], [0, 1, 1.4, 1.4, 'block'], [-6, 5, 1.1, 1.1, 'crate'], [6, 5, 1.1, 1.1, 'crate']],
    pots: [[-7.5, -10], [7.5, -10], [-7.5, 9], [7.5, 9], [0, -8]]
  },
  {
    blocks: [[-6, -1, 1.3, 2.4, 'block'], [6, -1, 1.3, 2.4, 'block'], [0, -6, 1.6, 1.2, 'rock'], [-3.5, 4, 1.1, 1.1, 'tree'], [3.5, 4, 1.1, 1.1, 'tree']],
    pots: [[-7.5, -10], [7.5, -10], [0, 6]]
  },
  {
    blocks: [[0, -7, 2.6, 1.1, 'block'], [-5, -2, 1.2, 1.2, 'crate'], [5, -2, 1.2, 1.2, 'crate'], [0, 3, 1.5, 1.5, 'block'], [-6.5, 7, 1.1, 1.1, 'rock'], [6.5, 7, 1.1, 1.1, 'tree']],
    pots: [[-7.5, -10.5], [7.5, -10.5], [2.8, 9.3]]
  },
  {
    blocks: [[-4.5, -5, 1.3, 1.3, 'block'], [4.5, -5, 1.3, 1.3, 'block'], [-4.5, 3, 1.3, 1.3, 'block'], [4.5, 3, 1.3, 1.3, 'block'], [0, -1, 1.2, 1.2, 'rock']],
    pots: [[-7.5, -10], [7.5, -10], [0, 5.5], [-7.5, 9.5]]
  }
];

/* ============================================================
   缓存贴图 / 材质（跨房间复用，避免缓存膨胀）
   ============================================================ */
const REPEAT_TEX = new Map();
function repeatedTex(key, base, rx, ry) {
  if (!REPEAT_TEX.has(key)) {
    const t = base.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.needsUpdate = true;
    REPEAT_TEX.set(key, t);
  }
  return REPEAT_TEX.get(key);
}
const BASIC_CACHE = new Map();
function cachedBasic(key, make) { if (!BASIC_CACHE.has(key)) BASIC_CACHE.set(key, make()); return BASIC_CACHE.get(key); }

function groundMaterial(theme) {
  return cachedBasic('ground:' + theme.id, () => new THREE.MeshBasicMaterial({ map: repeatedTex('ground:' + theme.id, TX.texGround(theme), 48, 48) }));
}
function patchMaterial(theme, v) {
  return cachedBasic('patch:' + theme.id + ':' + v, () => new THREE.MeshBasicMaterial({
    map: TX.texGroundPatch(theme, v), transparent: true, opacity: 0.82, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2
  }));
}
function pathMaterial(theme) {
  return cachedBasic('path:' + theme.id, () => new THREE.MeshBasicMaterial({ map: repeatedTex('path:' + theme.id, TX.texPath(theme), 2, 13) }));
}

/* ---------------- roof prism geometry ---------------- */
const PRISM_CACHE = new Map();
function roofPrismGeo(L, d, h) {
  const key = `${L.toFixed(2)}:${d.toFixed(2)}:${h.toFixed(2)}`;
  if (PRISM_CACHE.has(key)) return PRISM_CACHE.get(key);
  const hw = L / 2, hd = d / 2;
  const slope = Math.hypot(hd, h);
  const P = [], Uv = [];
  const push = (x, y, z, u, v) => { P.push(x, y, z); Uv.push(u, v); };
  // left slope (z<0): from eave (-hd) up to ridge 0. u along ridge, v along slope
  push(-hw, 0, -hd, -hw / 1.5, 0); push(hw, 0, -hd, hw / 1.5, 0); push(hw, h, 0, hw / 1.5, slope / 1.1);
  push(-hw, 0, -hd, -hw / 1.5, 0); push(hw, h, 0, hw / 1.5, slope / 1.1); push(-hw, h, 0, -hw / 1.5, slope / 1.1);
  // right slope (z>0)
  push(hw, 0, hd, hw / 1.5, 0); push(-hw, 0, hd, -hw / 1.5, 0); push(-hw, h, 0, -hw / 1.5, slope / 1.1);
  push(hw, 0, hd, hw / 1.5, 0); push(-hw, h, 0, -hw / 1.5, slope / 1.1); push(hw, h, 0, hw / 1.5, slope / 1.1);
  // end caps
  push(-hw, 0, -hd, 0, 0); push(-hw, h, 0, 0.3, slope / 1.1); push(-hw, 0, hd, 0.5, 0);
  push(hw, 0, hd, 0, 0); push(hw, h, 0, 0.3, slope / 1.1); push(hw, 0, -hd, 0.5, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
  geo.computeVertexNormals();
  geo.userData.shared = true;
  PRISM_CACHE.set(key, geo);
  return geo;
}

/* ---------------- crossed grass tuft geometry ---------------- */
let _tuftGeo = null;
function tuftGeometry() {
  if (_tuftGeo) return _tuftGeo;
  const w = 0.62, h = 0.52;
  const P = [-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0, 0, 0, -w / 2, 0, 0, w / 2, 0, h, w / 2, 0, h, -w / 2];
  const Uv = [0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  const N = [0, 0.85, 0.52, 0, 0.85, 0.52, 0, 0.85, 0.52, 0, 0.85, 0.52, 0.52, 0.85, 0, 0.52, 0.85, 0, 0.52, 0.85, 0, 0.52, 0.85, 0];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(Uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  geo.userData.shared = true;
  _tuftGeo = geo;
  return geo;
}

/* ---------------- seal barrier shader ---------------- */
const SEAL_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SEAL_FRAG = /* glsl */`
varying vec2 vUv;
uniform sampler2D uTex;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColorA;
uniform vec3 uColorB;
vec2 rot( vec2 p, float a ) { float c = cos( a ), s = sin( a ); return vec2( p.x * c - p.y * s, p.x * s + p.y * c ); }
void main() {
  vec2 p = vUv - 0.5;
  float r = length( p ) * 2.0;
  vec2 p1 = rot( p, uTime * 0.45 ) + 0.5;
  vec2 p2 = rot( p, -uTime * 0.7 ) + 0.5;
  float a = texture2D( uTex, p1 ).a;
  float b = texture2D( uTex, p2 ).a;
  float edge = smoothstep( 1.0, 0.72, r );
  float ring = smoothstep( 0.52, 0.72, r ) * smoothstep( 0.98, 0.8, r );
  float core = smoothstep( 0.95, 0.0, r );
  float pulse = 0.72 + 0.28 * sin( uTime * 3.4 - r * 7.0 );
  float energy = ( a * 0.95 + b * 0.4 ) * edge + ring * 0.3 + core * 0.16;
  vec3 col = mix( uColorA, uColorB, clamp( a * 1.2 + ( 1.0 - r ) * 0.5, 0.0, 1.0 ) );
  float alpha = clamp( energy * pulse, 0.0, 1.0 ) * uOpacity;
  gl_FragColor = vec4( col * ( 0.9 + energy * 1.4 ), alpha );
}`;

/* ============================================================
   mergeStatic — 将房间内静态网格按「材质 + 阴影标记」合并
   大幅降低 draw call（几千 → 一两百），同时保留可动画子树
   ============================================================ */
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const excluded = new Set();
  root.traverse((o) => { if (o.userData && o.userData.noMerge) excluded.add(o); });
  const isExcluded = (o) => { let p = o; while (p && p !== root) { if (excluded.has(p)) return true; p = p.parent; } return false; };

  const buckets = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
    if (Array.isArray(o.material) || !o.material) return;
    if (o.userData.noMerge || isExcluded(o)) return;
    const g = o.geometry, m = o.material;
    if (!g || !g.attributes || !g.attributes.position) return;
    // 透明 / 叠加 / 贴花保留独立（渲染顺序与各自动画需要）
    if (m.transparent || m.blending !== THREE.NormalBlending || m.depthWrite === false) return;
    if (o.renderOrder > 0) return;
    const key = [m.uuid, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, g.attributes.color ? 1 : 0, g.attributes.uv ? 1 : 0].join('|');
    let b = buckets.get(key);
    if (!b) { b = { mat: m, cast: o.castShadow, receive: o.receiveShadow, items: [] }; buckets.set(key, b); }
    b.items.push(o);
    // 负行列式（镜像）不参与合并，避免绕序翻转
    b._neg = b._neg || (new THREE.Matrix4().copy(o.matrixWorld).determinant() < 0);
  });

  const mergedRoot = new THREE.Group();
  mergedRoot.name = 'merged';
  root.add(mergedRoot);
  const removeList = [];
  const v = new THREE.Vector3(), nMat = new THREE.Matrix3();
  let merged = 0, kept = 0;

  for (const b of buckets.values()) {
    if (b.items.length < 2 || b._neg) { kept += b.items.length; continue; }
    const hasUv = !!b.items[0].geometry.attributes.uv;
    const hasCol = !!b.items[0].geometry.attributes.color;
    let vCount = 0, iCount = 0;
    for (const mesh of b.items) {
      const g = mesh.geometry;
      vCount += g.attributes.position.count;
      iCount += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(vCount * 3), nrm = new Float32Array(vCount * 3);
    const uv = hasUv ? new Float32Array(vCount * 2) : null;
    const col = hasCol ? new Float32Array(vCount * 3) : null;
    const idx = vCount > 65535 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    let vo = 0, io = 0;
    for (const mesh of b.items) {
      const g = mesh.geometry, mw = mesh.matrixWorld;
      nMat.getNormalMatrix(mw);
      const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, c = g.attributes.color;
      const pc = p.count;
      for (let i = 0; i < pc; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mw);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        if (n) {
          v.fromBufferAttribute(n, i).applyMatrix3(nMat).normalize();
          nrm[(vo + i) * 3] = v.x; nrm[(vo + i) * 3 + 1] = v.y; nrm[(vo + i) * 3 + 2] = v.z;
        } else {
          nrm[(vo + i) * 3] = 0; nrm[(vo + i) * 3 + 1] = 1; nrm[(vo + i) * 3 + 2] = 0;
        }
        if (uv) { uv[(vo + i) * 2] = u ? u.getX(i) : 0; uv[(vo + i) * 2 + 1] = u ? u.getY(i) : 0; }
        if (col) {
          if (c) { col[(vo + i) * 3] = c.getX(i); col[(vo + i) * 3 + 1] = c.getY(i); col[(vo + i) * 3 + 2] = c.getZ(i); }
          else { col[(vo + i) * 3] = 1; col[(vo + i) * 3 + 1] = 1; col[(vo + i) * 3 + 2] = 1; }
        }
      }
      if (g.index) {
        const gi = g.index;
        for (let i = 0; i < gi.count; i++) idx[io + i] = gi.getX(i) + vo;
        io += gi.count;
      } else {
        for (let i = 0; i < pc; i++) idx[io + i] = i + vo;
        io += pc;
      }
      vo += pc;
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    if (uv) mg.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) mg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    mg.setIndex(new THREE.BufferAttribute(idx, 1));
    mg.computeBoundingSphere();
    const mm = new THREE.Mesh(mg, b.mat);
    mm.castShadow = b.cast; mm.receiveShadow = b.receive;
    mm.matrixAutoUpdate = false;
    mm.frustumCulled = false;
    mergedRoot.add(mm);
    for (const mesh of b.items) removeList.push(mesh);
    merged++;
  }
  for (const mesh of removeList) {
    if (mesh.parent) mesh.parent.remove(mesh);
    if (mesh.geometry && !mesh.geometry.userData.shared) mesh.geometry.dispose();
  }
  return { merged, kept, before: buckets.size };
}

/* ============================================================
   World
   ============================================================ */
export class World {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1.5);
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.fill = new THREE.DirectionalLight(0xcfe0ff, 0.3);
    this.sun.castShadow = true;
    scene.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.shadowRes = 2048;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -25; sc.right = 25; sc.top = 25; sc.bottom = -25; sc.near = 1; sc.far = 85;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.035;
    this.roomGroup = null;
    this.ambient = null;
    this.ambientThemeId = null;
    this.braziers = [];
    this.waves = [];
    this.waters = [];
    this.pulseSprites = [];
    this.floorGlows = [];
    this.door = null;
    this.theme = null;
    this.ownTextures = [];
    this._emberAcc = 0;
  }

  setShadowRes(res) {
    this.shadowRes = res;
    this.sun.shadow.mapSize.set(res, res);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
  }

  setTheme(theme) {
    this.theme = theme;
    setArtTheme(theme);
    const haze = new THREE.Color(theme.haze);
    this.scene.background = haze;
    this.scene.fog = new THREE.Fog(haze.getHex(), 34, 84);
    this.hemi.color.set(theme.hemi.sky);
    this.hemi.groundColor.set(theme.hemi.ground);
    this.hemi.intensity = theme.hemi.intensity;
    this.sun.color.set(theme.sun.color);
    this.sun.intensity = theme.sun.intensity;
    const [sx, sy, sz] = theme.sun.pos;
    this.sun.position.set(sx, sy, sz);
    this.sun.target.position.set(0, 0, -0.5);
    this.fill.color.set(theme.hemi.sky);
    this.fill.intensity = theme.fill ?? 0.2;
    this.fill.position.set(-sx * 0.7, 9, -sz * 0.6 + 9);
    this.fill.target.position.set(0, 0, 0);
  }

  clear() {
    if (this.roomGroup) {
      this.scene.remove(this.roomGroup);
      disposeObject(this.roomGroup);
      this.roomGroup = null;
    }
    if (this.ambient) { this.ambient.dispose(); this.ambient = null; }
    if (this.motes) { this.motes.dispose(); this.motes = null; }
    for (const w of this.waters) { try { w.waterTex.dispose(); w.rimTex.dispose(); } catch (e) { /* ignore */ } }
    for (const t of this.ownTextures) { try { t.dispose(); } catch (e) { /* ignore */ } }
    this.ownTextures = [];
    this.braziers = []; this.waves = []; this.waters = []; this.pulseSprites = []; this.floorGlows = [];
    this.door = null;
  }

  /* ============================================================
     buildRoom
     ============================================================ */
  buildRoom(theme, stage, room, layout, opts = {}) {
    this.clear();
    this.setTheme(theme);
    const g = new THREE.Group();
    this.roomGroup = g;
    this.scene.add(g);
    const C = theme.colors;
    const rand = makeRand(700 + stage * 17 + room * 7);
    const coarse = !!opts.coarse;

    /* ---------- 1. exterior ground & painterly patches ---------- */
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), groundMaterial(theme));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.06;
    ground.userData.outline = false;
    g.add(ground);
    const patchGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 26; i++) {
      const px = (rand() * 2 - 1) * 34, pz = -38 + rand() * 66;
      if (Math.abs(px) < 11 && pz > -14.5 && pz < 14.5) continue;
      if (Math.abs(px) < 3.2 && pz < -13) continue;
      if (Math.abs(px) < 11 && pz < -24 && pz > -30) continue;
      const size = 5 + rand() * 7;
      const pm = new THREE.Mesh(patchGeo, patchMaterial(theme, i % 2));
      pm.rotation.x = -Math.PI / 2; pm.rotation.z = rand() * TAU;
      pm.scale.set(size * (0.9 + rand() * 0.3), size * (0.7 + rand() * 0.3), 1);
      pm.position.set(px, -0.05 + i * 0.0004, pz);
      pm.renderOrder = 1;
      pm.userData.outline = false;
      g.add(pm);
    }

    /* ---------- 2. north stone path ---------- */
    const path = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 25.5), pathMaterial(theme));
    path.rotation.x = -Math.PI / 2; path.position.set(0, -0.025, -25.8);
    path.userData.outline = false;
    g.add(path);
    // path border stones
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 13; i++) {
        const zz = -14.6 - i * 2.0;
        add(g, G.box(0.22, 0.1, 0.9 + (i % 3) * 0.12), mat(C.stoneB, { rimStrength: 0.3 }), sx * 1.86, 0.02, zz, { ry: (i % 2 ? 1 : -1) * 0.04, noShadow: true, outline: false });
      }
    }

    /* ---------- 3. ponds & bridge ---------- */
    const pondE = Props.pond(g, theme, 16.4, 2.2, 4.5, 2.9, { seed: 5 });
    const pondW = Props.pond(g, theme, -16.4, 4.8, 3.5, 2.3, { seed: 9 });
    this.waters.push(pondE, pondW);
    if (!theme.flags.lava) {
      Props.redBridge(g, theme, 16.4, 2.2, { scale: 1.0 });
    }

    /* ---------- 4. north shrine backdrop ---------- */
    Props.shrineHall(g, theme, 0, -21.4, { scale: 0.74 });
    Props.pagoda(g, theme, -8.6, -16.2, { scale: 0.6, ry: 0.12 });
    Props.toriiGate(g, theme, 0, -16.35, { scale: 0.94 });
    for (const sx of [-1, 1]) {
      for (const [zz, ss] of [[-14.9, 0.86], [-18.4, 0.9]]) Props.stoneLantern(g, theme, sx * 2.95, zz, ss, {});
      Props.offeringTable(g, theme, sx * 4.25, -19.3, { ry: 0 });
      Props.jizoStatue(g, theme, sx * 4.55, -15.0, 0.78, { ry: -sx * 0.3 });
    }

    /* ---------- 5. trees ---------- */
    const isWinter = theme.foliage === 'snow';
    const treeList = [
      // north behind gate
      [8.3, -16.4, 1.62], [-14.6, -18.6, 1.3], [12.9, -16.6, 1.28], [-6.9, -19.9, 1.02],
      [6.6, -19.8, 1.08], [-15.6, -22.4, 1.45], [14.4, -22.2, 1.45], [-19.6, -17.2, 1.4],
      [19.4, -17.6, 1.42], [-22.8, -23.6, 1.55], [22.6, -24.0, 1.55], [-4.0, -24.8, 0.98],
      [4.2, -25.0, 0.98], [-9.9, -24.6, 1.3], [10.0, -25.0, 1.32], [-27, -14.5, 1.5], [27, -14.0, 1.5],
      // east side
      [13.6, -7.4, 1.42], [21.8, -5.4, 1.5], [13.2, -10.8, 1.16], [23.6, 4.2, 1.5],
      [22.2, 10.2, 1.42], [13.4, 10.0, 1.12], [27.0, -9.5, 1.6], [25.5, 14.0, 1.5],
      // west side
      [-14.2, -7.4, 1.45], [-21.8, -3.6, 1.5], [-13.2, -10.8, 1.15], [-22.6, 9.6, 1.52],
      [-14.0, 11.2, 1.12], [-26.0, -9.0, 1.6], [-25.5, 13.5, 1.5], [-20.0, 15.0, 1.4],
      // south (rarely seen)
      [14.4, 17.0, 1.35], [-14.8, 17.4, 1.4], [0.2, 20.4, 1.5], [21.5, 18.5, 1.5], [-21.8, 19.0, 1.5],
      [8.4, 21.0, 1.3], [-8.2, 21.4, 1.3]
    ];
    treeList.forEach(([tx, tz, ts], i) => {
      Props.tree(g, theme, tx, tz, {
        scale: ts, seed: 31 + i * 7, ry: (i * 1.7) % TAU,
        pine: isWinter ? (i % 3 !== 1 && ts > 1.25) : false,
        style: isWinter ? (i === 0 || i === 2 || i === 3 ? 'pine' : (i % 2 ? 'plum' : 'pine')) : undefined,
        noShadow: true, outline: ts > 1.3
      });
    });

    /* ---------- 5b. distant hills & cloud puffs (portrait zoom-out backdrop) ---------- */
    this._buildDistant(g, theme);

    /* ---------- 6. bushes, rocks, lanterns, banners ---------- */
    const bushList = [
      [-4.75, -14.9, 0.85], [4.7, -15.1, 0.82], [-5.0, -17.6, 0.8], [5.1, -17.8, 0.82],
      [-5.6, -21.0, 0.9], [5.7, -21.2, 0.9], [-10.4, -14.8, 0.82], [10.6, -14.7, 0.8],
      [12.6, -3.4, 1.0], [12.8, 8.8, 0.85], [21.4, 7.4, 0.95], [12.4, 11.6, 0.8],
      [-12.6, -3.2, 1.0], [-12.4, 9.4, 0.85], [-21.2, 11.2, 0.95], [-12.2, 12.4, 0.8],
      [11.8, 15.2, 0.9], [-11.8, 15.4, 0.9], [18.8, -10.6, 0.9], [-19.2, -10.2, 0.9],
      [26.2, -2.2, 1.0], [-26.2, 1.6, 1.0]
    ];
    bushList.forEach(([bx, bz, bs], i) => Props.bush(g, theme, bx, bz, bs, { seed: 51 + i * 5, noShadow: true, outline: bs >= 0.9 }));

    const rockList = [
      [-6.1, -16.2, 0.5], [6.2, -17.6, 0.44], [-4.9, -15.6, 0.34], [4.9, -19.0, 0.36],
      [-12.6, -15.4, 0.5], [-10.2, -21.6, 0.55], [10.8, -21.8, 0.55], [17.4, -14.4, 0.5],
      [12.2, 0.0, 0.5], [21.2, 4.9, 0.52], [14.9, 6.4, 0.4], [-12.1, 6.2, 0.45],
      [-21.3, 2.2, 0.52], [-15.6, 8.4, 0.38], [12.3, -8.8, 0.55], [-12.4, -5.0, 0.5],
      [22.5, -1.8, 0.6], [-23.2, 4.8, 0.6], [18.6, -13.2, 0.62], [-19.4, -12.8, 0.58],
      [11.6, 13.4, 0.5], [-11.6, 13.6, 0.5]
    ];
    rockList.forEach(([rx, rz, rs], i) => Props.rock(g, theme, rx, rz, rs, { seed: 1 + (i % 5), noShadow: true, outline: true }));

    // exterior lanterns
    for (const [lx, lz, ls] of [[11.8, 6.2, 0.9], [21.6, -1.4, 0.88], [-12.0, 1.4, 0.9], [-20.8, 8.6, 0.88]]) {
      Props.stoneLantern(g, theme, lx, lz, ls, { ry: 0.3 });
    }
    // jizo statues
    Props.jizoStatue(g, theme, 13.2, 5.4, 0.82, { ry: -0.5 });
    Props.jizoStatue(g, theme, -13.4, 8.7, 0.8, { ry: 0.4 });
    Props.jizoStatue(g, theme, 17.8, 8.5, 0.78, { ry: 0.1 });

    // banners (nobori) flanking path and corners
    const bannerDefs = [
      [3.95, -14.25, 0.05, 0], [-3.95, -14.25, -0.05, 1],
      [11.5, -7.6, 0.28, 1], [-11.5, -7.6, -0.28, 0],
      [11.9, 8.6, -0.2, 0], [-11.9, 8.6, 0.2, 1],
      [11.4, 14.6, 0.0, 1], [-11.4, 14.6, 0.0, 0]
    ];
    bannerDefs.forEach(([bx, bz, ry, variant]) => Props.banner(g, theme, bx, bz, ry, { variant, waveList: this.waves, scale: 1.0 }));

    /* ---------- 7. instanced grass tufts ---------- */
    this._buildGrass(g, theme, rand, coarse);

    /* ---------- 8. arena floor ---------- */
    const floorSize = coarse ? 768 : 1280;
    const floorMat = mat(0xffffff, {
      map: TX.texFloor(theme, floorSize), bumpMap: TX.texFloorBump(theme), bumpScale: 0.6, rimStrength: 0, unique: false
    });
    const floor = add(g, new THREE.PlaneGeometry(19.4, 27.4), floorMat, 0, 0, 0, { rx: -Math.PI / 2, cast: false, outline: false });
    floor.receiveShadow = true;

    // dappled leaf shadows & warm sun pools (spring / autumn)
    if (!theme.flags.snow && !theme.flags.lava) {
      const dappleDefs = [[-6.0, 3.4, 6.2, 20], [5.8, -1.2, 6.8, 80], [0.0, 7.0, 5.0, 145], [-5.4, -6.6, 5.6, 250], [6.2, 6.6, 5.8, 300], [0.4, -6.0, 4.8, 190], [-6.4, 9.8, 4.4, 60], [6.8, -8.6, 4.6, 120]];
      dappleDefs.forEach(([dx, dz, size, rot], i) => {
        const m = new THREE.Mesh(G.plane(1, 1), cachedBasic('dapple:' + theme.id + ':' + (i % 3), () => new THREE.MeshBasicMaterial({
          map: TX.texDapple(i % 3), transparent: true, opacity: 0.46, depthWrite: false, color: theme.flags.autumn ? 0xffe4d4 : 0xffffff,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
        })));
        m.rotation.x = -Math.PI / 2; m.rotation.z = rot * Math.PI / 180;
        m.scale.set(size, size * 0.82, 1); m.position.set(dx, 0.04, dz); m.renderOrder = 2; m.userData.outline = false;
        g.add(m);
      });
      const sunDefs = [[-2.2, 5.6, 3.4], [3.0, -3.8, 3.8], [-4.4, -2.0, 2.8], [4.2, 8.4, 3.0]];
      sunDefs.forEach(([sx, sz, ss]) => {
        const m = new THREE.Mesh(G.plane(1, 1), cachedBasic('sunpool:' + theme.id, () => new THREE.MeshBasicMaterial({
          map: TX.texGlow(), color: hdr(0xfff0c4, 0.8), transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
        })));
        m.rotation.x = -Math.PI / 2; m.scale.set(ss, ss * 0.85, 1); m.position.set(sx, 0.05, sz); m.renderOrder = 3; m.userData.outline = false;
        g.add(m);
      });
    }

    /* ---------- 9. perimeter walls ---------- */
    this._buildWalls(g, theme);

    /* ---------- 10. north gate ---------- */
    this._buildGate(g, theme, stage);

    /* ---------- 11. braziers ---------- */
    const brazierPos = [[-3.15, -11.45, 0.84], [3.15, -11.45, 0.84], [-8.0, 11.5, 0.88], [8.0, 11.5, 0.88]];
    brazierPos.forEach(([bx, bz, bs], i) => {
      const br = Props.brazier(g, theme, bx, bz, bs, {});
      br.seed = i * 2.3 + 0.7;
      br.glow.userData.outline = false;
      if (br.glowCore) br.glowCore.userData.outline = false;
      this.braziers.push(br);
      // warm pool on the floor
      const fg = new THREE.Mesh(G.plane(1, 1), new THREE.MeshBasicMaterial({
        map: TX.texGlow(), color: hdr(0xff9440, 1.15), transparent: true, opacity: 0.26,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false
      }));
      fg.rotation.x = -Math.PI / 2; fg.scale.set(5.2, 5.2, 1); fg.position.set(bx, 0.055 + i * 0.002, bz);
      fg.userData.base = 0.26; fg.userData.outline = false; fg.renderOrder = 3;
      g.add(fg);
      this.floorGlows.push(fg);
    });

    /* ---------- 12. obstacles & pots from layout ---------- */
    const obstacles = [];
    layout.blocks.forEach(([x, z, hw, hd, kind], idx) => {
      let group, h = 1.6;
      if (kind === 'block') { group = Props.stoneBlock(g, theme, x, z, hw, hd, {}); h = 1.86; }
      else if (kind === 'tree') { group = Props.tree(g, theme, x, z, { scale: 0.98, seed: 90 + idx * 13, ry: idx * 1.3, pine: isWinter, style: isWinter ? (idx % 2 ? 'pine' : 'plum') : undefined }); h = 4.2; }
      else if (kind === 'rock') { group = Props.rock(g, theme, x, z, hw * 0.86, { seed: 1 + (idx % 5) }); h = hw * 1.15; }
      else { group = Props.crate(g, theme, x, z, hw, hd, { ry: 0 }); h = 1.78; }
      obstacles.push({ x, z, hw, hd, h, kind: 'solid', mesh: group, dead: false });
    });
    layout.pots.forEach(([x, z], idx) => {
      const group = Props.pot(g, theme, x, z, idx % 2, { ry: rand() * TAU });
      obstacles.push({ x, z, hw: 0.45, hd: 0.45, h: 1.05, kind: 'pot', mesh: group, hp: 3, dead: false });
    });

    /* ---------- 12b. merge static scene meshes by material (huge draw-call saver) ---------- */
    this.mergeStats = mergeStatic(g);

    /* ---------- 13. ambient particles ---------- */
    this.ambient = new AmbientParticles(this.scene, theme, { density: coarse ? 0.65 : 1 });
    this.ambientThemeId = theme.id;
    const moteCol = theme.flags.lava ? 0xff8a3e : theme.flags.snow ? 0xcfeaff : theme.flags.autumn ? 0xffc66a : 0xfff2a0;
    this.motes = new AmbientMotes(this.scene, moteCol, { density: coarse ? 0.6 : 1, count: theme.flags.lava ? 30 : 42, intensity: theme.flags.lava ? 1.7 : 1.35 });

    this.resetDoor();
    return { obstacles };
  }

  /* ---------------- instanced grass ---------------- */
  _buildGrass(g, theme, rand, coarse) {
    const maxN = coarse ? 170 : 300;
    const matG = mat(0xffffff, { map: TX.texGrassTuft(theme), alphaTest: 0.42, side: THREE.DoubleSide, soft: true, rimStrength: 0 });
    const dummy = new THREE.Object3D();
    const inst = new THREE.InstancedMesh(tuftGeometry(), matG, maxN + 26);
    let n = 0;
    let guard = 0;
    const ponds = [[16.4, 2.2, 5.2, 3.6], [-16.4, 4.8, 4.2, 3.0]];
    while (n < maxN && guard++ < 2400) {
      const x = (rand() * 2 - 1) * 27, z = -33 + rand() * 54;
      if (Math.abs(x) < 10.7 && z > -14.3 && z < 14.3) continue;
      if (Math.abs(x) < 2.6 && z < -13.2) continue;
      if (z < -23.4 && Math.abs(x) < 6.4) continue;
      if (x > -16.2 && x < -5.6 && z < -21.6) continue; // pagoda courtyard
      let inPond = false;
      for (const [px, pz, prx, prz] of ponds) { if (((x - px) / prx) ** 2 + ((z - pz) / prz) ** 2 < 1.05) { inPond = true; break; } }
      if (inPond) continue;
      const s = 0.75 + rand() * 1.05;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand() * TAU, 0);
      dummy.scale.set(s * 1.1, s * (0.85 + rand() * 0.45), s * 1.1);
      dummy.updateMatrix();
      inst.setMatrixAt(n++, dummy.matrix);
    }
    // small tufts along inner wall foot
    for (let i = 0; i < 26; i++) {
      const side = i % 4;
      let x, z;
      if (side === 0) { x = -8.72; z = -11.4 + rand() * 22.8; }
      else if (side === 1) { x = 8.72; z = -11.4 + rand() * 22.8; }
      else if (side === 2) { z = 12.2; x = -8.2 + rand() * 16.4; }
      else { z = -12.2; x = (rand() < 0.5 ? -1 : 1) * (2.3 + rand() * 5.8); }
      const s = 0.42 + rand() * 0.22;
      dummy.position.set(x, 0, z);
      dummy.rotation.set(0, rand() * TAU, 0);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      inst.setMatrixAt(n++, dummy.matrix);
    }
    inst.count = n;
    inst.instanceMatrix.needsUpdate = true;
    inst.castShadow = false; inst.receiveShadow = false; inst.frustumCulled = false;
    inst.userData.outline = false;
    g.add(inst);
  }

  /* ---------------- distant hills & soft clouds ---------------- */
  _buildDistant(g, theme) {
    const isLava = theme.flags.lava, isSnow = theme.flags.snow;
    const hillCols = isLava ? ['#3d2b40', '#4b3142', '#30243a'] : isSnow ? ['#b9cfe6', '#a3bddc', '#c9dbee'] : ['#7fa6c9', '#6d97bf', '#93b6d4'];
    const hillMats = hillCols.map((c) => mat(c, { soft: true, rimStrength: 0.12 }));
    const capMat = isLava ? mat('#6a3a3a', { soft: true, rimStrength: 0.12 }) : mat('#f4f9ff', { soft: true, rimStrength: 0.3 });
    const hills = [
      [-38, -39, 17, 12, 12], [-21, -42, 15, 10, 11], [-4, -44, 21, 15, 14], [15, -42, 16, 11, 12],
      [33, -39, 18, 13, 13], [47, -35, 15, 10, 11], [-52, -34, 14, 9, 10]
    ];
    hills.forEach(([x, z, w, h, d], i) => {
      add(g, G.cone(1, 1, 8), hillMats[i % 3], x, h * 0.5 - 0.6, z, { sx: w, sy: h, sz: d, ry: i * 0.9, cast: false, noShadow: true, outline: false, receive: false });
      add(g, G.cone(1, 1, 8), capMat, x, h * 0.85 - 0.6, z, { sx: w * 0.4, sy: h * 0.3, sz: d * 0.4, ry: i * 0.9, cast: false, noShadow: true, outline: false, receive: false });
    });
    if (!isLava) {
      const cloudMat = mat(isSnow ? '#f6faff' : '#fffaf0', { soft: true, rimStrength: 0.36 });
      const clouds = [[-27, 15, -41, 4.6], [4, 18, -44, 6.0], [30, 14, -40, 4.2], [-9, 13, -38, 3.4]];
      clouds.forEach(([cx, cy, cz, s]) => {
        const cg = new THREE.Group(); cg.position.set(cx, cy, cz); g.add(cg);
        [[0, 0, 0, s * 1.25, s * 0.6, s * 0.8], [-s * 0.95, -s * 0.14, 0.2, s * 0.8, s * 0.48, s * 0.66], [s * 1.0, -s * 0.1, -0.1, s * 0.88, s * 0.5, s * 0.7], [s * 0.3, s * 0.3, 0.1, s * 0.7, s * 0.48, s * 0.6]].forEach(([px, py, pz, rx, ry, rz]) => {
          add(cg, G.sphere(1, 12, 8), cloudMat, px, py, pz, { sx: rx, sy: ry, sz: rz, cast: false, noShadow: true, outline: false, receive: false });
        });
      });
    }
  }

  /* ---------------- walls ---------------- */
  _buildWalls(g, theme) {
    const C = theme.colors;
    const stoneM = mat(0xffffff, { map: TX.texStone(theme), rimStrength: 0.4 });
    const plasterM = mat(0xffffff, { map: TX.texPlaster(theme), rimStrength: 0.36 });
    const timberD = mat(C.timberDark, { rimStrength: 0.4 });
    const timber = mat(C.timber, { rimStrength: 0.42 });
    const roofM = mat(0xffffff, { map: TX.texRoof(theme), rimStrength: 0.46, spec: C.roofRidge, specStrength: 0.2, specPower: 18 });
    const ridgeM = mat(C.roofRidge, { rimStrength: 0.48 });
    const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.65, rimStrength: 0.5 });
    const snow = theme.flags.snow;

    // rot: 本地 +Z 指向房间内侧（西墙 +90°，东墙 -90°，南墙 180°，北墙 0°）
    const seg = (cx, cz, len, rot) => {
      const sg = new THREE.Group();
      sg.position.set(cx, 0, cz);
      sg.rotation.y = rot;
      g.add(sg);
      const L = len;
      // stone base
      add(sg, G.boxUV(L + 0.04, 0.56, 1.16, 0.42), stoneM, 0, 0.28, 0, { outline: true });
      add(sg, G.boxUV(L + 0.1, 0.1, 1.22, 0.42), mat(C.stoneB, { rimStrength: 0.36 }), 0, 0.58, 0, { outline: true });
      // plaster body
      add(sg, G.boxUV(L - 0.16, 0.92, 0.72, 0.62), plasterM, 0, 1.1, 0, { outline: true });
      // timber rails
      add(sg, G.box(L, 0.16, 0.86), timberD, 0, 0.68, 0, { outline: true });
      add(sg, G.box(L, 0.2, 0.86), timber, 0, 1.56, 0, { outline: true });
      // bays: posts + inner shoji windows + wainscot
      const bays = Math.max(2, Math.round(L / 3.0));
      const bayW = L / bays;
      for (let i = 0; i <= bays; i++) {
        const px = -L / 2 + i * bayW;
        add(sg, G.box(0.26, 1.04, 0.9), timber, px, 1.08, 0, { outline: true });
        add(sg, G.box(0.32, 0.07, 0.96), gold, px, 1.58, 0, { spec: 0xffffff, specStrength: 0.55 });
      }
      for (let i = 0; i < bays; i++) {
        const px = -L / 2 + (i + 0.5) * bayW;
        const inner = bayW - 0.3;
        // 内侧腰板（木裙板）
        add(sg, G.box(inner, 0.32, 0.07), timber, px, 0.85, 0.36, {});
        add(sg, G.box(inner, 0.055, 0.11), timberD, px, 1.02, 0.37, {});
        // 障子窗（暖光纸窗 + 木格）
        const ww = Math.min(inner - 0.22, 1.28);
        add(sg, G.box(ww + 0.16, 0.62, 0.07), timberD, px, 1.3, 0.365, {});
        add(sg, G.box(ww, 0.5, 0.035), basicHDR(C.lantern, 0.78), px, 1.3, 0.4, { cast: false, receive: false, outline: false });
        add(sg, G.box(0.045, 0.5, 0.045), timberD, px, 1.3, 0.42, {});
        add(sg, G.box(ww, 0.045, 0.045), timberD, px, 1.3, 0.42, {});
        for (const s of [-1, 1]) add(sg, G.box(0.04, 0.5, 0.045), timberD, px + s * ww * 0.3, 1.3, 0.42, {});
      }
      // tiled roof cap
      const roofH = 0.6, roofD = 1.4;
      add(sg, roofPrismGeo(L + 0.34, roofD, roofH), roofM, 0, 1.66, 0, { outline: true });
      add(sg, G.box(L + 0.5, 0.17, 0.3), ridgeM, 0, 1.66 + roofH + 0.02, 0, { outline: true });
      for (const sx of [-1, 1]) add(sg, G.box(0.24, 0.32, 0.4), gold, sx * (L + 0.5) / 2, 1.66 + roofH + 0.05, 0, { spec: 0xffffff, specStrength: 0.65, outline: true });
      // inner eave trim
      add(sg, G.box(L, 0.12, 0.14), timberD, 0, 1.63, 0.68, {});
      if (snow) add(sg, roofPrismGeo(L + 0.3, roofD * 0.78, roofH * 0.82), mat(0xf6fafe, { soft: true, rimStrength: 0.5 }), 0, 1.69, 0, { outline: false });
      addOutlines(sg, { scale: 1.032, minRadius: 0.34 });
    };

    seg(-9.5, 0, 26.0, Math.PI / 2);
    seg(9.5, 0, 26.0, -Math.PI / 2);
    seg(0, 13.0, 18.0, Math.PI);
    seg(-5.72, -13.0, 7.56, 0);
    seg(5.72, -13.0, 7.56, 0);

    // corner lantern towers (compact two-tier turrets)
    for (const [cx, cz] of [[-9.5, -13.0], [9.5, -13.0], [-9.5, 13.0], [9.5, 13.0]]) {
      const tg = new THREE.Group(); tg.position.set(cx, 0, cz); g.add(tg);
      add(tg, G.boxUV(1.66, 1.0, 1.66, 0.44), stoneM, 0, 0.5, 0, { outline: true });
      add(tg, G.boxUV(1.78, 0.12, 1.78, 0.44), mat(C.stoneB, { rimStrength: 0.36 }), 0, 1.06, 0, { outline: true });
      add(tg, G.box(1.06, 0.84, 1.06), plasterM, 0, 1.54, 0, { outline: true });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(tg, G.box(0.2, 0.88, 0.2), timber, sx * 0.48, 1.54, sz * 0.48, { outline: true });
      add(tg, G.box(1.14, 0.14, 1.14), timberD, 0, 1.98, 0, { outline: true });
      for (const [dx, dz, ry] of [[0, 0.55, 0], [0, -0.55, Math.PI], [0.55, 0, Math.PI / 2], [-0.55, 0, -Math.PI / 2]]) {
        add(tg, G.box(0.28, 0.3, 0.04), basicHDR(C.lantern, 1.25), dx, 1.58, dz, { ry, cast: false, receive: false, outline: false });
      }
      // tier 1 roof
      add(tg, G.cone(1, 1, 4), roofM, 0, 2.36, 0, { ry: Math.PI / 4, sx: 2.42 * 0.7071, sy: 0.68, sz: 2.42 * 0.7071, outline: true });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(tg, G.cone(0.06, 0.3, 6), ridgeM, sx * 1.08, 2.14, sz * 1.08, { rz: -sx * 0.85, rx: sz * 0.85, outline: true });
      add(tg, G.box(1.9, 0.12, 0.18), ridgeM, 0, 2.72, 0, { outline: true });
      add(tg, G.box(0.18, 0.12, 1.9), ridgeM, 0, 2.72, 0, { outline: true });
      // upper lantern story
      add(tg, G.box(0.56, 0.44, 0.56), plasterM, 0, 2.96, 0, { outline: true });
      add(tg, G.box(0.64, 0.09, 0.64), timberD, 0, 3.2, 0, { outline: true });
      for (const [dx, dz, ry] of [[0, 0.29, 0], [0.29, 0, Math.PI / 2], [-0.29, 0, -Math.PI / 2], [0, -0.29, Math.PI]]) {
        add(tg, G.box(0.18, 0.22, 0.03), basicHDR(C.lantern, 1.7), dx, 2.96, dz, { ry, cast: false, receive: false, outline: false });
      }
      add(tg, G.cone(1, 1, 4), roofM, 0, 3.56, 0, { ry: Math.PI / 4, sx: 1.42 * 0.7071, sy: 0.48, sz: 1.42 * 0.7071, outline: true });
      if (snow) add(tg, G.cone(1, 1, 4), mat(0xf6fafe, { soft: true, rimStrength: 0.5 }), 0, 3.64, 0, { ry: Math.PI / 4, sx: 1.32 * 0.7071, sy: 0.36, sz: 1.32 * 0.7071, outline: false });
      add(tg, G.sphere(0.12, 10, 8), gold, 0, 3.9, 0, { outline: true, spec: 0xffffff, specStrength: 0.7 });
      add(tg, G.cone(0.07, 0.28, 8), gold, 0, 4.1, 0, {});
      addOutlines(tg, { scale: 1.035, minRadius: 0.3 });
    }
  }

  /* ---------------- north gate ---------------- */
  _buildGate(g, theme, stage) {
    const C = theme.colors;
    const accent = mat(C.accent, { rimStrength: 0.52, spec: 0xffd9c0, specStrength: 0.28 });
    const accentD = mat(C.accentDark, { rimStrength: 0.45 });
    const timberD = mat(C.timberDark, { rimStrength: 0.42 });
    const stoneM = mat(0xffffff, { map: TX.texStone(theme), rimStrength: 0.4 });
    const gold = mat(C.gold, { spec: 0xffffff, specStrength: 0.7, rimStrength: 0.55 });
    const roofM = mat(0xffffff, { map: TX.texRoof(theme), rimStrength: 0.44, spec: C.roofRidge, specStrength: 0.18 });
    const ridgeM = mat(C.roofRidge, { rimStrength: 0.48 });

    const gg = new THREE.Group(); gg.position.set(0, 0, -13.0); gg.scale.set(0.92, 0.88, 0.92); g.add(gg);
    // stone steps threshold
    add(gg, G.boxUV(3.5, 0.14, 1.5, 0.5), stoneM, 0, 0.07, 0.1, { outline: true });
    for (const s of [-1, 1]) {
      add(gg, G.boxUV(0.9, 0.42, 0.9, 0.5), stoneM, s * 1.85, 0.21, 0, { outline: true });
      add(gg, G.cyl(0.3, 0.35, 3.86, 16), accent, s * 1.85, 2.35, 0, { outline: true, spec: 0xffd9c0, specStrength: 0.22 });
      add(gg, G.cyl(0.37, 0.39, 0.24, 16), timberD, s * 1.85, 0.54, 0, { outline: true });
      add(gg, G.torus(0.33, 0.05, 8, 20), gold, s * 1.85, 1.18, 0, { rx: Math.PI / 2 });
      add(gg, G.torus(0.32, 0.05, 8, 20), gold, s * 1.85, 3.5, 0, { rx: Math.PI / 2 });
    }
    // lower tie beam + wedges
    add(gg, G.box(5.05, 0.32, 0.5), accent, 0, 3.92, 0, { outline: true, spec: 0xffd9c0, specStrength: 0.2 });
    for (const s of [-1, 1]) add(gg, G.box(0.2, 0.44, 0.62), timberD, s * 1.85, 3.92, 0, { outline: true });
    // upper curved lintel (kasagi)
    add(gg, G.box(5.3, 0.36, 0.66), timberD, 0, 4.52, 0, { outline: true });
    for (const s of [-1, 1]) add(gg, G.box(1.35, 0.36, 0.66), timberD, s * 3.12, 4.66, 0, { rz: s * 0.2, outline: true });
    // tiled cap roof
    add(gg, roofPrismGeo(6.5, 1.56, 0.52), roofM, 0, 4.76, 0, { outline: true });
    add(gg, G.box(6.3, 0.17, 0.3), ridgeM, 0, 5.34, 0, { outline: true });
    for (const s of [-1, 1]) add(gg, G.box(0.24, 0.34, 0.42), gold, s * 3.22, 5.4, 0, { spec: 0xffffff, specStrength: 0.7 });
    if (theme.flags.snow) add(gg, roofPrismGeo(6.36, 1.2, 0.42), mat(0xf6fafe, { soft: true, rimStrength: 0.5 }), 0, 4.8, 0, { outline: false });
    // plaque
    add(gg, G.box(0.98, 1.12, 0.1), gold, 0, 3.48, 0.42, { spec: 0xffffff, specStrength: 0.7 });
    add(gg, G.box(0.78, 0.92, 0.13), mat(0x2c2231, { rimStrength: 0.3 }), 0, 3.48, 0.44, {});
    add(gg, G.torus(0.19, 0.045, 8, 18), gold, 0, 3.52, 0.52, { spec: 0xffffff, specStrength: 0.8 });
    for (let k = 0; k < 4; k++) add(gg, G.box(0.045, 0.22, 0.04), gold, 0, 3.7, 0.52, { rz: k * Math.PI / 4, spec: 0xffffff, specStrength: 0.7 });
    add(gg, G.sphere(0.06, 8, 6), basicHDR(C.lantern, 1.8), 0, 3.52, 0.54, { cast: false, receive: false, outline: false });

    // shimenawa rope + shide papers
    const ropePts = [[-1.6, 3.68, 0.46], [-0.95, 3.47, 0.47], [-0.35, 3.38, 0.47], [0.35, 3.38, 0.47], [0.95, 3.47, 0.47], [1.6, 3.68, 0.46]].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 26, 0.075, 7, false);
    add(gg, rope, mat(0xe6ca92, { rimStrength: 0.42, soft: true }), 0, 0, 0, { outline: true });
    for (let i = 0; i < 5; i++) {
      const px = -1.0 + i * 0.5, py = 3.36 + Math.abs(px) * 0.16;
      const sh = new THREE.Group(); sh.position.set(px, py, 0.5); gg.add(sh);
      const pm = mat(0xfffbf0, { emissive: 0x998f7a, emissiveIntensity: 0.35, rimStrength: 0.3 });
      add(sh, G.box(0.15, 0.14, 0.025), pm, 0.05, -0.06, 0, { rz: 0.0 });
      add(sh, G.box(0.15, 0.14, 0.025), pm, -0.04, -0.19, 0, {});
      add(sh, G.box(0.15, 0.14, 0.025), pm, 0.07, -0.32, 0, {});
    }

    // hanging paper lanterns (sway)
    const lanterns = [];
    const lanternCol = C.lantern;
    for (const s of [-1, 1]) {
      const lg = new THREE.Group(); lg.position.set(s * 1.42, 3.82, 0.48); lg.userData.noMerge = true; gg.add(lg);
      add(lg, G.cyl(0.022, 0.022, 0.86, 6), timberD, 0, -0.42, 0, { cast: false });
      add(lg, G.cyl(0.17, 0.21, 0.1, 12), timberD, 0, -0.9, 0, { outline: true });
      const paper = add(lg, G.sphere(0.3, 16, 12), mat(0xfff1d4, { unique: true, emissive: lanternCol, emissiveIntensity: 1.5, rimStrength: 0.45, soft: true }), 0, -1.2, 0, { sy: 1.25, outline: true });
      paper.userData.noFlash = true;
      for (const yy of [-1.06, -1.2, -1.34]) add(lg, G.torus(0.285 - Math.abs(yy + 1.2) * 0.16, 0.014, 5, 18), mat(C.accentDark, { rimStrength: 0.3 }), 0, yy, 0, { rx: Math.PI / 2, cast: false });
      add(lg, G.cyl(0.16, 0.13, 0.09, 12), timberD, 0, -1.5, 0, { outline: true });
      add(lg, G.cyl(0.025, 0.045, 0.28, 6), accentD, 0, -1.68, 0, { outline: true });
      add(lg, G.sphere(0.055, 8, 6), gold, 0, -1.84, 0, { outline: true });
      const gs = glowSprite(lg, lanternCol, 2.7, 0.6, 0, -1.2, 0.05, 1.3);
      this.pulseSprites.push({ sprite: gs, base: 0.58, phase: s * 1.3, speed: 2.2, amp: 0.08 });
      lanterns.push({ group: lg, phase: s * 0.9 });
    }

    // ---------------- barrier / exit FX ----------------
    const sealTex = TX.texSeal();
    const sealMat = new THREE.ShaderMaterial({
      vertexShader: SEAL_VERT, fragmentShader: SEAL_FRAG,
      uniforms: { uTex: { value: sealTex }, uTime: { value: 0 }, uOpacity: { value: 0.95 }, uColorA: { value: new THREE.Color(0xff7a55) }, uColorB: { value: new THREE.Color(0xffd98a) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const barrier = new THREE.Mesh(new THREE.PlaneGeometry(3.36, 3.36), sealMat);
    barrier.position.set(0, 1.62, 0.16); barrier.renderOrder = 11;
    gg.add(barrier);
    // ground seal
    const sealGroundMat = sealMat.clone();
    sealGroundMat.uniforms.uTex.value = sealTex;
    sealGroundMat.uniforms.uColorA.value.set(0xff6a4a); sealGroundMat.uniforms.uColorB.value.set(0xffcf7a);
    sealGroundMat.uniforms.uOpacity.value = 0.55;
    const sealGround = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), sealGroundMat);
    sealGround.rotation.x = -Math.PI / 2; sealGround.position.set(0, 0.085, 1.5); sealGround.renderOrder = 6;
    gg.add(sealGround);
    // ground glow decals
    const mkGlow = (color, size, z, op) => {
      const m = new THREE.Mesh(G.plane(1, 1), new THREE.MeshBasicMaterial({ map: TX.texGlow(), color: hdr(color, 1.3), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.rotation.x = -Math.PI / 2; m.scale.set(size, size * 0.8, 1); m.position.set(0, 0.06, z); m.userData.base = op; m.renderOrder = 4;
      gg.add(m); return m;
    };
    const lockedGround = mkGlow(0xff5a44, 5.4, 1.2, 0.3);
    const openGround = mkGlow(0xffd27a, 6.0, 1.1, 0.0);
    // light beam (crossed planes) when open
    const beamMat = new THREE.MeshBasicMaterial({ map: TX.texBeam(), color: hdr(0xffdf9a, 1.5), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    const beam = new THREE.Group(); beam.position.set(0, 2.35, 0.1); gg.add(beam);
    for (let i = 0; i < 2; i++) {
      const p = new THREE.Mesh(G.plane(2.7, 4.6), beamMat);
      p.rotation.y = i * Math.PI / 2;
      beam.add(p);
    }
    beam.visible = false;
    // golden exit chevrons
    const arrowGroup = new THREE.Group(); arrowGroup.position.set(0, 3.4, 0.55); arrowGroup.userData.noMerge = true; gg.add(arrowGroup);
    const chevMat = basicHDR(0xffdf8a, 2.6);
    for (let i = 0; i < 3; i++) {
      const ch = new THREE.Group(); ch.position.y = i * 0.62;
      for (const s of [-1, 1]) {
        const b = new THREE.Mesh(G.box(0.52, 0.15, 0.09), chevMat);
        b.position.x = s * 0.24; b.rotation.z = -s * 0.62; ch.add(b);
      }
      arrowGroup.add(ch);
    }
    const arrowGlow = glowSprite(arrowGroup, 0xffcf66, 2.6, 0.58, 0, 0.6, 0, 1.3);
    arrowGroup.visible = false;

    this.door = {
      group: gg, barrier, sealMat, sealGround, sealGroundMat, lockedGround, openGround, beam, beamMat,
      arrowGroup, arrowGlow, lanterns, open: false, barrierBaseZ: 0.16
    };
    addOutlines(gg, { scale: 1.035, minRadius: 0.3 });
    // remove outlines accidentally added to additive / basic helpers
    gg.traverse((o) => { if (o.isMesh && o.userData.isOutline) { /* keep frame outlines */ } });
  }

  /* ---------------- door state ---------------- */
  resetDoor() {
    const d = this.door; if (!d) return;
    d.open = false;
    d.barrier.visible = true;
    d.sealMat.uniforms.uOpacity.value = 0.95;
    d.sealGround.visible = true;
    d.lockedGround.material.opacity = d.lockedGround.userData.base;
    d.openGround.material.opacity = 0;
    d.beam.visible = false;
    d.arrowGroup.visible = false;
  }

  openDoor() {
    const d = this.door; if (!d || d.open) return;
    d.open = true;
    d.barrier.visible = false;
    d.sealGround.visible = false;
    d.lockedGround.visible = false;
    d.openGround.material.opacity = 0.55;
    d.beam.visible = true;
    d.arrowGroup.visible = true;
  }

  /* ---------------- per-frame ambient animation ---------------- */
  update(time, dt, fx, projScale) {
    if (this.ambient) this.ambient.update(time, projScale);
    if (this.motes) this.motes.update(time, projScale);
    if (this.scene.fog) {
      // gentle breathing fog far plane
      this.scene.fog.far = (this.theme && this.theme.fog ? this.theme.fog[1] : 84) + projScale * 0;
    }
    for (const u of this.waves) u.value = time;
    for (const w of this.waters) {
      w.phase = (w.phase ?? (this.waters.indexOf(w) * 1.7));
      w.waterTex.offset.x = Math.sin(time * 0.21 + w.phase) * 0.011;
      w.waterTex.offset.y = Math.cos(time * 0.17 + w.phase) * 0.008;
      w.rimTex.offset.x = Math.sin(time * 0.33 + w.phase * 2) * 0.02;
      w.rimTex.offset.y = Math.cos(time * 0.27 + w.phase) * 0.014;
    }
    for (const p of this.pulseSprites) {
      p.sprite.material.opacity = p.base + Math.sin(time * p.speed + p.phase) * p.amp;
    }
    // braziers
    this._emberAcc += dt * (this.scene ? 9 * this.braziers.length : 0);
    for (const b of this.braziers) {
      b.flames.forEach((f, i) => {
        const s = 1 + Math.sin(time * 11 + i * 2.1 + b.seed) * 0.13 + Math.sin(time * 23 + i * 1.3 + b.seed) * 0.05;
        f.scale.set(s, 1 + Math.sin(time * 13 + i * 1.7 + b.seed) * 0.2 + Math.sin(time * 29 + i + b.seed) * 0.06, s);
        if (i > 0) f.rotation.y = time * (i % 2 ? 1.8 : -2.1);
      });
      const p = 0.76 + Math.sin(time * 9 + b.seed) * 0.12 + Math.sin(time * 17.3 + b.seed) * 0.06;
      b.glow.material.opacity = 0.62 * p;
      b.glow.scale.setScalar(3.35 * (0.92 + 0.12 * p));
      if (b.glowCore) b.glowCore.material.opacity = 0.7 + 0.2 * Math.sin(time * 14 + b.seed);
      if (b.flameSprites) b.flameSprites.forEach((sp, i) => {
        const w = i === 0 ? 1.55 : 0.86, h = i === 0 ? 2.2 : 1.26;
        sp.scale.set(w * (1 + Math.sin(time * 9 + i * 2 + b.seed) * 0.07), h * (1 + Math.sin(time * 12.5 + i + b.seed) * 0.14), 1);
        sp.material.rotation = Math.sin(time * 2.6 + i + b.seed) * 0.09;
      });
    }
    for (const fg of this.floorGlows) {
      fg.material.opacity = fg.userData.base * (0.84 + 0.18 * Math.sin(time * 9.7 + fg.position.x * 1.7));
    }
    if (fx) {
      while (this._emberAcc >= 1) {
        this._emberAcc -= 1;
        const b = this.braziers[Math.floor(Math.random() * this.braziers.length)];
        if (!b) break;
        fx.glowDot(0xff9a44, b.worldPos.x + (Math.random() - 0.5) * 0.4, b.worldPos.y + Math.random() * 0.4, b.worldPos.z + (Math.random() - 0.5) * 0.4,
          (Math.random() - 0.5) * 0.7, 1.3 + Math.random() * 1.8, (Math.random() - 0.5) * 0.7,
          0.10 + Math.random() * 0.1, 0.03, 0.7 + Math.random() * 0.7, 2.1, -0.5, 0.3);
      }
    }
    // gate
    const d = this.door;
    if (d) {
      d.sealMat.uniforms.uTime.value = time;
      d.sealGroundMat.uniforms.uTime.value = time;
      for (const l of d.lanterns) l.group.rotation.z = Math.sin(time * 1.55 + l.phase) * 0.06;
      if (d.open) {
        d.arrowGroup.position.y = 3.35 + Math.sin(time * 4.2) * 0.2;
        d.arrowGroup.rotation.y = Math.sin(time * 1.4) * 0.3;
        d.openGround.material.opacity = 0.5 + Math.sin(time * 5) * 0.14;
        d.beamMat.opacity = 0.36 + Math.sin(time * 4.6) * 0.09;
        d.beam.rotation.y = time * 0.35;
        d.arrowGlow.material.opacity = 0.5 + Math.sin(time * 5.2) * 0.1;
      } else {
        d.lockedGround.material.opacity = d.lockedGround.userData.base * (0.72 + 0.28 * Math.sin(time * 3.1));
        d.sealMat.uniforms.uOpacity.value = 0.88 + Math.sin(time * 3.1) * 0.1;
        const s = 1 + Math.sin(time * 3.1) * 0.02;
        d.barrier.scale.set(s, s, 1);
        d.barrier.position.z = d.barrierBaseZ + Math.sin(time * 1.6) * 0.03;
      }
    }
  }
}
