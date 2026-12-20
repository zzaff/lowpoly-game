/* ============================================================
   fx.js — 战斗特效（HDR 发光粒子 / 碎片 / 冲击波 / 闪电 / 光晕）
   与氛围粒子系统（樱瓣 / 枫叶 / 落雪 / 火星，GPU 动画）
   ============================================================ */
import * as THREE from 'three';
import { G, basicHDR, hdr } from './art.js';
import { texParticle } from './textures.js';
import { makeRand, TAU } from './utils.js';

/* ============================================================
   战斗特效池
   ============================================================ */
const GLOW_VERT = /* glsl */`
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;
uniform float uProj;
void main() {
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp( aSize * uProj / max( 0.1, -mv.z ), 1.0, 220.0 );
  vColor = aColor;
  vAlpha = aAlpha;
}`;
const GLOW_FRAG = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length( p ) * 2.0;
  if ( d > 1.0 ) discard;
  float core = smoothstep( 0.38, 0.0, d );
  float halo = smoothstep( 1.0, 0.1, d );
  float a = ( halo * halo * 0.55 + core * 0.9 ) * vAlpha;
  gl_FragColor = vec4( vColor * ( 0.7 + core * 0.8 ), a );
}`;

const RING_FRAG = /* glsl */`
varying vec2 vUv;
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  float d = length( vUv - 0.5 ) * 2.0;
  if ( d > 1.0 ) discard;
  float ring = smoothstep( 0.62, 0.84, d ) * smoothstep( 1.0, 0.88, d );
  float ring2 = smoothstep( 0.42, 0.56, d ) * smoothstep( 0.68, 0.56, d ) * 0.35;
  float fill = smoothstep( 1.0, 0.1, d ) * 0.16;
  float a = ( ring + ring2 + fill ) * uOpacity;
  gl_FragColor = vec4( uColor, a );
}`;
const RING_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

const BOLT_FRAG = /* glsl */`
varying vec2 vUv;
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  float v = abs( vUv.y - 0.5 ) * 2.0;
  float core = smoothstep( 1.0, 0.0, v );
  float a = ( core * core + smoothstep( 0.35, 0.0, v ) ) * uOpacity;
  gl_FragColor = vec4( uColor * ( 0.8 + core ), a );
}`;
const BOLT_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;

function asColor(c) {
  return c && c.isColor ? c : new THREE.Color(c);
}

export class FX {
  constructor(scene) {
    this.scene = scene;
    this.projScale = 1500;

    /* ---------- glow points ---------- */
    this.gmax = 520;
    this.glow = [];
    const gGeo = new THREE.BufferGeometry();
    this.gPos = new Float32Array(this.gmax * 3);
    this.gCol = new Float32Array(this.gmax * 3);
    this.gSize = new Float32Array(this.gmax);
    this.gAlpha = new Float32Array(this.gmax);
    for (let i = 0; i < this.gmax; i++) { this.glow.push({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 0, g: 0, drag: 0, r: 1, gc: 1, b: 1, a: 1 }); }
    gGeo.setAttribute('position', new THREE.BufferAttribute(this.gPos, 3).setUsage(THREE.DynamicDrawUsage));
    gGeo.setAttribute('aColor', new THREE.BufferAttribute(this.gCol, 3).setUsage(THREE.DynamicDrawUsage));
    gGeo.setAttribute('aSize', new THREE.BufferAttribute(this.gSize, 1).setUsage(THREE.DynamicDrawUsage));
    gGeo.setAttribute('aAlpha', new THREE.BufferAttribute(this.gAlpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.glowGeo = gGeo;
    this.glowMat = new THREE.ShaderMaterial({
      vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG,
      uniforms: { uProj: { value: this.projScale } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.glowPoints = new THREE.Points(gGeo, this.glowMat);
    this.glowPoints.frustumCulled = false;
    this.glowPoints.renderOrder = 15;
    scene.add(this.glowPoints);
    this.gCursor = 0;

    /* ---------- shards (instanced) ---------- */
    this.smax = 180;
    const shardGeo = new THREE.IcosahedronGeometry(0.5, 0);
    this.shardMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.shards = new THREE.InstancedMesh(shardGeo, this.shardMat, this.smax);
    this.shards.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shards.frustumCulled = false;
    this.shards.castShadow = false;
    this.shardData = [];
    const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
    const col = new THREE.Color(1, 1, 1);
    for (let i = 0; i < this.smax; i++) {
      this.shardData.push({ life: 0, max: 1, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, s: 0.1, floor: 0.07 });
      this.shards.setMatrixAt(i, zeroM);
      this.shards.setColorAt(i, col);
    }
    this.shards.instanceMatrix.needsUpdate = true;
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
    scene.add(this.shards);
    this.sCursor = 0;
    this._dummy = new THREE.Object3D();
    this._col = new THREE.Color();

    /* ---------- rings ---------- */
    this.rings = [];
    this.ringPool = [];
    const ringMat = new THREE.ShaderMaterial({
      vertexShader: RING_VERT, fragmentShader: RING_FRAG,
      uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    this._ringMatProto = ringMat;

    /* ---------- lightning bolts ---------- */
    this.bolts = [];
    this.bmaxPts = 18;
    this.boltPool = [];
  }

  _getRingMesh() {
    let r = this.ringPool.pop();
    if (!r) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this._ringMatProto.clone());
      m.frustumCulled = false; m.renderOrder = 12; m.rotation.x = -Math.PI / 2;
      m.position.y = 0.07;
      this.scene.add(m);
      r = { mesh: m };
    }
    r.mesh.visible = true;
    return r;
  }

  /**
   * 通用爆发特效
   * opts: { additive:true, shards:true|false|number, grav:0, up:1, spread:1, hdr:1.9, sizeMul:1, ring:false }
   */
  burst(x, y, z, color, count = 10, speed = 4, life = 0.5, size = 0.13, opts = {}) {
    const c = asColor(color);
    const hdrMul = opts.hdr ?? 2.0;
    const nSpark = opts.sparks !== undefined ? opts.sparks : count;
    for (let i = 0; i < nSpark; i++) {
      const a = Math.random() * TAU, s = (0.25 + Math.random() * 0.85) * speed;
      const up = (opts.up ?? 1) * (1.2 + Math.random() * 3.6);
      const vl = life * (0.6 + Math.random() * 0.8);
      this.glowDot(c, x + (Math.random() - 0.5) * 0.2, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.2,
        Math.cos(a) * s * (opts.spread ?? 1), up, Math.sin(a) * s * (opts.spread ?? 1),
        size * (0.75 + Math.random() * 0.8) * (opts.sizeMul ?? 1), size * 0.25 * (opts.sizeMul ?? 1), vl, hdrMul, opts.grav ?? 7.5, 1.8);
    }
    const nShard = opts.shards !== undefined ? opts.shards : (opts.soft ? 0 : Math.ceil(count * 0.55));
    if (nShard > 0) {
      const shardCol = opts.shardColor ?? color;
      for (let i = 0; i < nShard; i++) {
        const a = Math.random() * TAU, s = (0.3 + Math.random() * 0.9) * speed;
        this.shard(shardCol, x, y, z, Math.cos(a) * s, (1.5 + Math.random() * 4.2) * (opts.up ?? 1), Math.sin(a) * s,
          size * (0.55 + Math.random() * 0.7), life * (0.8 + Math.random() * 0.7));
      }
      // cap concurrent shards to bound cost
      if (nShard > 24) { /* fine */ }
    }
  }

  glowDot(color, x, y, z, vx, vy, vz, size, sizeEnd, life, hdrMul = 1.8, grav = 0, drag = 0) {
    const i = this.gCursor; this.gCursor = (this.gCursor + 1) % this.gmax;
    const p = this.glow[i];
    const c = color && color.isColor ? color : this._col.set(color);
    p.life = p.max = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.s0 = size; p.s1 = sizeEnd; p.g = grav; p.drag = drag; p.a = 1;
    p.r = c.r * hdrMul; p.gc = c.g * hdrMul; p.b = c.b * hdrMul;
  }

  shard(color, x, y, z, vx, vy, vz, size, life) {
    const i = this.sCursor; this.sCursor = (this.sCursor + 1) % this.smax;
    const p = this.shardData[i];
    p.life = p.max = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    p.rx = Math.random() * 6; p.ry = Math.random() * 6; p.rz = Math.random() * 6;
    p.wx = (Math.random() - 0.5) * 16; p.wy = (Math.random() - 0.5) * 16; p.wz = (Math.random() - 0.5) * 16;
    p.s = size; p.floor = 0.05;
    this._col.set(color);
    this.shards.setColorAt(i, this._col);
    if (this.shards.instanceColor) this.shards.instanceColor.needsUpdate = true;
  }

  /** 扩散冲击波环（平面贴地） */
  ring(x, z, color, maxR = 2.4, life = 0.4) {
    const r = this._getRingMesh();
    r.mesh.position.set(x, 0.075, z);
    r.mesh.visible = true;
    r.mesh.material.uniforms.uColor.value.copy(asColor(color)).multiplyScalar(1.9);
    r.life = r.max = life; r.maxR = maxR;
    this.rings.push(r);
  }

  /** 垂直光环（升级/复活） */
  pillar(x, z, color, radius = 1.2, life = 0.8) {
    for (let i = 0; i < 3; i++) {
      this.glowDot(color, x + (Math.random() - 0.5) * radius, 0.2, z + (Math.random() - 0.5) * radius,
        (Math.random() - 0.5) * 0.4, 2.2 + Math.random() * 1.6, (Math.random() - 0.5) * 0.4,
        0.4 + Math.random() * 0.3, 0.05, life * (0.7 + Math.random() * 0.5), 1.7, -1.4, 0.2);
    }
    this.ring(x, z, color, radius * 2.2, life * 0.75);
  }

  /** 闪电链（屏幕朝向折线带） */
  lightning(ax, ay, az, bx, by, bz, color = 0xc9a8ff, life = 0.24) {
    let b = this.boltPool.pop();
    if (!b) {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(this.bmaxPts * 2 * 3);
      const uv = new Float32Array(this.bmaxPts * 2 * 2);
      const idx = [];
      for (let i = 0; i < this.bmaxPts; i++) {
        idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        const t = i / (this.bmaxPts - 1);
        uv[i * 4] = t; uv[i * 4 + 1] = 0; uv[i * 4 + 2] = t; uv[i * 4 + 3] = 1;
      }
      idx.length = (this.bmaxPts - 1) * 6;
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      const mat = new THREE.ShaderMaterial({
        vertexShader: BOLT_VERT, fragmentShader: BOLT_FRAG,
        uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uOpacity: { value: 1 } },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.frustumCulled = false; mesh.renderOrder = 14;
      this.scene.add(mesh);
      b = { mesh };
    }
    const m = b.mesh;
    m.visible = true;
    m.material.uniforms.uColor.value.copy(asColor(color)).multiplyScalar(2.4);
    m.material.uniforms.uOpacity.value = 1;
    b.a = [ax, ay, az]; b.b = [bx, by, bz]; b.life = b.max = life; b.seed = Math.random() * 100;
    this.bolts.push(b);
  }

  _buildBolt(b, camera) {
    const [ax, ay, az] = b.a, [bx, by, bz] = b.b;
    const N = this.bmaxPts;
    const pos = b.mesh.geometry.attributes.position;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    const len = Math.hypot(dx, dy, dz) || 1;
    // camera right & view dir
    const e = camera.matrixWorld.elements;
    const rx = e[0], ry = e[1], rz = e[2];
    const nx = dx / len, ny = dy / len, nz = dz / len;
    // width vector perpendicular to both path & view
    let wx = ny * rz - nz * ry, wy = nz * rx - nx * rz, wz = nx * ry - ny * rx;
    const wl = Math.hypot(wx, wy, wz) || 1; wx /= wl; wy /= wl; wz /= wl;
    const amp = Math.min(0.34, 0.07 * len + 0.08);
    const s = b.seed;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const env = Math.sin(t * Math.PI);
      const j1 = Math.sin(t * 19.3 + s) * 0.6 + Math.sin(t * 43.1 + s * 2.3) * 0.4;
      const j2 = Math.sin(t * 31.7 + s * 1.7) * 0.6 + Math.sin(t * 53.3 + s * 0.7) * 0.4;
      const off = env * amp * j1;
      const cx = ax + dx * t + rx * off + wx * 0;
      const cy = ay + dy * t + ry * off;
      const cz = az + dz * t + rz * off;
      const w = 0.05 + 0.075 * env;
      pos.setXYZ(i * 2, cx - wx * w, cy - wy * w, cz - wz * w);
      pos.setXYZ(i * 2 + 1, cx + wx * w, cy + wy * w, cz + wz * w);
    }
    pos.needsUpdate = true;
  }

  update(dt, camera) {
    /* glow particles */
    const gp = this.glow;
    for (let i = 0; i < this.gmax; i++) {
      const p = gp[i];
      if (p.life <= 0) { this.gAlpha[i] = 0; this.gSize[i] = 0; continue; }
      p.life -= dt;
      if (p.life <= 0) { this.gAlpha[i] = 0; this.gSize[i] = 0; continue; }
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy -= p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.06 && p.g > 0) { p.y = 0.06; p.vy *= -0.4; p.vx *= 0.7; p.vz *= 0.7; }
      const t = 1 - p.life / p.max;
      const sz = p.s0 + (p.s1 - p.s0) * t;
      const fade = Math.min(1, p.life / (p.max * 0.55));
      this.gPos[i * 3] = p.x; this.gPos[i * 3 + 1] = p.y; this.gPos[i * 3 + 2] = p.z;
      this.gCol[i * 3] = p.r; this.gCol[i * 3 + 1] = p.gc; this.gCol[i * 3 + 2] = p.b;
      this.gSize[i] = sz; this.gAlpha[i] = fade * (0.65 + 0.35 * fade);
    }
    this.glowGeo.attributes.position.needsUpdate = true;
    this.glowGeo.attributes.aColor.needsUpdate = true;
    this.glowGeo.attributes.aSize.needsUpdate = true;
    this.glowGeo.attributes.aAlpha.needsUpdate = true;

    /* shards */
    const sd = this.shardData, dummy = this._dummy;
    let dirty = false;
    for (let i = 0; i < this.smax; i++) {
      const p = sd[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      dirty = true;
      if (p.life <= 0) { dummy.position.set(0, -99, 0); dummy.scale.setScalar(0); dummy.updateMatrix(); this.shards.setMatrixAt(i, dummy.matrix); continue; }
      p.vy -= 13 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.38; p.vx *= 0.62; p.vz *= 0.62; p.wx *= 0.6; p.wy *= 0.6; p.wz *= 0.6; }
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
      const t = p.life / p.max;
      const sc = p.s * (0.35 + 0.65 * Math.min(1, t * 1.6));
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.set(sc, sc * 0.85, sc * 0.8);
      dummy.updateMatrix();
      this.shards.setMatrixAt(i, dummy.matrix);
    }
    if (dirty) this.shards.instanceMatrix.needsUpdate = true;

    /* rings */
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life -= dt;
      const t = clamp01(1 - r.life / r.max);
      const e = 1 - Math.pow(1 - t, 2.2);
      const s = 0.35 + e * r.maxR;
      r.mesh.scale.set(s, s, 1);
      r.mesh.material.uniforms.uOpacity.value = Math.pow(1 - t, 1.3) * 0.95;
      r.mesh.rotation.z = t * 0.6;
      if (r.life <= 0) {
        r.mesh.visible = false; this.ringPool.push(r); this.rings.splice(i, 1);
      }
    }

    /* lightning */
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.life -= dt;
      if (b.life <= 0) { b.mesh.visible = false; this.boltPool.push(b); this.bolts.splice(i, 1); continue; }
      this._buildBolt(b, camera);
      b.mesh.material.uniforms.uOpacity.value = clamp01(b.life / b.max) * (0.65 + 0.35 * Math.random());
    }
  }

  setViewport(height, camera) {
    this.projScale = height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
    this.glowMat.uniforms.uProj.value = this.projScale;
  }
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }

/* ============================================================
   微光粒子（萤火 / 灵光尘埃）：加法混合的漂浮光点
   ============================================================ */
const MOTE_VERT = /* glsl */`
attribute vec3 aRnd;
uniform float uTime;
uniform float uProj;
varying float vTw;
void main() {
  vec3 p = position;
  p.x += sin( uTime * 0.34 + aRnd.x * 6.283 + p.z * 0.3 ) * 1.7;
  p.z += cos( uTime * 0.27 + aRnd.y * 6.283 + p.x * 0.2 ) * 1.4;
  p.y += sin( uTime * 0.55 + aRnd.z * 6.283 ) * 0.55;
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp( ( 0.2 + aRnd.z * 0.22 ) * uProj / max( 0.1, -mv.z ), 1.0, 42.0 );
  vTw = 0.3 + 0.7 * pow( 0.5 + 0.5 * sin( uTime * ( 1.1 + aRnd.y * 1.8 ) + aRnd.x * 21.0 ), 2.0 );
}`;
const MOTE_FRAG = /* glsl */`
uniform vec3 uColor;
varying float vTw;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float d = length( p ) * 2.0;
  if ( d > 1.0 ) discard;
  float a = smoothstep( 1.0, 0.0, d );
  gl_FragColor = vec4( uColor * ( 0.55 + vTw * 1.7 ), a * a * vTw );
}`;
export class AmbientMotes {
  constructor(scene, color, opts = {}) {
    this.scene = scene;
    const count = Math.round((opts.count ?? 40) * (opts.density ?? 1));
    const rand = makeRand(opts.seed ?? 77);
    const pos = new Float32Array(count * 3), rnd = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() * 2 - 1) * 15;
      pos[i * 3 + 1] = 0.5 + rand() * 6.5;
      pos[i * 3 + 2] = -19 + rand() * 31;
      rnd[i * 3] = rand(); rnd[i * 3 + 1] = rand(); rnd[i * 3 + 2] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, -3), 60);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: MOTE_VERT, fragmentShader: MOTE_FRAG,
      uniforms: { uTime: { value: 0 }, uProj: { value: 1500 }, uColor: { value: hdr(color, opts.intensity ?? 1.5) } },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 13;
    scene.add(this.points);
  }
  update(time, projScale) {
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uProj.value = projScale;
  }
  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}

/* ============================================================
   氛围粒子（GPU 顶点动画 + 点精灵贴图）
   ============================================================ */
const AMBIENT_VERT = /* glsl */`
attribute vec3 aColor;
attribute vec4 aRnd; // x phase, y speed, z size, w tumble
uniform float uTime;
uniform float uFall;
uniform float uSway;
uniform float uProj;
uniform float uMinY;
uniform float uRange;
uniform float uSpin;
varying vec3 vColor;
varying float vAlpha;
varying float vRot;
varying float vTumble;
void main() {
  vec3 p = position;
  float sp = aRnd.y;
  float ph = aRnd.x;
  // vertical wrap: fall > 0 means downward; embers (uFall<0) rise
  float yy = mod( p.y + uTime * sp * uFall, uRange );
  p.y = uMinY + yy;
  p.x += sin( uTime * 0.62 + ph * 6.283 + p.z * 0.18 ) * uSway * ( 0.35 + sp * 0.9 );
  p.z += cos( uTime * 0.5 + ph * 9.13 + p.x * 0.14 ) * uSway * ( 0.3 + sp * 0.8 );
  vec4 mv = modelViewMatrix * vec4( p, 1.0 );
  gl_Position = projectionMatrix * mv;
  float dist = max( 0.1, -mv.z );
  gl_PointSize = clamp( aRnd.z * uProj / dist, 1.0, 96.0 );
  vColor = aColor;
  float twinkle = 0.72 + 0.28 * sin( uTime * ( 1.4 + sp * 1.4 ) + ph * 20.0 );
  vAlpha = twinkle;
  vRot = uTime * ( 0.6 + aRnd.w * 1.6 ) * uSpin + ph * 6.283;
  vTumble = cos( uTime * ( 1.1 + aRnd.w * 2.0 ) + ph * 12.0 );
}`;
const AMBIENT_FRAG = /* glsl */`
uniform sampler2D uTex;
uniform float uOpacity;
uniform float uAdditive;
varying vec3 vColor;
varying float vAlpha;
varying float vRot;
varying float vTumble;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  // 2D rotation + fake 3D tumble squash
  float c = cos( vRot ), s = sin( vRot );
  uv = vec2( uv.x * c - uv.y * s, uv.x * s + uv.y * c );
  uv.x *= mix( 0.35, 1.0, abs( vTumble ) );
  uv += 0.5;
  if ( uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ) discard;
  vec4 t = texture2D( uTex, uv );
  vec3 col = uAdditive > 0.5 ? t.rgb * vColor * 1.9 : t.rgb * vColor;
  float a = t.a * uOpacity * vAlpha;
  if ( a < 0.01 ) discard;
  gl_FragColor = vec4( col, a );
}`;

export class AmbientParticles {
  constructor(scene, theme, opts = {}) {
    this.scene = scene;
    const P = theme.particles;
    const count = Math.round(P.count * (opts.density ?? 1));
    const rand = makeRand(1000 + theme.id.length * 77);
    const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), rnd = new Float32Array(count * 4);
    const cols = P.colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() * 2 - 1) * 22;
      pos[i * 3 + 1] = rand() * 16;
      pos[i * 3 + 2] = -30 + rand() * 52;
      const c = cols[Math.floor(rand() * cols.length)];
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      rnd[i * 4] = rand();
      rnd[i * 4 + 1] = 0.55 + rand() * 0.9;
      rnd[i * 4 + 2] = P.size * (0.65 + rand() * 0.8);
      rnd[i * 4 + 3] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5, 0), 200);
    const isEmber = P.type === 'ember';
    const isSnow = P.type === 'snow';
    this.mat = new THREE.ShaderMaterial({
      vertexShader: AMBIENT_VERT, fragmentShader: AMBIENT_FRAG,
      uniforms: {
        uTime: { value: 0 }, uTex: { value: texParticle(P.type) },
        uFall: { value: P.fall * (isEmber ? 2.1 : 1.7) }, uSway: { value: isEmber ? 0.7 : (isSnow ? 1.5 : 2.1) },
        uProj: { value: 1500 }, uMinY: { value: isEmber ? 0.3 : 0.1 }, uRange: { value: 16 },
        uSpin: { value: isEmber ? 0 : (isSnow ? 0.35 : 1) },
        uOpacity: { value: isEmber ? 0.95 : (isSnow ? 0.9 : 0.92) },
        uAdditive: { value: isEmber ? 1 : 0 }
      },
      transparent: true, depthWrite: false,
      blending: isEmber ? THREE.AdditiveBlending : THREE.NormalBlending
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = isEmber ? 14 : 8;
    scene.add(this.points);
    this.count = count;
  }
  update(time, projScale) {
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uProj.value = projScale;
  }
  dispose() {
    this.scene.remove(this.points);
    this.points.geometry.dispose();
    this.mat.dispose();
  }
}
