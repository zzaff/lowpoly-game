import * as THREE from 'three';
import { THEMES, BOSS_NAMES } from './themes.js';
import { ROOM, LAYOUTS, World } from './world.js';
import { FX } from './fx.js';
import { PostFX } from './postfx.js';
import { G, mat, hdr, basicHDR, addOutlines, blobShadow, glowSprite, setFlashGroup, disposeObject } from './art.js';
import { buildHero, buildEnemyMesh } from './models.js';
import { setMaxAnisotropy, texReticle, texGlow } from './textures.js';

/* ============================================================
   弓箭骑士 Archero — 日式动漫风 · 和风神社庭院
   核心规则: 移动时不攻击, 站定自动瞄准射箭; 清房 -> 升级三选一 -> 推门进下一房
   渲染: 赛璐璐卡通着色 + 边缘光 + HDR 多级 Bloom + ACES 调色
   ============================================================ */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const dist2d = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * clamp(t, 0, 1);
}

/* ---------------- profile (局外存档) ---------------- */
const PROFILE_KEY = 'lowpoly-archero-profile-v1';
const defaultProfile = () => ({
  coins: 0, gems: 10,
  atkLv: 0, hpLv: 0, spdLv: 0,
  unlockedStage: 1, bestStage: 1,
  totalKills: 0, totalRuns: 0,
  sound: true
});
let profile = defaultProfile();
try {
  const raw = JSON.parse(localStorage.getItem(PROFILE_KEY) || 'null');
  if (raw && typeof raw === 'object') profile = { ...defaultProfile(), ...raw };
} catch (e) { /* ignore */ }
function saveProfile() {
  try { localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); } catch (e) { /* ignore */ }
}

/* ---------------- audio (procedural) ---------------- */
const AudioSys = {
  ctx: null, lastShoot: 0, lastCoin: 0,
  ensure() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type = 'sine', vol = 0.12, slideTo = null, delay = 0) {
    if (!profile.sound || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  },
  noise(dur, vol = 0.15, freq = 1200, delay = 0) {
    if (!profile.sound || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filter = this.ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(t0);
  },
  shoot() { const n = performance.now(); if (n - this.lastShoot < 70) return; this.lastShoot = n; this.tone(720, 0.09, 'sawtooth', 0.05, 180); },
  hit() { this.noise(0.07, 0.10, 2200); },
  enemyDie() { this.tone(340, 0.16, 'square', 0.07, 60); this.noise(0.12, 0.10, 900); },
  coin() { const n = performance.now(); if (n - this.lastCoin < 60) return; this.lastCoin = n; this.tone(1180, 0.08, 'sine', 0.06, 1760); },
  hurt() { this.tone(150, 0.18, 'sawtooth', 0.14, 70); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.16, 'triangle', 0.10, null, i * 0.07)); },
  pick() { this.tone(880, 0.10, 'triangle', 0.10, 1320); },
  door() { this.tone(440, 0.25, 'triangle', 0.10, 880); },
  explosion() { this.noise(0.35, 0.22, 500); this.tone(90, 0.3, 'sine', 0.18, 40); },
  fanfare() { [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.11, null, i * 0.11)); },
  die() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.12, null, i * 0.13)); }
};

/* ---------------- three setup ---------------- */
const container = $('#game');
const isCoarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
const DPR_CAP = isCoarse ? 1.5 : 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
container.appendChild(renderer.domElement);
setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc9e4f2);
scene.fog = new THREE.Fog(0xc9e4f2, 34, 84);
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 220);
camera.position.set(0, 24, 16);

const postfx = new PostFX(renderer, { levels: isCoarse ? 4 : 5, bloomScale: 0.5, msaa: isCoarse ? 2 : 4 });
const world = new World(scene, renderer);
if (isCoarse) world.setShadowRes(1024);
const fx = new FX(scene);

const _bufSize = new THREE.Vector2();
let projScale = 1500;
function refreshViewportMetrics() {
  renderer.getDrawingBufferSize(_bufSize);
  postfx.setSize(_bufSize.x, _bufSize.y);
  projScale = _bufSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)));
  fx.setViewport(_bufSize.y, camera);
}
refreshViewportMetrics();

/* ---------------- target reticle ---------------- */
const targetMarker = new THREE.Group();
const reticleMat = new THREE.MeshBasicMaterial({
  map: texReticle(), color: hdr(0xffd76a, 1.9), transparent: true, opacity: 0.95,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
});
const reticleMesh = new THREE.Mesh(G.plane(1, 1), reticleMat);
reticleMesh.rotation.x = -Math.PI / 2;
reticleMesh.scale.set(1.75, 1.75, 1);
targetMarker.add(reticleMesh);
const reticleGlow = new THREE.Mesh(G.plane(1, 1), new THREE.MeshBasicMaterial({
  map: texGlow(), color: hdr(0xffb347, 1.0), transparent: true, opacity: 0.38,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false
}));
reticleGlow.rotation.x = -Math.PI / 2;
reticleGlow.scale.set(2.9, 2.9, 1);
targetMarker.add(reticleGlow);
targetMarker.position.set(0, 0.075, 0);
targetMarker.visible = false;
scene.add(targetMarker);


/* ---------------- state ---------------- */
let state = 'menu'; // menu | playing | paused | levelup | dead | clear
let run = null;
let stats = null;
let enemies = [];
let arrows = [];
let enemyShots = [];
let pickups = [];
let particles = [];
let rings = [];
let obstacles = [];
let flames = [];
let doorBarrier = null, doorGlow = null, doorArrow = null; // 兼容占位（门特效由 world.js 管理）
let doorOpen = false;
let boss = null;
let transitionT = 0;
let time = 0;
let hurtFlash = 0;
let pendingLevelUps = 0;
let demoSlimes = [];

const player = {
  group: new THREE.Group(),
  inner: new THREE.Group(),
  parts: {},
  pos: new THREE.Vector3(0, 0, 10),
  vel: new THREE.Vector3(),
  facing: Math.PI,
  radius: 0.55,
  fireCd: 0,
  invulnT: 0,
  moving: false,
  walkPhase: 0,
  hp: 100,
  shield: 0
};
player.group.add(player.inner);
scene.add(player.group);

/* ---------------- abilities ---------------- */
const ABILITIES = [
  { id: 'dmg', name: '强化箭矢', ico: '⚔', desc: '箭矢伤害 +18%', rarity: 'common', max: 5 },
  { id: 'atkspd', name: '快速连射', ico: '≫', desc: '攻击速度 +14%', rarity: 'common', max: 5 },
  { id: 'hp', name: '生命强化', ico: '♥', desc: '最大生命 +20，并回复 20', rarity: 'common', max: 4 },
  { id: 'speed', name: '疾风步伐', ico: '➤', desc: '移动速度 +7%', rarity: 'common', max: 3 },
  { id: 'arrowspeed', name: '破空箭速', ico: '»', desc: '箭矢飞行速度 +15%，更易命中', rarity: 'common', max: 3 },
  { id: 'crit', name: '弱点洞悉', ico: '◎', desc: '暴击率 +7%', rarity: 'common', max: 4 },
  { id: 'critdmg', name: '致命一击', ico: '✦', desc: '暴击伤害 +25%', rarity: 'rare', max: 3, weight: 4 },
  { id: 'fan', name: '多重箭矢', ico: '⋔', desc: '额外射出一支箭（扇形散开）', rarity: 'rare', max: 3, weight: 4 },
  { id: 'side', name: '侧翼箭', ico: '⇤', desc: '向左右两侧各射出一支箭', rarity: 'rare', max: 2, weight: 4 },
  { id: 'pierce', name: '穿透箭', ico: '↯', desc: '箭矢可额外穿透 1 个敌人', rarity: 'rare', max: 3, weight: 4 },
  { id: 'bounce', name: '反弹箭', ico: '⤵', desc: '命中后自动弹射到附近敌人', rarity: 'rare', max: 3, weight: 4 },
  { id: 'back', name: '后方箭', ico: '⇥', desc: '向身后射出一支箭，背后也有防备', rarity: 'common', max: 2 },
  { id: 'fire', name: '火焰箭', ico: '♨', desc: '命中点燃敌人，持续灼烧 3 秒', rarity: 'rare', max: 2, weight: 4 },
  { id: 'ice', name: '寒冰箭', ico: '❄', desc: '命中使敌人减速 40%，持续 2 秒', rarity: 'rare', max: 2, weight: 4 },
  { id: 'lightning', name: '闪电链', ico: '⚡', desc: '命中时电弧跳向附近另一个敌人', rarity: 'epic', max: 2, weight: 2 },
  { id: 'blast', name: '爆炸箭', ico: '✹', desc: '命中时小范围爆炸，周围敌人受伤', rarity: 'epic', max: 3, weight: 2 },
  { id: 'lifesteal', name: '生命虹吸', ico: '♦', desc: '造成伤害的 3% 转化为生命', rarity: 'epic', max: 2, weight: 2 },
  { id: 'defense', name: '厚重护甲', ico: '⛨', desc: '受到的伤害 -8%（可叠加）', rarity: 'common', max: 3 },
  { id: 'shield', name: '能量护盾', ico: '◉', desc: '每间房开始时抵挡一次伤害', rarity: 'rare', max: 2, weight: 4 },
  { id: 'heal', name: '治疗药剂', ico: '✚', desc: '立即回复 40% 最大生命', rarity: 'common', max: 99, weight: 3, consumable: true }
];
const abilityById = Object.fromEntries(ABILITIES.map((a) => [a.id, a]));

function computeStats() {
  const ab = (id) => (run ? run.abilities[id] || 0 : 0);
  return {
    maxHp: 100 + profile.hpLv * 15 + ab('hp') * 20,
    damage: (12 + profile.atkLv * 2) * (1 + 0.18 * ab('dmg')),
    fireInterval: 0.52 * Math.pow(0.88, ab('atkspd')),
    arrowSpeed: (17 + profile.atkLv * 0.3) * (1 + 0.15 * ab('arrowspeed')),
    moveSpeed: (6.3 + profile.spdLv * 0.28) * (1 + 0.07 * ab('speed')),
    critChance: 0.05 + 0.07 * ab('crit'),
    critDamage: 1.8 + 0.25 * ab('critdmg'),
    fan: ab('fan'), side: ab('side'), back: ab('back'),
    pierce: ab('pierce'), bounce: ab('bounce'), blast: ab('blast'),
    fire: ab('fire'), ice: ab('ice'), lightning: ab('lightning'),
    lifesteal: 0.03 * ab('lifesteal'),
    defense: Math.min(0.5, 0.08 * ab('defense')),
    shieldOnRoom: ab('shield')
  };
}

function newRun(stage) {
  return {
    stage,
    room: 1,
    level: 1,
    xp: 0,
    xpNext: 6,
    abilities: {},
    coinsEarned: 0,
    gemsEarned: 0,
    kills: 0,
    revived: false,
    clearedRooms: 0
  };
}

/* ---------------- hero model ---------------- */
buildHero(player.inner);
blobShadow(player.group, 0.68, 0.032, 0.46);


/* ---------------- enemy models ---------------- */
const ENEMY_DEFS = {
  slime: { hp: 30, speed: 2.1, dmg: 12, radius: 0.55, xp: 2, coins: [1, 2] },
  bat: { hp: 18, speed: 3.7, dmg: 8, radius: 0.45, xp: 2, coins: [1, 2] },
  spider: { hp: 26, speed: 3.0, dmg: 10, radius: 0.55, xp: 3, coins: [1, 3] },
  skeleton: { hp: 36, speed: 1.9, dmg: 10, radius: 0.52, xp: 3, coins: [2, 3] },
  plant: { hp: 44, speed: 0, dmg: 9, radius: 0.66, xp: 3, coins: [2, 4] },
  mage: { hp: 46, speed: 1.7, dmg: 9, radius: 0.55, xp: 4, coins: [2, 4] },
  brute: { hp: 150, speed: 1.35, dmg: 22, radius: 0.92, xp: 8, coins: [5, 9] },
  boss: { hp: 500, speed: 1.7, dmg: 20, radius: 1.55, xp: 20, coins: [30, 50] }
};

/* ---------------- room building (delegated to world.js) ---------------- */
let currentTheme = THEMES[0];
let roomBuiltStage = 1;

function buildRoom(stage, room, opts = {}) {
  const theme = THEMES[(stage - 1) % THEMES.length];
  currentTheme = theme;
  roomBuiltStage = stage;
  postfx.setTheme(theme);
  const layout = LAYOUTS[(stage + room) % LAYOUTS.length];
  const built = world.buildRoom(theme, stage, room, layout, { coarse: isCoarse, demo: !!opts.demo });
  obstacles = built.obstacles;
  flames = [];
  doorOpen = false;

  // reset actors & hero
  clearActors();
  player.pos.set(0, 0, ROOM.hz - 2.2);
  player.group.position.copy(player.pos);
  player.facing = Math.PI;
  player.group.rotation.y = player.facing;
  player.vel.set(0, 0, 0);
  player.fireCd = 0.2;
  player.invulnT = 0;
  player.inner.visible = true;
  if (run && stats) player.shield = stats.shieldOnRoom;

  if (!opts.demo) {
    spawnRoomEnemies(stage, room);
  } else {
    demoSlimes = [];
    player.pos.set(0, 0, 8.4);
    player.facing = 0.32;
    player.group.position.copy(player.pos);
    player.group.rotation.y = player.facing;
    [[-3.4, -2.2, 'slime'], [3.9, -4.2, 'bat'], [-4.4, 2.6, 'slime'], [4.6, 2.2, 'slime']].forEach(([x, z, t], i) => {
      const e = spawnEnemy(t, x, z, stage, { demo: true, variant: i });
      demoSlimes.push(e);
    });
  }
  updateRoomDots();
}

function clearActors() {
  for (const e of enemies) {
    scene.remove(e.group); disposeObject(e.group);
    if (e.aimMesh) { scene.remove(e.aimMesh); disposeObject(e.aimMesh); }
  }
  enemies = [];
  boss = null;
  for (const a of arrows) scene.remove(a.mesh);
  arrows = [];
  for (const s of enemyShots) scene.remove(s.mesh);
  enemyShots = [];
  for (const p of pickups) { scene.remove(p.mesh); disposeObject(p.mesh); }
  pickups = [];
  targetMarker.visible = false;
}

/* ---------------- collisions ---------------- */
function collideCircle(pos, r) {
  // bounds (door gap allows exit when open)
  const inDoorLane = doorOpen && Math.abs(pos.x) < 1.35;
  pos.x = clamp(pos.x, -ROOM.hx + r, ROOM.hx - r);
  const zMin = inDoorLane ? -ROOM.hz - 2.5 : -ROOM.hz + r;
  pos.z = clamp(pos.z, zMin, ROOM.hz - r);
  for (const o of obstacles) {
    if (o.dead) continue;
    const cx = clamp(pos.x, o.x - o.hw, o.x + o.hw);
    const cz = clamp(pos.z, o.z - o.hd, o.z + o.hd);
    let dx = pos.x - cx, dz = pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2);
        pos.x = cx + (dx / d) * r;
        pos.z = cz + (dz / d) * r;
      } else {
        // centre inside: push along smallest penetration
        const left = pos.x - (o.x - o.hw), right = (o.x + o.hw) - pos.x;
        const top = pos.z - (o.z - o.hd), bot = (o.z + o.hd) - pos.z;
        const m = Math.min(left, right, top, bot);
        if (m === left) pos.x = o.x - o.hw - r;
        else if (m === right) pos.x = o.x + o.hw + r;
        else if (m === top) pos.z = o.z - o.hd - r;
        else pos.z = o.z + o.hd + r;
      }
    }
  }
}

function segHitsObstacle(ax, az, bx, bz) {
  for (const o of obstacles) {
    if (o.dead) continue;
    const minx = o.x - o.hw - 0.08, maxx = o.x + o.hw + 0.08;
    const minz = o.z - o.hd - 0.08, maxz = o.z + o.hd + 0.08;
    // segment-AABB slab test
    const dx = bx - ax, dz = bz - az;
    let tmin = 0, tmax = 1;
    if (Math.abs(dx) < 1e-9) { if (ax < minx || ax > maxx) continue; }
    else {
      let t1 = (minx - ax) / dx, t2 = (maxx - ax) / dx;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (Math.abs(dz) < 1e-9) { if (az < minz || az > maxz) continue; }
    else {
      let t1 = (minz - az) / dz, t2 = (maxz - az) / dz;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }
    if (tmax > 0.02 && tmin < 0.98) return true;
  }
  return false;
}
function hasLOS(ax, az, bx, bz) { return !segHitsObstacle(ax, az, bx, bz); }

/* ---------------- fx (pooled FX in fx.js) ---------------- */
const floaterPool = [];
function initFloaters() {
  const layer = $('#damage-layer');
  for (let i = 0; i < 40; i++) {
    const el = document.createElement('div');
    el.className = 'dmg hidden';
    layer.appendChild(el);
    floaterPool.push({ el, pos: new THREE.Vector3(), life: 0, vy: 1.7 });
  }
}
initFloaters();
function spawnFloater(x, y, z, text, cls = '') {
  const f = floaterPool.find((p) => p.life <= 0) || floaterPool[0];
  f.pos.set(x + rand(-0.25, 0.25), y, z + rand(-0.25, 0.25));
  f.life = 0.9; f.vy = cls === 'crit' ? 2.0 : 1.5;
  f.el.textContent = text;
  f.el.className = 'dmg ' + cls;
  f.el.style.animation = 'none';
  void f.el.offsetWidth;
  f.el.style.animation = '';
}

/** 爆发粒子：HDR 火花(泛光) + 实体碎片 */
function burst(x, y, z, color, count = 10, speed = 4, life = 0.5, size = 0.13, opts = {}) {
  fx.burst(x, y, z, color, count, speed, life, size, opts);
}
function spawnRing(x, z, color, maxR = 2.4, life = 0.4) {
  fx.ring(x, z, color, maxR, life);
}
function updateFx(dt) {
  const v = new THREE.Vector3();
  for (const f of floaterPool) {
    if (f.life <= 0) { f.el.classList.add('hidden'); continue; }
    f.life -= dt;
    f.pos.y += dt * f.vy;
    v.copy(f.pos).project(camera);
    if (v.z > 1) { f.el.classList.add('hidden'); continue; }
    f.el.classList.remove('hidden');
    f.el.style.left = ((v.x * 0.5 + 0.5) * window.innerWidth) + 'px';
    f.el.style.top = ((-v.y * 0.5 + 0.5) * window.innerHeight) + 'px';
    f.el.style.opacity = clamp(f.life / 0.42, 0, 1);
  }
}

/* ---------------- pickups ---------------- */
const pickupGeo = {
  coin: new THREE.CylinderGeometry(0.22, 0.22, 0.065, 20),
  coinRim: new THREE.TorusGeometry(0.205, 0.03, 8, 24),
  gem: new THREE.OctahedronGeometry(0.3, 0),
  xp: new THREE.SphereGeometry(0.15, 14, 10),
  heartA: new THREE.SphereGeometry(0.24, 14, 10),
  heartB: new THREE.ConeGeometry(0.36, 0.52, 14)
};
const pickupMat = {
  coin: mat(0xffcf4a, { emissive: 0xcc7a10, emissiveIntensity: 0.85, spec: 0xffffff, specStrength: 1.0, specPower: 22, rim: 0xffeeaa, rimStrength: 0.6 }),
  coinRim: mat(0xfff0a8, { emissive: 0xdd9a20, emissiveIntensity: 0.9, spec: 0xffffff, specStrength: 1.0 }),
  gem: mat(0x6fe0ff, { emissive: 0x2290d0, emissiveIntensity: 1.25, spec: 0xffffff, specStrength: 1.3, specPower: 18, rim: 0xffffff, rimStrength: 0.85, transparent: true, opacity: 0.96 }),
  xp: mat(0x7fe88f, { emissive: 0x2fae5f, emissiveIntensity: 1.35, rim: 0xeaffea, rimStrength: 0.8 }),
  heart: mat(0xff5d7a, { emissive: 0xb0204a, emissiveIntensity: 0.95, spec: 0xffffff, specStrength: 0.8, rim: 0xffd0da, rimStrength: 0.65 })
};
function spawnPickup(kind, x, z, amount = 1) {
  const g = new THREE.Group();
  let y = 0.58;
  if (kind === 'coin') {
    const m = new THREE.Mesh(pickupGeo.coin, pickupMat.coin);
    m.rotation.x = Math.PI / 2; g.add(m);
    const r = new THREE.Mesh(pickupGeo.coinRim, pickupMat.coinRim); g.add(r);
    const d = new THREE.Mesh(pickupGeo.gem, pickupMat.coinRim); d.scale.set(0.42, 0.42, 0.22); d.position.z = 0.045; g.add(d);
    glowSprite(g, 0xffd35a, 1.15, 0.34, 0, 0, 0, 1.1);
    y = 0.55;
  } else if (kind === 'gem') {
    const m = new THREE.Mesh(pickupGeo.gem, pickupMat.gem); m.scale.set(1, 1.25, 1); g.add(m);
    glowSprite(g, 0x6fb8ff, 1.5, 0.42, 0, 0, 0, 1.15);
    y = 0.66;
  } else if (kind === 'xp') {
    const m = new THREE.Mesh(pickupGeo.xp, pickupMat.xp); g.add(m);
    glowSprite(g, 0x6fe08a, 1.1, 0.45, 0, 0, 0, 1.1);
    y = 0.52;
  } else if (kind === 'heart') {
    const a = new THREE.Mesh(pickupGeo.heartA, pickupMat.heart); a.position.set(-0.135, 0.1, 0); g.add(a);
    const b = new THREE.Mesh(pickupGeo.heartA, pickupMat.heart); b.position.set(0.135, 0.1, 0); g.add(b);
    const c = new THREE.Mesh(pickupGeo.heartB, pickupMat.heart); c.position.set(0, -0.16, 0); c.rotation.x = Math.PI; g.add(c);
    glowSprite(g, 0xff6f8f, 1.6, 0.4, 0, 0, 0, 1.1);
    y = 0.72;
  }
  g.position.set(x, y, z);
  scene.add(g);
  pickups.push({
    kind, mesh: g, amount,
    vel: new THREE.Vector3(rand(-1.6, 1.6), 0, rand(-1.6, 1.6)),
    t: rand(10), baseY: y, age: 0
  });
}

function spawnLoot(x, z, coinCount, xpCount, heartChance = 0.12) {
  for (let i = 0; i < coinCount; i++) spawnPickup('coin', x + rand(-0.5, 0.5), z + rand(-0.5, 0.5), 1);
  for (let i = 0; i < xpCount; i++) spawnPickup('xp', x + rand(-0.5, 0.5), z + rand(-0.5, 0.5), 1);
  if (Math.random() < heartChance) spawnPickup('heart', x, z, 22);
}

/* ---------------- enemies ---------------- */
function spawnEnemy(type, x, z, stage, opts = {}) {
  const def = ENEMY_DEFS[type];
  const hpScale = (1 + (stage - 1) * 0.34) * (1 + ((run ? run.room : 1) - 1) * 0.09);
  const { root, inner, parts } = buildEnemyMesh(type, { theme: currentTheme, variant: opts.variant ?? randi(0, 3) });
  root.position.set(x, 0, z);
  scene.add(root);
  // spawn portal ring
  spawnRing(x, z, 0x9b7bd4, def.radius * 2.2, 0.5);
  const e = {
    type, def, group: root, inner, parts,
    pos: root.position,
    hp: Math.round(def.hp * hpScale * (type === 'boss' ? (1 + (stage - 1) * 0.5) : 1)),
    maxHp: 0,
    radius: def.radius,
    speed: def.speed * rand(0.9, 1.1),
    dmg: def.dmg * (1 + (stage - 1) * 0.10),
    facing: rand(Math.PI * 2),
    t: rand(10),
    shootCd: rand(1.2, 2.4),
    aimT: 0, aiming: false,
    contactCd: 0,
    spawnT: 0.45,
    flashT: 0,
    burnT: 0, burnDps: 0,
    slowT: 0,
    stateT: 0, mode: 'chase',
    dashDir: null,
    slamCd: rand(1, 2),
    vel: new THREE.Vector3(),
    dead: false,
    demo: !!opts.demo,
    phase: 0, phaseT: 3
  };
  e.maxHp = e.hp;
  if (type === 'boss') { boss = e; }
  // aim line for shooters
  if (['skeleton', 'plant', 'mage'].includes(type)) {
    const aimMat = new THREE.MeshBasicMaterial({ color: hdr(0xff5a48, 2.0), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const aim = new THREE.Mesh(aimGeoShared, aimMat);
    aim.visible = false;
    scene.add(aim);
    e.aimMesh = aim;
  }
  enemies.push(e);
  return e;
}

function spawnRoomEnemies(stage, room) {
  if (room === 5) {
    const b = spawnEnemy('boss', 0, -6, stage);
    const names = BOSS_NAMES[(stage - 1) % BOSS_NAMES.length];
    $('#boss-name').textContent = names;
    announce('⚔ BOSS ⚔');
    AudioSys.tone(196, 0.5, 'sawtooth', 0.12, 98);
    return;
  }
  const count = clamp(3 + room + Math.floor(stage * 0.8) + randi(0, 2), 3, 11);
  const pool = ['slime', 'slime', 'bat'];
  if (room >= 2 || stage >= 2) pool.push('spider', 'skeleton');
  if (room >= 3 || stage >= 2) pool.push('plant', 'skeleton');
  if (room >= 4 || stage >= 3) pool.push('mage', 'spider');
  if (room >= 4 || stage >= 2) pool.push('brute');
  if (stage >= 3) pool.push('mage', 'brute');
  for (let i = 0; i < count; i++) {
    let x = 0, z = 0, ok = false;
    for (let tries = 0; tries < 24 && !ok; tries++) {
      x = rand(-ROOM.hx + 1.4, ROOM.hx - 1.4);
      z = rand(-ROOM.hz + 1.6, ROOM.hz - 4);
      ok = dist2d(x, z, player.pos.x, player.pos.z) > 5.5 &&
        !obstacles.some((o) => !o.dead && Math.abs(x - o.x) < o.hw + 1 && Math.abs(z - o.z) < o.hd + 1);
    }
    if (!ok) continue;
    // guarantee a bit of variety instead of all-slime rooms
    let type;
    if (i === 0) type = 'slime';
    else if (i === 1 && count > 3) type =stage >= 2 ? pick(['bat', 'skeleton']) : 'bat';
    else if (i === 2 && count > 5 && room >= 3) type = pick(['skeleton', 'plant']);
    else type = pick(pool);
    spawnEnemy(type, x, z, stage);
  }
  announce(room === 1 && stage === 1 ? '第 1 关' : `第 ${room} 关`);
}

/* ---------------- combat: arrows ---------------- */
const aimGeoShared = new THREE.BoxGeometry(0.085, 0.02, 1);
aimGeoShared.translate(0, 0, 0.5);
aimGeoShared.userData.shared = true;

const arrowGeo = {
  shaft: G.cyl(0.032, 0.032, 0.9, 8),
  tip: G.cone(0.09, 0.26, 8),
  fin: G.box(0.21, 0.022, 0.16),
  ring: G.torus(0.04, 0.016, 5, 12),
  bead: G.sphere(0.105, 10, 8)
};
const arrowTrailGeo = new THREE.PlaneGeometry(0.56, 2.5);
arrowTrailGeo.userData.shared = true;
const ELEM_COLORS = { fire: 0xff7a2e, ice: 0x6fd2ff, lightning: 0xb894ff, none: 0xffe6b0 };
const arrowMat = {
  shaft: mat(0xb98250, { rimStrength: 0.45 }),
  tip: mat(0xdbe6f0, { rimStrength: 0.55, spec: 0xffffff, specStrength: 0.8, specPower: 26 }),
  gold: mat(0xffcf4a, { emissive: 0x995c10, emissiveIntensity: 0.5, spec: 0xffffff, specStrength: 0.8 }),
  finNormal: mat(0xfff1d8, { emissive: 0x554433, emissiveIntensity: 0.3 }),
  shaftElem: {}, trail: {}, bead: {}, sprite: {}, tipElem: {}
};
for (const k of ['fire', 'ice', 'lightning']) {
  arrowMat.shaftElem[k] = mat(k === 'fire' ? 0xffa25a : k === 'ice' ? 0x9fe4ff : 0xd4bcff, { emissive: ELEM_COLORS[k], emissiveIntensity: 1.3, rimStrength: 0.6 });
  arrowMat.trail[k] = new THREE.MeshBasicMaterial({ map: texGlow(), color: hdr(ELEM_COLORS[k], 1.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  arrowMat.bead[k] = mat(ELEM_COLORS[k], { emissive: ELEM_COLORS[k], emissiveIntensity: 1.5, rimStrength: 0.7 });
  arrowMat.tipElem[k] = basicHDR(k === 'fire' ? 0xffd9a0 : k === 'ice' ? 0xdff6ff : 0xeadfff, 2.4);
  arrowMat.sprite[k] = new THREE.SpriteMaterial({ map: texGlow(), color: hdr(ELEM_COLORS[k], 1.55), transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
}
arrowMat.trail.none = new THREE.MeshBasicMaterial({ map: texGlow(), color: hdr(0xffd98a, 0.8), transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
arrowMat.sprite.none = new THREE.SpriteMaterial({ map: texGlow(), color: hdr(0xffe6b0, 0.8), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

function makeArrowMesh(element) {
  const g = new THREE.Group();
  const key = element || 'none';
  const shaft = new THREE.Mesh(arrowGeo.shaft, element ? arrowMat.shaftElem[element] : arrowMat.shaft);
  shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.1; shaft.castShadow = true; g.add(shaft);
  const tip = new THREE.Mesh(arrowGeo.tip, element ? arrowMat.tipElem[element] : arrowMat.tip);
  tip.rotation.x = Math.PI / 2; tip.position.z = 0.62; g.add(tip);
  const ring = new THREE.Mesh(arrowGeo.ring, arrowMat.gold); ring.position.z = 0.46; ring.rotation.x = Math.PI / 2; g.add(ring);
  for (let i = 0; i < 2; i++) {
    const fin = new THREE.Mesh(arrowGeo.fin, element ? arrowMat.bead[element] : arrowMat.finNormal);
    fin.position.z = -0.32; fin.rotation.z = i * Math.PI / 2 + Math.PI / 4; g.add(fin);
  }
  const trail = new THREE.Mesh(arrowTrailGeo, arrowMat.trail[key]);
  trail.rotation.x = -Math.PI / 2; trail.position.z = -0.7; trail.renderOrder = 9; trail.userData.outline = false; g.add(trail);
  const sp = new THREE.Sprite(arrowMat.sprite[key]); sp.scale.setScalar(element ? 1.3 : 0.8); sp.position.z = 0.5; g.add(sp);
  return g;
}

function fireArrows(target) {
  const from = player.pos;
  const dx = target.pos.x - from.x, dz = target.pos.z - from.z;
  const d = Math.hypot(dx, dz) || 1;
  // slight lead
  const lead = clamp(0.35 * d / stats.arrowSpeed, 0, 0.45);
  const tx = (target.pos.x - from.x) + target.vel.x * lead;
  const tz = (target.pos.z - from.z) + target.vel.z * lead;
  const baseAngle = Math.atan2(tx, tz);
  const element = stats.fire > 0 ? 'fire' : stats.ice > 0 ? 'ice' : stats.lightning > 0 ? 'lightning' : null;
  const spawn = (angle, dmgMul = 1, y = 1.05) => {
    const dir = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    const mesh = makeArrowMesh(element);
    mesh.position.set(from.x + dir.x * 0.78, y, from.z + dir.z * 0.78);
    mesh.rotation.y = angle;
    scene.add(mesh);
    arrows.push({
      mesh, vel: dir.clone().multiplyScalar(stats.arrowSpeed),
      dmg: stats.damage * dmgMul,
      pierceLeft: stats.pierce, bounceLeft: stats.bounce,
      hitSet: new Set(), life: 2.4, element
    });
  };
  spawn(baseAngle);
  for (let i = 1; i <= stats.fan; i++) {
    spawn(baseAngle + 0.24 * i);
    spawn(baseAngle - 0.24 * i);
  }
  if (stats.side > 0) {
    spawn(baseAngle + Math.PI / 2, 0.8);
    spawn(baseAngle - Math.PI / 2, 0.8);
  }
  if (stats.back > 0) spawn(baseAngle + Math.PI, 0.85);
  AudioSys.shoot();
  // 松弦闪光
  const fxc = element ? ELEM_COLORS[element] : 0xffe6b0;
  const sx = from.x + Math.sin(baseAngle) * 0.95, sz = from.z + Math.cos(baseAngle) * 0.95;
  fx.glowDot(fxc, sx, 1.32, sz, Math.sin(baseAngle) * 2.4, 0.3, Math.cos(baseAngle) * 2.4, 0.44, 0.05, 0.16, 1.9, 0, 3.5);
  fx.glowDot(0xfff6e0, sx, 1.32, sz, 0, 0.25, 0, 0.2, 0.02, 0.1, 2.3, 0, 2);
  // bow recoil anim
  if (player.parts.bow) player.parts.bow.rotation.x = -0.35;
}

const shotMats = {};
function shotVisual(color) {
  const key = String(color);
  if (!shotMats[key]) {
    shotMats[key] = {
      orb: mat(color, { emissive: color, emissiveIntensity: 1.25, rim: 0xffffff, rimStrength: 0.75, spec: 0xffffff, specStrength: 0.8 }),
      core: basicHDR(0xfff6e6, 2.3),
      halo: new THREE.SpriteMaterial({ map: texGlow(), color: hdr(color, 1.6), transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    };
  }
  return shotMats[key];
}
function makeShotMesh(color) {
  const v = shotVisual(color);
  const g = new THREE.Group();
  const orb = new THREE.Mesh(arrowGeo.bead, v.orb); orb.scale.setScalar(1.5); orb.castShadow = false; g.add(orb);
  const core = new THREE.Mesh(arrowGeo.bead, v.core); core.scale.setScalar(0.72); g.add(core);
  const halo = new THREE.Sprite(v.halo); halo.scale.setScalar(1.55); g.add(halo);
  return g;
}

function enemyShoot(e, spreadCount = 1, dmgMul = 1) {
  const from = e.pos;
  const dx = player.pos.x - from.x, dz = player.pos.z - from.z;
  const base = Math.atan2(dx, dz);
  const colors = { skeleton: 0xaee8ff, plant: 0x9be06a, mage: 0xc0a0ff, boss: 0xff8a76 };
  for (let i = 0; i < spreadCount; i++) {
    const off = spreadCount === 1 ? 0 : (i - (spreadCount - 1) / 2) * 0.22;
    const a = base + off;
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    const spore = e.type === 'plant';
    const g = makeShotMesh(colors[e.type] || 0xff5040);
    g.position.set(from.x + dir.x * (e.radius + 0.3), spore ? 1.5 : 1.1, from.z + dir.z * (e.radius + 0.3));
    scene.add(g);
    enemyShots.push({ mesh: g, vel: dir.multiplyScalar(spore ? 8.5 : 9.5), dmg: e.dmg * dmgMul, life: 4 });
  }
  e.aiming = false;
  if (e.aimMesh) e.aimMesh.visible = false;
}

function damageEnemy(e, dmg, opts = {}) {
  if (e.dead || e.spawnT > 0.25) return;
  const crit = Math.random() < stats.critChance;
  const finalDmg = Math.round(dmg * (crit ? stats.critDamage : 1) * rand(0.92, 1.08));
  e.hp -= finalDmg;
  e.flashT = 0.12;
  setFlashGroup(e.group, 0.6);
  spawnFloater(e.pos.x, e.type === 'boss' ? 3.4 : 1.9, e.pos.z, crit ? `${finalDmg}!` : `${finalDmg}`, crit ? 'crit' : '');
  burst(e.pos.x, 1.05, e.pos.z, crit ? 0xffd94a : 0xfff4dc, crit ? 13 : 6, crit ? 4.2 : 3.2, 0.34, 0.12, { soft: crit, hdr: crit ? 2.7 : 1.8, shards: crit ? 4 : 0, up: 0.8 });
  if (crit) spawnRing(e.pos.x, e.pos.z, 0xffd35a, 1.3, 0.28);
  AudioSys.hit();
  // knockback
  if (!e.dead && e.type !== 'plant' && e.type !== 'boss') {
    const kb = e.type === 'brute' ? 0.8 : 2.0;
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    e.pos.x += (dx / d) * kb * 0.12;
    e.pos.z += (dz / d) * kb * 0.12;
  }
  // elements
  if (stats.fire > 0) { e.burnT = 3; e.burnDps = stats.damage * 0.22 * stats.fire; }
  if (stats.ice > 0) { e.slowT = 2; }
  if (stats.lifesteal > 0) {
    const heal = Math.max(1, Math.round(finalDmg * stats.lifesteal));
    player.hp = clamp(player.hp + heal, 0, stats.maxHp);
  }
  if (e.hp <= 0) killEnemy(e, opts.fromPos);
  updateHud();
}

function killEnemy(e, fromPos) {
  e.dead = true;
  run.kills++;
  profile.totalKills++;
  const def = e.def;
  const coins = randi(def.coins[0], def.coins[1]);
  spawnLoot(e.pos.x, e.pos.z, coins, def.xp, e.type === 'boss' ? 0 : 0.10);
  if (e.type === 'boss') {
    spawnPickup('gem', e.pos.x, e.pos.z, 5);
    spawnPickup('gem', e.pos.x + 1, e.pos.z, 5);
    burst(e.pos.x, 1.6, e.pos.z, 0xffd94a, 42, 7, 0.9, 0.18);
    burst(e.pos.x, 1.2, e.pos.z, 0x63b84e, 30, 5, 0.8, 0.16);
    spawnRing(e.pos.x, e.pos.z, 0xffd94a, 5, 0.8);
    AudioSys.explosion();
    announce('BOSS 击破!');
    boss = null;
  } else {
    burst(e.pos.x, 0.9, e.pos.z, 0xa8e06a, 12, 4, 0.5, 0.14);
    AudioSys.enemyDie();
  }
  if (e.aimMesh) { scene.remove(e.aimMesh); disposeObject(e.aimMesh); e.aimMesh = null; }
  scene.remove(e.group);
  disposeObject(e.group);
  // check room clear
  if (state === 'playing' && enemies.every((en) => en.dead)) {
    openDoor();
  }
  updateHud();
}

function openDoor() {
  if (doorOpen) return;
  doorOpen = true;
  world.openDoor();
  spawnRing(0, -ROOM.hz + 1.4, 0xffd76a, 3.8, 0.75);
  announce('清理完毕！从上方大门出去');
  AudioSys.door();
  burst(0, 1.8, -ROOM.hz + 0.4, 0xffd94a, 26, 4.6, 0.85, 0.15, { soft: true, up: 1.6 });
}

function damagePlayer(dmg, fromX, fromZ) {
  if (state !== 'playing' || player.invulnT > 0 || player.hp <= 0) return;
  if (player.shield > 0) {
    player.shield--;
    player.invulnT = 0.8;
    spawnFloater(player.pos.x, 2.2, player.pos.z, '抵挡!', 'heal');
    burst(player.pos.x, 1.2, player.pos.z, 0xb79af0, 10, 3, 0.4, 0.13);
    AudioSys.pick();
    updateHud();
    return;
  }
  const final = Math.max(1, Math.round(dmg * (1 - stats.defense)));
  player.hp -= final;
  player.invulnT = 0.65;
  hurtFlash = 1;
  spawnFloater(player.pos.x, 2.3, player.pos.z, `-${final}`, 'hurt');
  burst(player.pos.x, 1.1, player.pos.z, 0xff7563, 8, 3.5, 0.4, 0.13);
  AudioSys.hurt();
  // knockback slightly
  if (fromX !== undefined) {
    const dx = player.pos.x - fromX, dz = player.pos.z - fromZ;
    const d = Math.hypot(dx, dz) || 1;
    player.pos.x += (dx / d) * 0.5;
    player.pos.z += (dz / d) * 0.5;
    collideCircle(player.pos, player.radius);
  }
  if (player.hp <= 0) {
    player.hp = 0;
    die();
  }
  updateHud();
}

/* ---------------- flow ---------------- */
function startRun(stage) {
  run = newRun(stage);
  stats = computeStats();
  player.hp = stats.maxHp;
  profile.totalRuns++;
  saveProfile();
  hideAllOverlays();
  $('#hud').classList.remove('hidden');
  state = 'playing';
  transitionT = 0;
  buildRoom(stage, 1);
  player.hp = stats.maxHp;
  updateHud();
  updateAbilityChips();
  refreshMenu();
  showHintTemporarily();
  if (isCoarse && !startRun._hinted) {
    startRun._hinted = true;
    setTimeout(() => { if (state === 'playing') toast('按住屏幕拖动移动 · 松手站定射箭'); }, 650);
  }
}

function nextRoom() {
  if (!run) return;
  if (run.room >= 5) { stageClear(); return; }
  run.room++;
  run.clearedRooms++;
  player.hp = clamp(player.hp + stats.maxHp * 0.06, 0, stats.maxHp); // breather heal
  buildRoom(run.stage, run.room);
  burst(player.pos.x, 1, player.pos.z, 0xffd94a, 16, 4, 0.6, 0.14);
  spawnRing(player.pos.x, player.pos.z, 0xffd94a, 2.2, 0.5);
  AudioSys.door();
  updateHud();
}

function stageClear() {
  state = 'clear';
  const coinBonus = 60 + run.stage * 25;
  const gemBonus = 10;
  profile.coins += coinBonus;
  profile.gems += gemBonus;
  run.coinsEarned += coinBonus;
  run.gemsEarned += gemBonus;
  profile.unlockedStage = Math.max(profile.unlockedStage, run.stage + 1);
  profile.bestStage = Math.max(profile.bestStage, run.stage);
  saveProfile();
  $('#clear-title').textContent = `第 ${run.stage} 章 · ${THEMES[(run.stage - 1) % 4].name} 完成！`;
  $('#clear-level').textContent = run.level;
  $('#clear-kills').textContent = run.kills;
  $('#clear-coins').textContent = run.coinsEarned;
  $('#clear-gems').textContent = run.gemsEarned;
  $('#hud').classList.add('hidden');
  $('#clear').classList.remove('hidden');
  AudioSys.fanfare();
  burst(player.pos.x, 2, player.pos.z, 0xffd94a, 40, 6, 1.0, 0.16);
  refreshMenu();
}

function die() {
  state = 'dead';
  AudioSys.die();
  burst(player.pos.x, 1.2, player.pos.z, 0xff7563, 26, 5, 0.8, 0.16);
  $('#death-title').textContent = `倒在了第 ${run.stage} 章`;
  $('#death-sub').textContent = `在第 ${run.room} 关倒下。回到本章开头，金币与装备升级都会保留。`;
  $('#result-room').textContent = `${run.stage}-${run.room}`;
  $('#result-level').textContent = run.level;
  $('#result-kills').textContent = run.kills;
  $('#result-coins').textContent = run.coinsEarned;
  const canRevive = !run.revived && profile.gems >= 20;
  $('#revive-btn').classList.toggle('hidden', !canRevive);
  $('#hud').classList.add('hidden');
  $('#death').classList.remove('hidden');
  saveProfile();
}

function revivePlayer() {
  if (!run || run.revived || profile.gems < 20) return;
  profile.gems -= 20;
  run.revived = true;
  saveProfile();
  player.hp = Math.round(stats.maxHp * 0.6);
  player.invulnT = 2;
  // clear enemy shots + knock enemies back
  for (const s of enemyShots) scene.remove(s.mesh);
  enemyShots = [];
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = e.pos.x - player.pos.x, dz = e.pos.z - player.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    e.pos.x += (dx / d) * 2.2;
    e.pos.z += (dz / d) * 2.2;
    collideCircle(e.pos, e.radius);
  }
  burst(player.pos.x, 1.4, player.pos.z, 0xb79af0, 30, 5, 0.8, 0.15);
  spawnRing(player.pos.x, player.pos.z, 0xb79af0, 3.4, 0.6);
  $('#death').classList.add('hidden');
  $('#hud').classList.remove('hidden');
  state = 'playing';
  announce('复活！');
  AudioSys.levelup();
  updateHud();
}

function gainXp(amount) {
  if (!run) return;
  run.xp += amount;
  while (run.xp >= run.xpNext) {
    run.xp -= run.xpNext;
    run.level++;
    pendingLevelUps++;
    run.xpNext = 6 + run.level * 5;
    player.hp = clamp(player.hp + stats.maxHp * 0.15, 0, stats.maxHp);
  }
  if (pendingLevelUps > 0 && state === 'playing') {
    openLevelUp();
  }
  updateHud();
}

function openLevelUp() {
  state = 'levelup';
  AudioSys.levelup();
  burst(player.pos.x, 1.4, player.pos.z, 0x7dd87d, 22, 4.5, 0.7, 0.14);
  spawnRing(player.pos.x, player.pos.z, 0x7dd87d, 2.6, 0.6);
  showAbilityChoices();
  $('#levelup').classList.remove('hidden');
}

function rollAbilityChoices() {
  const pool = ABILITIES.filter((a) => a.id === 'heal' || (run.abilities[a.id] || 0) < a.max);
  // heal only really useful when hurt; keep but lower weight when full
  const weights = pool.map((a) => {
    let w = a.weight || 10;
    if (a.id === 'heal' && player.hp > stats.maxHp * 0.75) w = 2;
    if (a.id === 'hp' && player.hp > stats.maxHp * 0.85) w = 5;
    return w;
  });
  const chosen = [];
  const bag = pool.map((a, i) => ({ a, w: weights[i] }));
  while (chosen.length < 3 && bag.length) {
    let total = bag.reduce((s, b) => s + b.w, 0);
    let r = Math.random() * total;
    let idx = 0;
    while (idx < bag.length - 1 && r > bag[idx].w) { r -= bag[idx].w; idx++; }
    chosen.push(bag.splice(idx, 1)[0].a);
  }
  return chosen;
}

function showAbilityChoices() {
  const wrap = $('#ability-choices');
  const choices = rollAbilityChoices();
  wrap.innerHTML = '';
  choices.forEach((a, i) => {
    const stacks = run.abilities[a.id] || 0;
    const btn = document.createElement('button');
    btn.className = `ability-card ${a.rarity}`;
    btn.type = 'button';
    btn.innerHTML = `
      <span class="a-ico">${a.ico}</span>
      <span><b>${a.name}</b></span>
      <span class="a-rarity">${a.rarity === 'epic' ? '史诗' : a.rarity === 'rare' ? '稀有' : '普通'} · 按键 ${i + 1}</span>
      <p>${a.desc}</p>
      ${a.consumable ? '<span class="a-lvl">立即生效</span>' : `<span class="a-lvl">当前 ${stacks} / ${a.max} 层</span>`}
    `;
    btn.addEventListener('click', () => chooseAbility(a.id));
    wrap.appendChild(btn);
  });
  wrap._choices = choices;
}

function chooseAbility(id) {
  if (state !== 'levelup') return;
  const a = abilityById[id];
  AudioSys.pick();
  if (a.consumable) {
    player.hp = clamp(player.hp + stats.maxHp * 0.4, 0, stats.maxHp);
    burst(player.pos.x, 1.3, player.pos.z, 0x7dff9a, 20, 3.5, 0.6, 0.14);
    spawnFloater(player.pos.x, 2.4, player.pos.z, `+${Math.round(stats.maxHp * 0.4)}`, 'heal');
  } else {
    const oldMax = stats.maxHp;
    run.abilities[id] = (run.abilities[id] || 0) + 1;
    stats = computeStats();
    if (stats.maxHp > oldMax) player.hp += (stats.maxHp - oldMax);
    if (id === 'hp') player.hp = clamp(player.hp + 20, 0, stats.maxHp);
    if (id === 'shield') player.shield = stats.shieldOnRoom;
  }
  pendingLevelUps--;
  updateAbilityChips();
  updateHud();
  if (pendingLevelUps > 0) {
    showAbilityChoices();
  } else {
    $('#levelup').classList.add('hidden');
    state = 'playing';
    announce('能力强化！');
  }
}

/* ---------------- HUD / UI ---------------- */
const RARITY_CLASS = { common: '', rare: 'rare', epic: 'epic' };
function updateAbilityChips() {
  const bar = $('#abilities-bar');
  if (!run) { bar.innerHTML = ''; return; }
  const entries = Object.entries(run.abilities).filter(([, n]) => n > 0);
  bar.innerHTML = entries.map(([id, n]) => {
    const a = abilityById[id];
    return `<span class="abi-chip ${RARITY_CLASS[a.rarity]}"><span class="abi-ico">${a.ico}</span>${a.name}${n > 1 ? ` ×${n}` : ''}</span>`;
  }).join('');
  const pauseWrap = $('#pause-abilities');
  if (pauseWrap) pauseWrap.innerHTML = bar.innerHTML;
}

function updateRoomDots() {
  const wrap = $('#room-dots');
  if (!wrap || !run) return;
  let html = '';
  for (let i = 1; i <= 5; i++) {
    const cls = i < run.room ? 'done' : i === run.room ? 'now' : '';
    html += `<i class="${cls}"></i>`;
  }
  wrap.innerHTML = html;
}

function updateHud() {
  if (!run || !stats) return;
  const hpPct = clamp(player.hp / stats.maxHp, 0, 1) * 100;
  $('#hp-fill').style.width = hpPct + '%';
  $('#hp-text').textContent = `${Math.ceil(player.hp)} / ${stats.maxHp}`;
  const xpPct = clamp(run.xp / run.xpNext, 0, 1) * 100;
  $('#xp-fill').style.width = xpPct + '%';
  $('#xp-text').textContent = `${run.xp} / ${run.xpNext}`;
  $('#hud-level').textContent = run.level;
  $('#hud-coins').textContent = profile.coins;
  $('#hud-gems').textContent = profile.gems;
  const narrowHud = window.innerWidth <= 520;
  $('#stage-pill').textContent = narrowHud
    ? `第${run.stage}章 ${run.room}/5`
    : `第 ${run.stage} 章 · 第 ${run.room} 关`;
  const alive = enemies.filter((e) => !e.dead).length;
  $('#enemy-count').textContent = doorOpen ? '✓ 已清理 · 去大门!' : `敌人 ${alive}`;
  $('#enemy-count').style.opacity = doorOpen ? 1 : 0.92;
  updateRoomDots();
  const bossBar = $('#boss-bar');
  if (boss && !boss.dead) {
    bossBar.classList.remove('hidden');
    $('#boss-fill').style.width = clamp(boss.hp / boss.maxHp, 0, 1) * 100 + '%';
  } else {
    bossBar.classList.add('hidden');
  }
}

let announceTimer = null;
function announce(text) {
  const el = $('#announce');
  el.textContent = text;
  el.classList.remove('hidden');
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => el.classList.add('hidden'), 1700);
}

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1600);
}

let hintTimer = null;
function showHintTemporarily() {
  const hint = $('#hint');
  hint.classList.remove('hidden');
  hint.style.opacity = 1;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { hint.style.opacity = 0.55; }, 5000);
}

/* ---------------- menu / shop ---------------- */
const UPGRADES = {
  atk: { max: 10, base: 100, growth: 1.55 },
  hp: { max: 10, base: 100, growth: 1.55 },
  spd: { max: 10, base: 100, growth: 1.55 }
};
function upgradeCost(kind) {
  const lv = profile[kind === 'atk' ? 'atkLv' : kind === 'hp' ? 'hpLv' : 'spdLv'];
  const def = UPGRADES[kind];
  if (lv >= def.max) return null;
  return Math.round((def.base * Math.pow(def.growth, lv)) / 10) * 10;
}
function refreshMenu() {
  $('#menu-coins').textContent = profile.coins;
  $('#menu-gems').textContent = profile.gems;
  $('#menu-stage').textContent = `第 ${profile.unlockedStage} 章`;
  $('#best-line').textContent = `最高抵达 第 ${profile.bestStage} 章 · 累计击破 ${profile.totalKills}`;
  $('#menu-sound-btn').textContent = `音效：${profile.sound ? '开' : '关'}`;
  const pauseSound = $('#pause-sound-btn');
  if (pauseSound) pauseSound.textContent = `音效：${profile.sound ? '开' : '关'}`;
  $('#sound-btn').textContent = profile.sound ? '♪' : '✕';
  const map = { atk: ['atkLv', '#up-atk-level', '#up-atk-cost'], hp: ['hpLv', '#up-hp-level', '#up-hp-cost'], spd: ['spdLv', '#up-spd-level', '#up-spd-cost'] };
  for (const kind of Object.keys(map)) {
    const [field, lvSel, costSel] = map[kind];
    const lv = profile[field];
    const cost = upgradeCost(kind);
    $(lvSel).textContent = `Lv.${lv}${lv >= UPGRADES[kind].max ? ' MAX' : ''}`;
    $(costSel).textContent = cost === null ? '满级' : cost;
    const card = $(`.shop-card[data-upgrade="${kind}"]`);
    card.classList.toggle('maxed', cost === null);
    card.disabled = cost === null;
  }
}

function hideAllOverlays() {
  ['#menu', '#levelup', '#pause', '#death', '#clear', '#loading'].forEach((s) => $(s).classList.add('hidden'));
}

function toMenu() {
  state = 'menu';
  run = null;
  hideAllOverlays();
  $('#hud').classList.add('hidden');
  $('#menu').classList.remove('hidden');
  buildRoom(profile.unlockedStage, 1, { demo: true });
  refreshMenu();
}

/* ---------------- input ---------------- */
const keys = new Set();
const JOY_RADIUS = 52;
const joy = { active: false, id: null, baseX: 0, baseY: 0, startX: 0, startY: 0, dx: 0, dy: 0, mag: 0 };
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  AudioSys.ensure();
  if (state === 'levelup' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    const idx = Number(e.code.slice(-1)) - 1;
    const choices = $('#ability-choices')._choices;
    if (choices && choices[idx]) chooseAbility(choices[idx].id);
  }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state === 'playing') pauseGame();
    else if (state === 'paused') resumeGame();
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

const canvas = renderer.domElement;
const joystickEl = $('#joystick');
const joystickKnob = $('#joystick-knob');

function resetJoystick() {
  if (!joy.active) return;
  const id = joy.id;
  joy.active = false; joy.id = null; joy.dx = 0; joy.dy = 0; joy.mag = 0;
  if (id !== null && canvas.hasPointerCapture && canvas.hasPointerCapture(id)) {
    try { canvas.releasePointerCapture(id); } catch (err) { /* ignore */ }
  }
  joystickEl.classList.add('hidden');
  joystickKnob.style.transform = 'translate(-50%,-50%)';
}

canvas.addEventListener('pointerdown', (e) => {
  AudioSys.ensure();
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (state !== 'playing' || joy.active) return;
  e.preventDefault();
  joy.active = true; joy.id = e.pointerId;
  joy.startX = e.clientX; joy.startY = e.clientY;
  const pad = 68;
  joy.baseX = clamp(e.clientX, pad, Math.max(pad, window.innerWidth - pad));
  joy.baseY = clamp(e.clientY, pad, Math.max(pad, window.innerHeight - pad));
  joy.dx = 0; joy.dy = 0; joy.mag = 0;
  joystickEl.classList.remove('hidden');
  joystickEl.style.left = joy.baseX + 'px';
  joystickEl.style.top = joy.baseY + 'px';
  joystickKnob.style.transform = 'translate(-50%,-50%)';
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
canvas.addEventListener('pointermove', (e) => {
  if (!joy.active || e.pointerId !== joy.id) return;
  e.preventDefault();
  let dx = e.clientX - joy.startX, dy = e.clientY - joy.startY;
  const len = Math.hypot(dx, dy);
  if (len > JOY_RADIUS) { dx = (dx / len) * JOY_RADIUS; dy = (dy / len) * JOY_RADIUS; }
  joy.dx = dx / JOY_RADIUS; joy.dy = dy / JOY_RADIUS;
  joy.mag = clamp(len / JOY_RADIUS, 0, 1);
  if (len < 6) { joy.dx = 0; joy.dy = 0; joy.mag = 0; }
  joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
});
function endJoy(e) {
  if (!joy.active || e.pointerId !== joy.id) return;
  resetJoystick();
}
canvas.addEventListener('pointerup', endJoy);
canvas.addEventListener('pointercancel', endJoy);
canvas.addEventListener('lostpointercapture', endJoy);
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('blur', () => { keys.clear(); resetJoystick(); });

function inputVector() {
  let x = 0, z = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
  if (x !== 0 || z !== 0) {
    const d = Math.hypot(x, z);
    return { x: x / d, z: z / d, mag: 1 };
  }
  if (joy.active && joy.mag > 0.12) {
    const d = Math.hypot(joy.dx, joy.dy) || 1;
    const mag = clamp(joy.mag, 0, 1);
    return { x: (joy.dx / d) * mag, z: (joy.dy / d) * mag, mag };
  }
  return { x: 0, z: 0, mag: 0 };
}

/* buttons */
$('#start-btn').addEventListener('click', () => { AudioSys.ensure(); AudioSys.pick(); startRun(profile.unlockedStage); });
$('#pause-btn').addEventListener('click', () => { if (state === 'playing') pauseGame(); });
$('#resume-btn').addEventListener('click', resumeGame);
$('#restart-run-btn').addEventListener('click', () => { if (run) startRun(run.stage); });
$('#pause-menu-btn').addEventListener('click', toMenu);
$('#death-restart-btn').addEventListener('click', () => { if (run) startRun(run.stage); });
$('#death-menu-btn').addEventListener('click', toMenu);
$('#revive-btn').addEventListener('click', revivePlayer);
$('#next-stage-btn').addEventListener('click', () => { if (run) startRun(run.stage + 1); });
$('#clear-menu-btn').addEventListener('click', toMenu);
$('#help-btn').addEventListener('click', () => $('#help-panel').classList.toggle('hidden'));
$('#help-close').addEventListener('click', () => $('#help-panel').classList.add('hidden'));
function toggleSound() {
  profile.sound = !profile.sound;
  saveProfile();
  refreshMenu();
  if (profile.sound) { AudioSys.ensure(); AudioSys.pick(); }
}
$('#sound-btn').addEventListener('click', toggleSound);
$('#menu-sound-btn').addEventListener('click', toggleSound);
const pauseSoundBtn = $('#pause-sound-btn');
if (pauseSoundBtn) pauseSoundBtn.addEventListener('click', toggleSound);
$('#reset-profile-btn').addEventListener('click', () => {
  if (!confirm('确定要重置存档吗？金币、宝石和装备等级都会清零。')) return;
  profile = defaultProfile();
  saveProfile();
  refreshMenu();
  toMenu();
  toast('存档已重置');
});
$$('.shop-card').forEach((card) => {
  card.addEventListener('click', () => {
    const kind = card.dataset.upgrade;
    const cost = upgradeCost(kind);
    if (cost === null) return;
    if (profile.coins < cost) { toast('金币不够，去打几关吧'); AudioSys.tone(160, 0.15, 'square', 0.08, 90); return; }
    profile.coins -= cost;
    const field = kind === 'atk' ? 'atkLv' : kind === 'hp' ? 'hpLv' : 'spdLv';
    profile[field]++;
    saveProfile();
    refreshMenu();
    AudioSys.ensure(); AudioSys.levelup();
    toast('升级成功！');
  });
});
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused';
  resetJoystick();
  keys.clear();
  updateAbilityChips();
  $('#pause').classList.remove('hidden');
}
function resumeGame() {
  if (state !== 'paused') return;
  $('#pause').classList.add('hidden');
  state = 'playing';
  AudioSys.ensure();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    resetJoystick();
    if (state === 'playing') pauseGame();
  }
});

/* ---------------- targeting ---------------- */
function findTarget() {
  let best = null, bestD = 14.5;
  for (const e of enemies) {
    if (e.dead || e.spawnT > 0.3) continue;
    const d = dist2d(player.pos.x, player.pos.z, e.pos.x, e.pos.z);
    if (d < bestD && hasLOS(player.pos.x, player.pos.z, e.pos.x, e.pos.z)) {
      best = e; bestD = d;
    }
  }
  return best;
}

/* ---------------- enemy AI ---------------- */
function moveEnemy(e, vx, vz, dt) {
  const oldX = e.pos.x, oldZ = e.pos.z;
  e.pos.x += vx * dt;
  e.pos.z += vz * dt;
  collideCircle(e.pos, e.radius);
  e.vel.x = dt > 0 ? (e.pos.x - oldX) / dt : 0;
  e.vel.z = dt > 0 ? (e.pos.z - oldZ) / dt : 0;
}

function updateEnemy(e, dt) {
  e.t += dt;
  if (e.spawnT > 0) {
    e.spawnT -= dt;
    const s = clamp(1 - e.spawnT / 0.45, 0.15, 1);
    e.inner.scale.set(s, s, s);
    if (e.spawnT <= 0) e.inner.scale.set(1, 1, 1);
    return;
  }
  if (e.flashT > 0) {
    e.flashT -= dt;
    if (e.flashT <= 0) setFlashGroup(e.group, 0);
  }
  // burn DoT
  if (e.burnT > 0) {
    e.burnT -= dt;
    e.hp -= e.burnDps * dt;
    if (Math.random() < dt * 8) burst(e.pos.x, 1.3, e.pos.z, 0xff8a3c, 2, 1.6, 0.3, 0.1);
    if (e.hp <= 0 && !e.dead) { killEnemy(e); return; }
  }
  const slowMul = e.slowT > 0 ? 0.6 : 1;
  if (e.slowT > 0) e.slowT -= dt;
  e.contactCd -= dt;

  const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z;
  const distP = Math.hypot(dx, dz) || 0.001;
  const nx = dx / distP, nz = dz / distP;
  const desiredFacing = Math.atan2(dx, dz);
  const isBoss = e.type === 'boss';

  // face player (most types)
  e.facing = angleLerp(e.facing, desiredFacing, dt * 8);
  e.group.rotation.y = e.facing;

  let vx = 0, vz = 0;

  switch (e.type) {
    case 'slime': {
      const hop = 0.35 + 0.75 * Math.abs(Math.sin(e.t * 5.2));
      vx = nx * e.speed * hop * slowMul;
      vz = nz * e.speed * hop * slowMul;
      const sq = 1 + Math.sin(e.t * 5.2) * 0.16;
      e.inner.scale.set(2 - sq > 1.15 ? 1.15 : 2 - sq, sq, 2 - sq > 1.15 ? 1.15 : 2 - sq);
      break;
    }
    case 'bat': {
      vx = (nx + -nz * Math.sin(e.t * 4.3) * 0.65) * e.speed * slowMul;
      vz = (nz + nx * Math.sin(e.t * 4.3) * 0.65) * e.speed * slowMul;
      const flap = Math.sin(e.t * 16) * 0.75;
      if (e.parts.wingL) e.parts.wingL.rotation.z = flap;
      if (e.parts.wingR) e.parts.wingR.rotation.z = -flap;
      e.group.position.y = 0.25 + Math.sin(e.t * 6) * 0.12;
      break;
    }
    case 'spider': {
      e.stateT -= dt;
      if (e.mode === 'chase') {
        vx = nx * e.speed * slowMul; vz = nz * e.speed * slowMul;
        if (e.stateT <= 0 && distP < 7 && distP > 1.6) { e.mode = 'telegraph'; e.stateT = 0.45; e.dashDir = { x: nx, z: nz }; }
      } else if (e.mode === 'telegraph') {
        vx = 0; vz = 0;
        e.inner.scale.y = 0.8;
        if (e.stateT <= 0) { e.mode = 'dash'; e.stateT = 0.42; e.inner.scale.y = 1; }
      } else if (e.mode === 'dash') {
        vx = e.dashDir.x * e.speed * 3.4 * slowMul;
        vz = e.dashDir.z * e.speed * 3.4 * slowMul;
        if (e.stateT <= 0) { e.mode = 'chase'; e.stateT = rand(1.8, 2.8); }
      }
      if (e.parts.legs) e.parts.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(e.t * 14 + i * 1.3) * 0.35; });
      break;
    }
    case 'skeleton':
    case 'mage': {
      const keepFar = e.type === 'mage' ? 6.2 : 5.4;
      const keepNear = e.type === 'mage' ? 7.5 : 6.4;
      if (distP < keepFar) { vx = -nx * e.speed * slowMul; vz = -nz * e.speed * slowMul; }
      else if (distP > keepNear) { vx = nx * e.speed * slowMul; vz = nz * e.speed * slowMul; }
      else { vx = -nz * e.speed * 0.4 * slowMul * (e.t % 4 < 2 ? 1 : -1); vz = nx * e.speed * 0.4 * slowMul * (e.t % 4 < 2 ? 1 : -1); }
      // shooting
      const los = distP < 13 && hasLOS(e.pos.x, e.pos.z, player.pos.x, player.pos.z);
      e.shootCd -= dt;
      if (e.aiming) {
        e.aimT -= dt;
        if (e.aimMesh) {
          e.aimMesh.visible = true;
          e.aimMesh.position.set(e.pos.x, 1.15, e.pos.z);
          e.aimMesh.lookAt(player.pos.x, 1.15, player.pos.z);
          e.aimMesh.scale.z = distP;
        }
        if (!los || distP > 14) { e.aiming = false; if (e.aimMesh) e.aimMesh.visible = false; e.shootCd = 0.7; }
        else if (e.aimT <= 0) {
          if (e.type === 'mage') enemyShoot(e, 3);
          else enemyShoot(e, 1);
          e.shootCd = e.type === 'mage' ? rand(2.6, 3.4) : rand(1.9, 2.7);
        }
      } else if (e.shootCd <= 0 && los) {
        e.aiming = true;
        e.aimT = e.type === 'mage' ? 0.55 : 0.45;
      }
      if (e.parts.orb) e.parts.orb.scale.setScalar(1 + Math.sin(e.t * 6) * 0.18);
      break;
    }
    case 'plant': {
      vx = 0; vz = 0;
      if (e.parts.head) {
        e.parts.head.rotation.y = Math.sin(e.t * 1.8) * 0.35;
        e.parts.head.scale.y = 1 + Math.sin(e.t * 3) * 0.06;
      }
      const los = distP < 13 && hasLOS(e.pos.x, e.pos.z, player.pos.x, player.pos.z);
      e.shootCd -= dt;
      if (e.aiming) {
        e.aimT -= dt;
        if (e.aimMesh) {
          e.aimMesh.visible = true;
          e.aimMesh.position.set(e.pos.x, 1.5, e.pos.z);
          e.aimMesh.lookAt(player.pos.x, 1.5, player.pos.z);
          e.aimMesh.scale.z = distP;
        }
        if (!los || distP > 14) { e.aiming = false; if (e.aimMesh) e.aimMesh.visible = false; e.shootCd = 0.8; }
        else if (e.aimT <= 0) { enemyShoot(e, 1); e.shootCd = rand(2.3, 3.0); }
      } else if (e.shootCd <= 0 && los) { e.aiming = true; e.aimT = 0.4; }
      break;
    }
    case 'brute': {
      e.slamCd -= dt;
      if (e.mode === 'telegraph') {
        e.stateT -= dt;
        vx = 0; vz = 0;
        e.inner.scale.y = 0.88;
        if (e.parts.slamRing) { e.parts.slamRing.visible = true; const s = 1 + Math.sin(e.t * 20) * 0.05; e.parts.slamRing.scale.set(s, s, s); }
        if (e.stateT <= 0) {
          e.mode = 'chase';
          e.inner.scale.y = 1;
          if (e.parts.slamRing) e.parts.slamRing.visible = false;
          spawnRing(e.pos.x, e.pos.z, 0xff8a5c, 2.6, 0.45);
          burst(e.pos.x, 0.5, e.pos.z, 0xb0814a, 16, 4, 0.5, 0.15);
          AudioSys.explosion();
          if (distP < 2.7) damagePlayer(e.dmg * 1.25, e.pos.x, e.pos.z);
          e.slamCd = rand(2.6, 3.4);
        }
      } else {
        vx = nx * e.speed * slowMul; vz = nz * e.speed * slowMul;
        if (e.parts.arm) e.parts.arm.rotation.x = Math.sin(e.t * 4) * 0.35 - 0.2;
        if (distP < 2.3 && e.slamCd <= 0) { e.mode = 'telegraph'; e.stateT = 0.7; }
      }
      break;
    }
    case 'boss': {
      const enraged = e.hp < e.maxHp * 0.4;
      const spdMul = (enraged ? 1.3 : 1) * slowMul;
      e.phaseT -= dt;
      const phases = ['chase', 'radial', 'summon', 'charge'];
      if (e.phaseT <= 0) {
        e.phase = (e.phase + 1) % phases.length;
        e.phaseT = e.phase === 0 ? 3.2 : e.phase === 1 ? 1.6 : e.phase === 2 ? 1.2 : 1.8;
        e.mode = phases[e.phase];
        if (e.mode === 'charge') { e.stateT = 0.55; e.dashDir = { x: nx, z: nz }; }
        if (e.mode === 'radial') { e.stateT = 0.8; }
        if (e.mode === 'summon') {
          const minions = enemies.filter((m) => !m.dead && m !== e).length;
          if (minions < 4) {
            for (let i = 0; i < 2; i++) {
              const a = rand(Math.PI * 2);
              spawnEnemy(pick(['slime', 'bat', 'spider']), clamp(e.pos.x + Math.cos(a) * 3, -ROOM.hx + 1.5, ROOM.hx - 1.5), clamp(e.pos.z + Math.sin(a) * 3, -ROOM.hz + 1.5, ROOM.hz - 1.5), run.stage);
            }
          }
          spawnRing(e.pos.x, e.pos.z, 0x9b7bd4, 3.4, 0.6);
          AudioSys.tone(220, 0.4, 'sawtooth', 0.10, 440);
        }
      }
      e.shootCd -= dt;
      if (e.mode === 'chase') {
        vx = nx * e.speed * spdMul; vz = nz * e.speed * spdMul;
        if (e.shootCd <= 0 && distP < 14 && hasLOS(e.pos.x, e.pos.z, player.pos.x, player.pos.z)) {
          enemyShoot(e, 3, 0.9);
          e.shootCd = enraged ? rand(0.9, 1.3) : rand(1.4, 1.9);
        }
      } else if (e.mode === 'radial') {
        vx = 0; vz = 0;
        e.inner.scale.setScalar(1 + Math.sin(e.t * 10) * 0.05);
        e.stateT -= dt;
        if (e.stateT <= 0 && e.phaseT > 0.4) {
          e.stateT = enraged ? 0.55 : 0.75;
          const n = enraged ? 16 : 12;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + e.t;
            const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
            const g = makeShotMesh(0xff8a76);
            g.position.set(e.pos.x + dir.x * 1.8, 1.2, e.pos.z + dir.z * 1.8);
            scene.add(g);
            enemyShots.push({ mesh: g, vel: dir.multiplyScalar(7.5), dmg: e.dmg * 0.75, life: 4.5 });
          }
          AudioSys.tone(300, 0.2, 'sawtooth', 0.08, 120);
        }
      } else if (e.mode === 'summon') {
        vx = nx * e.speed * 0.4 * spdMul; vz = nz * e.speed * 0.4 * spdMul;
      } else if (e.mode === 'charge') {
        e.stateT -= dt;
        if (e.stateT > 0) {
          vx = 0; vz = 0;
          e.group.position.x = e.pos.x + rand(-0.06, 0.06);
          e.facing = Math.atan2(e.dashDir.x, e.dashDir.z);
          e.group.rotation.y = e.facing;
        } else {
          vx = e.dashDir.x * 8.5 * spdMul;
          vz = e.dashDir.z * 8.5 * spdMul;
          if (Math.random() < dt * 30) burst(e.pos.x, 0.4, e.pos.z, 0x8a7a63, 2, 2, 0.35, 0.14);
        }
      }
      // slime squash
      const sq = 1 + Math.sin(e.t * 4.2) * 0.08;
      if (e.mode !== 'radial') e.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      break;
    }
  }

  if (vx !== 0 || vz !== 0) moveEnemy(e, vx, vz, dt);
  else { e.vel.set(0, 0, 0); }

  // bat hover reset y
  if (e.type === 'bat' && e.group.position.y !== 0) { /* handled in anim */ }

  // contact damage
  if (e.contactCd <= 0 && distP < e.radius + player.radius + 0.08 && e.type !== 'plant') {
    let dmgMul = 1;
    if (isBoss && e.mode === 'charge' && e.stateT <= 0) dmgMul = 1.7;
    damagePlayer(e.dmg * dmgMul, e.pos.x, e.pos.z);
    e.contactCd = 0.85;
  } else if (e.contactCd <= 0 && distP < e.radius + player.radius && e.type === 'plant') {
    damagePlayer(e.dmg * 0.6, e.pos.x, e.pos.z);
    e.contactCd = 0.85;
  }
}

/* ---------------- player update ---------------- */
function updatePlayer(dt) {
  const input = inputVector();
  player.moving = input.mag > 0.12;
  const oldX = player.pos.x, oldZ = player.pos.z;

  if (player.moving) {
    const sp = stats.moveSpeed * input.mag;
    player.pos.x += input.x * sp * dt;
    player.pos.z += input.z * sp * dt;
    collideCircle(player.pos, player.radius);
    const targetFacing = Math.atan2(input.x, input.z);
    player.facing = angleLerp(player.facing, targetFacing, dt * 14);
    player.walkPhase += dt * 11 * input.mag;
  }

  player.group.position.copy(player.pos);
  player.vel.set((player.pos.x - oldX) / Math.max(dt, 0.001), 0, (player.pos.z - oldZ) / Math.max(dt, 0.001));

  // walk / idle animation
  const p = player.parts;
  if (player.moving) {
    const s = Math.sin(player.walkPhase);
    if (p.legL) p.legL.rotation.x = s * 0.75;
    if (p.legR) p.legR.rotation.x = -s * 0.75;
    if (p.armR) p.armR.rotation.x = -s * 0.6;
    if (p.armL) p.armL.rotation.x = s * 0.25 - 0.5;
    player.inner.position.y = Math.abs(Math.sin(player.walkPhase)) * 0.09;
    player.inner.rotation.z = s * 0.05;
  } else {
    if (p.legL) p.legL.rotation.x = lerp(p.legL.rotation.x, 0, dt * 10);
    if (p.legR) p.legR.rotation.x = lerp(p.legR.rotation.x, 0, dt * 10);
    if (p.armR) p.armR.rotation.x = lerp(p.armR.rotation.x, 0, dt * 10);
    player.inner.position.y = Math.sin(time * 2.2) * 0.03;
    player.inner.rotation.z = 0;
  }

  // aim + fire when stationary
  const target = player.moving ? null : findTarget();
  if (target) {
    const desired = Math.atan2(target.pos.x - player.pos.x, target.pos.z - player.pos.z);
    player.facing = angleLerp(player.facing, desired, dt * 18);
    targetMarker.visible = true;
    targetMarker.position.x = target.pos.x;
    targetMarker.position.z = target.pos.z;
    const pulse = 1 + Math.sin(time * 8) * 0.12;
    const base = target.type === 'boss' ? 1.9 : 1;
    targetMarker.scale.set(pulse * base, pulse * base, pulse * base);
    if (p.armL) p.armL.rotation.x = -1.35;
    if (p.armR) p.armR.rotation.x = -0.9;
    if (p.nock) p.nock.visible = true;
    player.fireCd -= dt;
    if (player.fireCd <= 0) {
      fireArrows(target);
      player.fireCd = stats.fireInterval;
    }
  } else {
    targetMarker.visible = false;
    if (p.nock) p.nock.visible = false;
    if (p.armL && player.moving) { /* handled above */ }
    else if (p.armL) p.armL.rotation.x = lerp(p.armL.rotation.x, 0, dt * 8);
    if (p.armR && !player.moving) p.armR.rotation.x = lerp(p.armR.rotation.x, 0, dt * 8);
    player.fireCd = Math.max(player.fireCd - dt, 0.05);
  }
  if (p.bow) p.bow.rotation.x = lerp(p.bow.rotation.x, 0, dt * 10);
  player.group.rotation.y = player.facing;

  // invulnerability blink
  if (player.invulnT > 0) {
    player.invulnT -= dt;
    player.inner.visible = Math.floor(time * 14) % 2 === 0;
    if (player.invulnT <= 0) player.inner.visible = true;
  }

  // door exit
  if (doorOpen && Math.abs(player.pos.x) < 1.4 && player.pos.z < -ROOM.hz - 0.2) {
    nextRoom();
  }
}

/* ---------------- projectiles update ---------------- */
function pointInObstacle(x, z, pad = 0.1) {
  for (const o of obstacles) {
    if (o.dead) continue;
    if (Math.abs(x - o.x) < o.hw + pad && Math.abs(z - o.z) < o.hd + pad) return o;
  }
  return null;
}

function breakPot(o) {
  o.dead = true;
  roomGroup.remove(o.mesh);
  burst(o.x, 0.7, o.z, 0xc46a45, 12, 3.5, 0.5, 0.14);
  AudioSys.noise(0.15, 0.14, 1800);
  const r = Math.random();
  if (r < 0.18) spawnPickup('heart', o.x, o.z, 22);
  else if (r < 0.30) spawnPickup('gem', o.x, o.z, 2);
  else spawnLoot(o.x, o.z, randi(2, 4), 0, 0);
}

function updateArrows(dt) {
  for (let i = arrows.length - 1; i >= 0; i--) {
    const a = arrows[i];
    a.life -= dt;
    a.mesh.position.addScaledVector(a.vel, dt);
    const x = a.mesh.position.x, z = a.mesh.position.z;
    let remove = a.life <= 0;

    // walls
    if (!remove && (Math.abs(x) > ROOM.hx + 0.3 || z < -ROOM.hz - 0.8 || z > ROOM.hz + 0.3)) {
      burst(x, 1, z, 0xd9c9a8, 4, 2, 0.3, 0.1);
      remove = true;
    }
    // obstacles / pots
    if (!remove) {
      const o = pointInObstacle(x, z, 0.12);
      if (o) {
        if (o.kind === 'pot') {
          o.hp -= 1;
          burst(x, 0.9, z, 0xc46a45, 5, 2.5, 0.3, 0.11);
          if (o.hp <= 0) breakPot(o);
        } else {
          burst(x, 1, z, 0xd9c9a8, 4, 2, 0.3, 0.1);
        }
        remove = true;
      }
    }
    // enemies
    if (!remove) {
      for (const e of enemies) {
        if (e.dead || e.spawnT > 0.25 || a.hitSet.has(e)) continue;
        const rr = e.radius + 0.32;
        if (dist2d(x, z, e.pos.x, e.pos.z) < rr) {
          a.hitSet.add(e);
          damageEnemy(e, a.dmg);
          // lightning chain
          if (stats.lightning > 0 && !e.dead) {
            let best = null, bd = 5;
            for (const o2 of enemies) {
              if (o2 === e || o2.dead || a.hitSet.has(o2)) continue;
              const d = dist2d(e.pos.x, e.pos.z, o2.pos.x, o2.pos.z);
              if (d < bd) { bd = d; best = o2; }
            }
            if (best) {
              fx.lightning(e.pos.x, 1.25, e.pos.z, best.pos.x, 1.25, best.pos.z, 0xc9a8ff, 0.26);
              fx.lightning(e.pos.x, 1.25, e.pos.z, (e.pos.x + best.pos.x) / 2 + rand(-0.5, 0.5), 1.5 + rand(0.3), (e.pos.z + best.pos.z) / 2 + rand(-0.5, 0.5), 0x9f7cff, 0.18);
              burst(best.pos.x, 1.3, best.pos.z, 0xc9a8ff, 10, 3.2, 0.3, 0.13, { soft: true, shards: 0, hdr: 2.5, grav: 2 });
              damageEnemy(best, a.dmg * 0.55 * stats.lightning);
              a.hitSet.add(best);
            }
          }
          // explosion
          if (stats.blast > 0 && !remove) {
            const rad = 2.3 + stats.blast * 0.2;
            spawnRing(e.pos.x, e.pos.z, 0xff9d5c, rad, 0.38);
            burst(e.pos.x, 1.0, e.pos.z, 0xff9d5c, 20, 5.0, 0.48, 0.15, { hdr: 2.6, up: 1.2, shards: 6 });
            burst(e.pos.x, 0.8, e.pos.z, 0xffe2a0, 10, 3.2, 0.36, 0.1, { soft: true, shards: 0, hdr: 2.8 });
            AudioSys.explosion();
            for (const o2 of [...enemies]) {
              if (o2 === e || o2.dead) continue;
              if (dist2d(e.pos.x, e.pos.z, o2.pos.x, o2.pos.z) < rad) {
                damageEnemy(o2, a.dmg * 0.55);
                a.hitSet.add(o2);
              }
            }
          }
          // bounce / pierce / remove
          if (a.bounceLeft > 0) {
            let best = null, bd = 6.5;
            for (const o2 of enemies) {
              if (o2.dead || a.hitSet.has(o2)) continue;
              const d = dist2d(x, z, o2.pos.x, o2.pos.z);
              if (d < bd) { bd = d; best = o2; }
            }
            if (best) {
              const ang = Math.atan2(best.pos.x - x, best.pos.z - z);
              const sp = a.vel.length();
              a.vel.set(Math.sin(ang) * sp, 0, Math.cos(ang) * sp);
              a.mesh.rotation.y = ang;
              a.bounceLeft--;
              burst(x, 1.1, z, 0x9fe0ff, 5, 2.5, 0.3, 0.1);
              break;
            }
            a.bounceLeft = 0;
          }
          if (!remove) {
            if (a.pierceLeft > 0) { a.pierceLeft--; }
            else remove = true;
          }
          break;
        }
      }
    }
    if (remove) {
      scene.remove(a.mesh);
      arrows.splice(i, 1);
    }
  }
}

function updateEnemyShots(dt) {
  for (let i = enemyShots.length - 1; i >= 0; i--) {
    const s = enemyShots[i];
    s.life -= dt;
    s.mesh.position.addScaledVector(s.vel, dt);
    const x = s.mesh.position.x, z = s.mesh.position.z;
    let remove = s.life <= 0;
    if (!remove && (Math.abs(x) > ROOM.hx + 0.4 || Math.abs(z) > ROOM.hz + 0.6)) remove = true;
    if (!remove && pointInObstacle(x, z, 0.05)) {
      burst(x, 1.1, z, 0xffb199, 4, 2, 0.3, 0.1);
      remove = true;
    }
    if (!remove && dist2d(x, z, player.pos.x, player.pos.z) < player.radius + 0.28) {
      damagePlayer(s.dmg, x - s.vel.x * 0.1, z - s.vel.z * 0.1);
      remove = true;
    }
    if (remove) { scene.remove(s.mesh); enemyShots.splice(i, 1); }
  }
}

/* ---------------- pickups update ---------------- */
function updatePickups(dt) {
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.age += dt;
    p.t += dt * 3;
    const pos = p.mesh.position;
    const d = dist2d(pos.x, pos.z, player.pos.x, player.pos.z);
    if ((p.kind === 'xp' && p.age > 0.35) || (p.kind === 'coin' && p.age > 0.7)) {
      // XP and coins fly home (Archero-style auto-collect), accelerating
      const sp = p.kind === 'xp' ? 6 + p.age * 7 : 5 + p.age * 4;
      const dd = Math.max(d, 0.001);
      pos.x += ((player.pos.x - pos.x) / dd) * sp * dt;
      pos.z += ((player.pos.z - pos.z) / dd) * sp * dt;
    } else if (d < 2.4 && p.age > 0.25) {
      pos.x += (player.pos.x - pos.x) * 3.2 * dt;
      pos.z += (player.pos.z - pos.z) * 3.2 * dt;
    } else if (p.vel.lengthSq() > 0.01) {
      pos.x += p.vel.x * dt; pos.z += p.vel.z * dt;
      p.vel.multiplyScalar(1 - dt * 6);
    }
    pos.y = p.baseY + Math.sin(p.t * 2) * 0.08;
    p.mesh.rotation.y += dt * 3;
    if (p.kind === 'coin') p.mesh.rotation.x = Math.sin(p.t) * 0.5;

    if (d < 0.85 && p.age > 0.15) {
      let collected = true;
      if (p.kind === 'coin') {
        profile.coins += p.amount;
        run.coinsEarned += p.amount;
        AudioSys.coin();
        burst(pos.x, 0.8, pos.z, 0xffd94a, 4, 1.8, 0.3, 0.09);
      } else if (p.kind === 'gem') {
        profile.gems += p.amount;
        run.gemsEarned += p.amount;
        AudioSys.pick();
        burst(pos.x, 0.9, pos.z, 0x6fd3f2, 6, 2.2, 0.35, 0.1);
      } else if (p.kind === 'xp') {
        AudioSys.tone(990, 0.06, 'sine', 0.04, 1400);
        gainXp(p.amount);
      } else if (p.kind === 'heart') {
        if (player.hp >= stats.maxHp) collected = false;
        else {
          const healed = Math.round(clamp(stats.maxHp - player.hp, 0, p.amount));
          player.hp += healed;
          spawnFloater(player.pos.x, 2.3, player.pos.z, `+${healed}`, 'heal');
          burst(player.pos.x, 1.2, player.pos.z, 0xff8fab, 8, 2.5, 0.4, 0.11);
          AudioSys.pick();
        }
      }
      if (collected) {
        scene.remove(p.mesh);
        disposeObject(p.mesh);
        pickups.splice(i, 1);
        updateHud();
      }
    }
  }
}

/* ---------------- camera ---------------- */
const camTarget = new THREE.Vector3(0, 0, 2);
// 镜头：略微压低俯角（约 50°），既保留俯视玩法视野，又能看清围墙立面、门楼与神社远景
const CAM_BASE_DIST = Math.hypot(20.0, 16.5);
const CAM_SIN_EL = 20.0 / CAM_BASE_DIST;
const CAM_COS_EL = 16.5 / CAM_BASE_DIST;
const _menuCamPos = new THREE.Vector3();
function cameraMetrics() {
  const aspect = Math.max(0.3, camera.aspect || window.innerWidth / Math.max(1, window.innerHeight));
  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  // 竖屏 / 窄屏时把镜头沿视线拉远，让房间左右墙壁都进入画面，避免屏幕外的敌人偷袭
  const fitDist = (ROOM.hx + 1.4) / (tanV * aspect);
  const dist = Math.max(CAM_BASE_DIST, fitDist);
  const halfWidth = dist * tanV * aspect;
  const maxShiftX = Math.max(0, halfWidth - (ROOM.hx + 1.5));
  return { aspect, tanV, dist, halfWidth, maxShiftX, zoomOut: dist / CAM_BASE_DIST };
}
function updateCamera(dt) {
  if (window.__camLock) {
    camera.position.fromArray(window.__camLock.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(window.__camLock.look[0], window.__camLock.look[1], window.__camLock.look[2]);
    scene.fog.near = 60; scene.fog.far = 140;
    return;
  }
  const m = cameraMetrics();
  // 镜头拉远后同步推远雾效，避免竖屏画面发灰
  scene.fog.near = m.dist + 8.5;
  scene.fog.far = m.dist + 62 + (currentTheme.fog ? currentTheme.fog[1] - 82 : 0);
  if (state === 'menu') {
    const s = m.zoomOut;
    const drift = Math.sin(time * 0.16) * 1.6 * s;
    _menuCamPos.set(drift, 22.6 * s, 17.2 * s);
    camera.position.lerp(_menuCamPos, 1 - Math.pow(0.001, dt));
    const k = 1 - Math.pow(0.001, dt);
    camTarget.x += (0 - camTarget.x) * k;
    camTarget.y += (0 - camTarget.y) * k;
    camTarget.z += (-1.4 - camTarget.z) * k;
  } else {
    const desiredX = clamp(player.pos.x * 0.62, -5.5, 5.5);
    const tx = clamp(desiredX, -m.maxShiftX, m.maxShiftX);
    const tz = clamp(player.pos.z * 0.5 - 3.0, -8.8, 7.2);
    const k = 1 - Math.pow(0.001, dt * 2.2);
    camTarget.x += (tx - camTarget.x) * k;
    camTarget.z += (tz - camTarget.z) * k;
    const groundZ = camTarget.z - 1.2;
    camera.position.set(camTarget.x, m.dist * CAM_SIN_EL, groundZ + m.dist * CAM_COS_EL);
  }
  camera.lookAt(camTarget.x, 0, camTarget.z - 1.2);
}

/* ---------------- ambient anim ---------------- */
function updateAmbient(dt) {
  if (hurtFlash > 0) {
    hurtFlash = Math.max(0, hurtFlash - dt * 2.4);
    container.style.boxShadow = `inset 0 0 ${Math.round(hurtFlash * 110)}px rgba(220,50,40,${hurtFlash * 0.5})`;
  } else if (container.style.boxShadow) {
    container.style.boxShadow = '';
  }
  // target reticle spin & pulse
  if (targetMarker.visible) {
    reticleMesh.rotation.z = time * 1.5;
    reticleGlow.material.opacity = 0.3 + Math.sin(time * 7) * 0.12;
  }
  // hero scarf & idle
  const p = player.parts;
  if (p.scarf) {
    p.scarf.rotation.z = Math.sin(time * 3.4) * 0.12 + (player.moving ? Math.sin(player.walkPhase * 2) * 0.08 : 0);
    p.scarf.rotation.x = Math.sin(time * 2.3 + 0.6) * 0.1;
  }
  if (state === 'menu') {
    for (const e of demoSlimes) {
      if (e.dead) continue;
      const sq = 1 + Math.sin(time * 4 + e.t * 5) * 0.15;
      e.inner.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
      e.group.rotation.y += dt * 0.4;
    }
    if (p) {
      player.inner.position.y = Math.sin(time * 2) * 0.035;
      if (p.armL) p.armL.rotation.x = -0.5 + Math.sin(time * 1.4) * 0.1;
      if (p.armR) p.armR.rotation.x = Math.sin(time * 1.4 + 1) * 0.1;
      if (p.bow) p.bow.rotation.x = Math.sin(time * 1.2) * 0.05;
    }
  }
}

/* ---------------- main loop ---------------- */
let lastFrameMs = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const nowMs = performance.now();
  const dt = Math.min((nowMs - lastFrameMs) / 1000, 0.05);
  lastFrameMs = nowMs;
  time += dt;

  if (state === 'playing' && run && stats) {
    updatePlayer(dt);
    // enemies
    for (const e of enemies) if (!e.dead) updateEnemy(e, dt);
    // separation
    for (let i = 0; i < enemies.length; i++) {
      const a = enemies[i]; if (a.dead) continue;
      for (let j = i + 1; j < enemies.length; j++) {
        const b = enemies[j]; if (b.dead) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (d > 0.001 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d, nz = dz / d;
          if (a.type !== 'plant') { a.pos.x -= nx * push; a.pos.z -= nz * push; }
          if (b.type !== 'plant') { b.pos.x += nx * push; b.pos.z += nz * push; }
        }
      }
    }
    for (const e of enemies) if (!e.dead) collideCircle(e.pos, e.radius);
    updateArrows(dt);
    updateEnemyShots(dt);
    updatePickups(dt);
    // boss bar live update
    if (boss && !boss.dead) {
      $('#boss-fill').style.width = clamp(boss.hp / boss.maxHp, 0, 1) * 100 + '%';
    }
  }

  updateFx(dt);
  updateAmbient(dt);
  updateCamera(dt);
  fx.update(dt, camera);
  world.update(time, dt, fx, projScale);
  postfx.render(scene, camera, time);
}

function onViewportResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setSize(window.innerWidth, window.innerHeight);
  refreshViewportMetrics();
  resetJoystick();
  if (run && stats) updateHud();
}
window.addEventListener('resize', onViewportResize);
window.addEventListener('orientationchange', () => setTimeout(onViewportResize, 150));

/* ---------------- init ---------------- */
function setLoading(pct, label) {
  $('#loading-fill').style.width = pct + '%';
  $('#loading-status').textContent = label ? `${label} ${pct}%` : `${pct}%`;
}

try {
  setLoading(25, '搭建庭院');
  // initial stats for menu shop computations (run-less)
  run = newRun(profile.unlockedStage);
  stats = computeStats();
  run = null; stats = null;
  player.hp = 100;
  buildRoom(profile.unlockedStage, 1, { demo: true });
  setLoading(70, '准备弓箭');
  refreshMenu();
  if (isCoarse) {
    const foot = $('.menu-foot');
    if (foot) foot.textContent = '按住屏幕拖动移动 · 松手站定自动射箭 · 和风原创场景';
  }
  setLoading(100);
  setTimeout(() => {
    $('#loading').classList.add('hidden');
    $('#menu').classList.remove('hidden');
    state = 'menu';
    updateCamera(1);
    world.update(time, 0, fx, projScale);
  }, 260);
  animate();
} catch (err) {
  console.error(err);
  $('#loading').classList.add('hidden');
  $('#error').classList.remove('hidden');
  $('#error-message').textContent = '场景加载失败：' + (err && err.message ? err.message : err);
}

/* debug / test hooks */
window.__archero = {
  get state() { return state; },
  get run() { return run; },
  get player() { return player; },
  get enemies() { return enemies; },
  get profile() { return profile; },
  get camera() { return camera; },
  get joy() { return joy; },
  get world() { return world; },
  get fx() { return fx; },
  get postfx() { return postfx; },
  get renderer() { return renderer; },
  metrics() { return cameraMetrics(); },
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight, z: v.z };
  },
  startRun,
  nextRoom,
  killAll() { for (const e of [...enemies]) if (!e.dead) { e.hp = 1; damageEnemy(e, 99999); } },
  hurtPlayer(d) { damagePlayer(d, player.pos.x + 1, player.pos.z); },
  setStage(n) { profile.unlockedStage = n; startRun(n); },
  openDoor() { openDoor(); },
  spawnAt(type, x, z) { return spawnEnemy(type, x, z, run ? run.stage : 1, {}); },
  gainXp(n) { gainXp(n); },
  stageClear() { if (run) stageClear(); }
};

