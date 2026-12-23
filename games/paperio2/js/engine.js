/* Paper.io 2 中文版 · 对局引擎（领地、轨迹、AI、粒子与渲染） */
(function () {
  'use strict';

  const W = 92, H = 68, N = W * H, CC = 24;
  const TAU = Math.PI * 2;
  const DIRS = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  const idxOf = (x, y) => y * W + x;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function cssSize(css) { return css; }

  class PaperGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.W = W; this.H = H; this.N = N; this.CC = CC;
      this.width = 1280; this.height = 720; this.dpr = 1; this.cellPx = 28;
      this.running = false;
      this.state = 'idle';
      this.entities = [];
      this.byId = {};
      this.cam = { x: W / 2, y: H / 2 };
      this.cacheCanvas = null;
      this.neutralCanvas = null;
      this.topCanvas = null;
      this.sideCanvas = null;
      this.particles = [];
      this.texts = [];
      this.time = 0;
      this.mapDirty = true;
      this.shake = 0;
      this.rng = Math.random;
      this.owner = new Uint8Array(N);
      this.trailAt = new Int16Array(N);
      this.visited = new Uint8Array(N);
      this.blocked = new Uint8Array(N);
      this.queueBfs = new Int32Array(N);
      this._aiSeen = new Int32Array(N);
      this._aiStamp = 0;
      this.aiFirst = new Int8Array(N);
      this.camTarget = { x: W / 2, y: H / 2 };
      this.lastFrame = 0;
      this._loop = this._loop.bind(this);
      this._onResize = () => { if (this.canvas.offsetParent !== null) this.resize(); };
      window.addEventListener('resize', this._onResize);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width || window.innerWidth);
      const h = Math.max(240, rect.height || window.innerHeight);
      this.width = w; this.height = h;
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(w * this.dpr);
      this.canvas.height = Math.round(h * this.dpr);
      const portrait = w < 720, short = h < 520;
      const targetW = portrait ? 21 : (short ? 40 : 46);
      const targetH = portrait ? 44 : (short ? 22 : 29);
      this.cellPx = clamp(Math.min(w / targetW, h / targetH), 13, 40);
      if (this.state !== 'idle' && this.running && this.neutralCanvas && !this._settingUp) {
        this._clampCamera();
        this.render();
      }
    }

    emit(type, data) {
      if (typeof this.onEvent === 'function') {
        try { this.onEvent(type, data || {}); } catch (e) { console.error(e); }
      }
    }

    /* ============================================================
       开局
       ============================================================ */
    start(config) {
      this._settingUp = true;
      const D = window.PaperData;
      this.config = config || {};
      this.mode = config.mode || D.MODES[0];
      this.map = config.map || D.MAPS[0];
      this.playerSkin = config.hero || D.SKINS[0];
      this.power = Object.assign({}, this.playerSkin.power || {});
      this.onEvent = config.onEvent || null;
      this.shakeEnabled = config.shake !== false;
      this.seed = config.seed || ((Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0);
      this.rng = mulberry32(this.seed);
      this.owner = new Uint8Array(N);
      this.trailAt = new Int16Array(N); this.trailAt.fill(-1);
      this.entities = []; this.byId = {};
      this.particles = []; this.texts = [];
      this.mapDirty = true;
      this.state = 'countdown';
      this.countdown = 3.0;
      this.lastCount = 3;
      this.matchTime = 0;
      this.coinsEarned = 0; this.gemsEarned = 0; this.kills = 0;
      this.won = false; this.endReason = '';
      this.shake = 0; this._hudTimer = 0;
      this._aiStamp = 0; this._aiSeen.fill(0);
      this.time = 0;
      this.resultSnapshot = null;

      this.resize();
      // 复用或创建缓存画布
      if (!this.cacheCanvas) {
        this.cacheCanvas = document.createElement('canvas');
        this.cacheCanvas.width = W * CC; this.cacheCanvas.height = H * CC;
        this.topCanvas = document.createElement('canvas');
        this.topCanvas.width = W * CC; this.topCanvas.height = H * CC;
        this.sideCanvas = document.createElement('canvas');
        this.sideCanvas.width = W * CC; this.sideCanvas.height = H * CC;
      }
      this._setupEntities();
      this._buildNeutralCache();
      this._rebuildTerritoryCaches();
      this.camTarget.x = this.player.x; this.camTarget.y = this.player.y;
      this.cam.x = this.player.x; this.cam.y = this.player.y;
      this._clampCamera(true);
      this._settingUp = false;

      if (!this.running) {
        this.running = true;
        this.lastFrame = 0;
        requestAnimationFrame(this._loop);
      }
      this.render();
      this.emit('setup', { mode: this.mode.id, map: this.map.id });
      this.emit('countdown', { value: 3 });
      this._emitHud();
    }

    stop() {
      this.running = false;
      this.state = 'idle';
    }

    _setupEntities() {
      const D = window.PaperData;
      const mode = this.mode;
      const rng = this.rng;
      let allSkins = D.SKINS;
      let botSkins = shuffle(allSkins.filter((s) => s.id !== this.playerSkin.id), rng);
      let skinCursor = 0;
      const nextSkin = () => botSkins[skinCursor++ % botSkins.length];
      const pal = D.PALETTE;
      const add = (opt) => {
        const id = this.entities.length + 1; // 0 保留给“中立”，玩家从 1 开始
        const colors = opt.isPlayer ? pal[0] : pal[opt.paletteIdx % pal.length];
        const palette = opt.isPlayer ? pal[0] : colors;
        const e = {
          id, name: opt.name, isPlayer: !!opt.isPlayer, team: opt.team || 0,
          skin: opt.skin, skinId: opt.skin.id, palette, paletteIdx: opt.paletteIdx,
          x: opt.cx, y: opt.cy, baseX: opt.cx, baseY: opt.cy,
          dir: { x: opt.dir.x, y: opt.dir.y }, queue: [],
          progress: 0, speed: opt.speed || 12, alive: true, active: false,
          trail: [], shieldTime: 0, kills: 0, territoryCount: 0,
          coinsEarned: 0, gemsEarned: 0, bestCapture: 0,
          eliminated: false, respawnTimer: 0, deathX: opt.cx, deathY: opt.cy,
          deathCause: null, killedBy: null, killerName: '',
          revivesLeft: 0, freeReviveLeft: 0,
          ai: { stage: 'roam', outLeft: 0, sideLeft: 0, turnSide: 1, lastDir: null }
        };
        if (opt.isPlayer) {
          e.speed = 12.3 * (1 + (this.power.speed || 0));
          e.revivesLeft = (mode.br ? 1 : 2) + (this.power.revive || 0);
          e.freeReviveLeft = this.power.freeRevive || 0;
        } else {
          e.speed = opt.speed;
        }
        this.entities.push(e);
        this.byId[id] = e;
        const r = 2 + (opt.isPlayer ? (this.power.base || 0) : 0);
        this._paintBase(e, opt.cx, opt.cy, r);
        return e;
      };

      const centerDir = (cx, cy, forceRight) => {
        if (forceRight) return { x: 1, y: 0 };
        const dx = W / 2 - cx, dy = H / 2 - cy;
        if (Math.abs(dx) >= Math.abs(dy)) return { x: dx >= 0 ? 1 : -1, y: 0 };
        return { x: 0, y: dy >= 0 ? 1 : -1 };
      };

      if (mode.teams) {
        const yellowSpots = [[0.5, 0.745], [0.24, 0.65], [0.78, 0.67]];
        const purpleSpots = [[0.5, 0.2], [0.18, 0.26], [0.82, 0.26]];
        const allyNames = shuffle(D.BOT_NAME_POOL.ally, rng);
        const enemyNames = shuffle(D.BOT_NAME_POOL.enemy, rng);
        // 玩家：黄队
        const p0 = { x: Math.round(yellowSpots[0][0] * W), y: Math.round(yellowSpots[0][1] * H) };
        this.player = add({ name: this.config.playerName || '纸片玩家', isPlayer: true, team: 0, skin: this.playerSkin, paletteIdx: 0, cx: p0.x, cy: p0.y, dir: { x: 1, y: 0 } });
        for (let i = 1; i < 3; i++) {
          const s = yellowSpots[i]; const cx = Math.round(s[0] * W), cy = Math.round(s[1] * H);
          add({ name: allyNames[i - 1], team: 0, skin: nextSkin(), paletteIdx: 0, cx, cy, dir: centerDir(cx, cy), speed: 8.7 + rng() * 1.5 });
        }
        for (let i = 0; i < 3; i++) {
          const s = purpleSpots[i]; const cx = Math.round(s[0] * W), cy = Math.round(s[1] * H);
          add({ name: enemyNames[i], team: 1, skin: nextSkin(), paletteIdx: 3, cx, cy, dir: centerDir(cx, cy), speed: 8.8 + rng() * 1.6 });
        }
      } else {
        const spots = [[0.5, 0.74], [0.14, 0.2], [0.5, 0.14], [0.86, 0.2], [0.14, 0.52], [0.86, 0.52], [0.22, 0.82], [0.78, 0.82]];
        const p0 = { x: Math.round(spots[0][0] * W), y: Math.round(spots[0][1] * H) };
        this.player = add({ name: this.config.playerName || '纸片玩家', isPlayer: true, team: 0, skin: this.playerSkin, paletteIdx: 0, cx: p0.x, cy: p0.y, dir: { x: 1, y: 0 } });
        const names = shuffle(D.BOT_NAME_POOL.classic, rng);
        const count = mode.players - 1;
        for (let i = 1; i <= count; i++) {
          const s = spots[i % spots.length];
          const cx = Math.round(s[0] * W), cy = Math.round(s[1] * H);
          add({ name: names[i - 1], team: 0, skin: nextSkin(), paletteIdx: i, cx, cy, dir: centerDir(cx, cy), speed: 8.5 + rng() * 1.8 });
        }
      }
      this.mapDirty = true;
    }

    _paintBase(e, cx, cy, r) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.abs(dx) === r && Math.abs(dy) === r) continue;
          const x = cx + dx, y = cy + dy;
          if (x < 0 || y < 0 || x >= W || y >= H) continue;
          const idx = idxOf(x, y);
          if (this.owner[idx] === e.id) continue;
          this._setOwner(idx, e.id);
        }
      }
      this.mapDirty = true;
    }

    _setOwner(idx, newOwner) {
      const prev = this.owner[idx];
      if (prev === newOwner) return prev;
      if (prev > 0 && this.byId[prev]) this.byId[prev].territoryCount--;
      this.owner[idx] = newOwner;
      if (newOwner > 0 && this.byId[newOwner]) this.byId[newOwner].territoryCount++;
      return prev;
    }

    _dissolveTerritory(e) {
      let count = 0;
      for (let i = 0; i < N; i++) {
        if (this.owner[i] === e.id) { this.owner[i] = 0; count++; }
      }
      e.territoryCount = 0;
      if (count) this.mapDirty = true;
      return count;
    }

    /* ============================================================
       输入和主循环
       ============================================================ */
    setDir(dx, dy) {
      if (this.state !== 'playing' || !this.player || !this.player.alive) return;
      if (!dx && !dy) return;
      const p = this.player;
      const q = p.queue;
      const base = q.length ? q[q.length - 1] : p.dir;
      if (dx === base.x && dy === base.y) return;
      if (dx === -base.x && dy === -base.y) return;
      if (q.length >= 2) q[1] = { x: dx, y: dy };
      else q.push({ x: dx, y: dy });
    }

    setDirAbsolute(dx, dy) {
      // 供摇杆使用：如果方向与当前预输入方向相同则忽略，交给 setDir 的合法性过滤
      this.setDir(dx, dy);
    }

    pause() {
      if (this.state === 'playing') { this.state = 'paused'; this.pausedFrom = 'playing'; return true; }
      return false;
    }
    resume() {
      if (this.state === 'paused') { this.state = 'playing'; return true; }
      return false;
    }
    freeze() { if (this.state === 'playing' || this.state === 'countdown' || this.state === 'paused' || this.state === 'dead') { this.state = 'over'; } }

    _loop(now) {
      if (!this.running) return;
      let dt = this.lastFrame ? (now - this.lastFrame) / 1000 : 0.016;
      this.lastFrame = now;
      dt = Math.min(0.05, Math.max(0, dt));
      this._tick(dt);
      this.render();
      requestAnimationFrame(this._loop);
    }

    _tick(dt) {
      this.time += dt;
      if (this.state === 'countdown') {
        this.countdown -= dt;
        const val = this.countdown > 2 ? 3 : this.countdown > 1 ? 2 : this.countdown > 0 ? 1 : 0;
        if (val !== this.lastCount) {
          this.lastCount = val;
          if (val >= 0) this.emit('countdown', { value: val });
        }
        if (this.countdown <= 0) {
          this.state = 'playing';
          this.emit('start');
        }
        this._updateEffects(dt);
        this._updateCamera(dt);
        return;
      }
      if (this.state === 'playing') {
        this.matchTime += dt;
        this._updateEntities(dt);
        this._updateEffects(dt);
        this._updateCamera(dt);
        this.shake *= Math.pow(0.0015, dt);
        this._hudTimer -= dt;
        if (this._hudTimer <= 0) { this._hudTimer = 0.1; this._emitHud(); }
        this._refreshCameraTarget();
        return;
      }
      if (this.state === 'won' || this.state === 'over') {
        this._updateEffects(dt);
        this._updateCamera(dt);
        this.shake *= Math.pow(0.0015, dt);
      }
    }

    _refreshCameraTarget() {
      const p = this.player;
      if (p) {
        if (p.alive) {
          const rx = p.x + p.dir.x * p.progress, ry = p.y + p.dir.y * p.progress;
          this.camTarget.x = rx; this.camTarget.y = ry;
        }
      }
    }

    _updateCamera(dt) {
      const p = this.player;
      if (p && p.alive) {
        const rx = p.x + p.dir.x * p.progress, ry = p.y + p.dir.y * p.progress;
        this.camTarget.x = rx; this.camTarget.y = ry;
      }
      const k = 1 - Math.exp(-9 * dt);
      this.cam.x += (this.camTarget.x - this.cam.x) * k;
      this.cam.y += (this.camTarget.y - this.cam.y) * k;
      this._clampCamera();
    }

    _clampCamera(snap) {
      const halfW = this.width / this.cellPx / 2, halfH = this.height / this.cellPx / 2;
      const pad = 2.1;
      let minX = halfW - pad, maxX = W - halfW + pad;
      let minY = halfH - pad, maxY = H - halfH + pad;
      if (minX > maxX) { minX = maxX = W / 2; }
      if (minY > maxY) { minY = maxY = H / 2; }
      this.camTarget.x = clamp(this.camTarget.x, minX, maxX);
      this.camTarget.y = clamp(this.camTarget.y, minY, maxY);
      if (snap) { this.cam.x = clamp(this.cam.x, minX, maxX); this.cam.y = clamp(this.cam.y, minY, maxY); }
      else {
        this.cam.x = clamp(this.cam.x, minX - 0.4, maxX + 0.4);
        this.cam.y = clamp(this.cam.y, minY - 0.4, maxY + 0.4);
      }
    }

    /* ============================================================
       移动与领地逻辑
       ============================================================ */
    _friendly(ownerId, e) {
      if (!ownerId) return false;
      if (ownerId === e.id) return true;
      if (!this.mode.teams) return false;
      const o = this.byId[ownerId];
      return !!(o && o.team === e.team);
    }

    _updateEntities(dt) {
      for (let i = 0; i < this.entities.length; i++) {
        if (this.state !== 'playing') break;
        const e = this.entities[i];
        if (!e.alive) {
          if (!e.eliminated && !this.mode.br && !e.isPlayer) {
            e.respawnTimer -= dt;
            if (e.respawnTimer <= 0) this._respawnBot(e);
          }
          continue;
        }
        if (e.shieldTime > 0) e.shieldTime = Math.max(0, e.shieldTime - dt);
        e.progress += e.speed * dt;
        let guard = 0;
        while (e.progress >= 1 && e.alive && guard++ < 8) {
          e.progress -= 1;
          const nx = e.x + e.dir.x, ny = e.y + e.dir.y;
          // 边界检查（出界即为撞墙）
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) {
            this._killEntity(e, 'wall', null, true);
            break;
          }
          e.x = nx; e.y = ny;
          this._onArrive(e, idxOf(nx, ny));
          if (!e.alive || this.state !== 'playing') break;
          this._chooseDirection(e);
        }
        if (!e.alive && this.state === 'playing' && e === this.player) break;
      }
    }

    _onArrive(e, idx) {
      const ownerId = this.owner[idx];
      // 自己的（或队友的）领地：若正在探索则闭合围地
      if (this._friendly(ownerId, e)) {
        if (e.trail.length) this._closeLoop(e, idx);
        return;
      }
      const tOwner = this.trailAt[idx];
      if (tOwner === e.id) {
        this._killEntity(e, 'self', null, true);
        return;
      }
      // 撞上别人的轨迹
      if (tOwner >= 0 && tOwner !== e.id) {
        const other = this.byId[tOwner];
        if (other && other.alive && !this._friendly(other.id, e)) {
          if (e.shieldTime > 0) {
            // 护盾穿过，不杀伤对手
          } else if (other.shieldTime > 0) {
            // 对手有护盾，无法淘汰
          } else {
            this._killEntity(other, 'trail', e);
            if (!e.alive) return;
          }
        }
      }
      // 敌方领地
      if (ownerId > 0 && !this._friendly(ownerId, e)) {
        if (e.shieldTime > 0) {
          // 护盾期间可穿越敌方领地并留下轨迹
          this._addTrail(e, e.x, e.y, idx);
          return;
        }
        const other = this.byId[ownerId];
        this._killEntity(e, 'territory', other);
        return;
      }
      // 中立格（或已被护盾穿过的敌方格）
      this._addTrail(e, e.x, e.y, idx);
    }

    _addTrail(e, x, y, idx) {
      if (this.trailAt[idx] >= 0 && this.trailAt[idx] !== e.id) {
        // 与友方轨迹重叠：保留自己的标记
      }
      this.trailAt[idx] = e.id;
      e.trail.push({ x, y, idx });
    }

    _clearTrail(e) {
      for (let i = 0; i < e.trail.length; i++) {
        const t = e.trail[i];
        if (this.trailAt[t.idx] === e.id) this.trailAt[t.idx] = -1;
      }
      e.trail.length = 0;
    }

    _chooseDirection(e) {
      if (e.isPlayer) {
        if (e.queue.length) {
          const nd = e.queue.shift();
          if (nd.x === -e.dir.x && nd.y === -e.dir.y) {
            // 忽略反向输入（极端情况）
          } else e.dir = nd;
        }
        return;
      }
      e.dir = this._botChooseDir(e);
    }

    /* ---------- 闭合围地 ---------- */
    _closeLoop(e, targetIdx) {
      const trail = e.trail;
      if (!trail.length) return;
      const visited = this.visited; visited.fill(0);
      const blocked = this.blocked;
      // 1. 把轨迹格转为自己的领地，并标记为 BFS 障碍
      let trailNew = 0;
      for (let i = 0; i < trail.length; i++) {
        const t = trail[i];
        blocked[t.idx] = 1;
        this.trailAt[t.idx] = -1;
        const prev = this._setOwner(t.idx, e.id);
        if (prev !== e.id) trailNew++;
      }
      // 2. 从地图边界开始 BFS，标记所有“外部”格子
      const q = this.queueBfs; let head = 0, tail = 0;
      const pushSeed = (idx) => {
        if (blocked[idx] || visited[idx]) return;
        visited[idx] = 1; q[tail++] = idx;
      };
      for (let x = 0; x < W; x++) { pushSeed(idxOf(x, 0)); pushSeed(idxOf(x, H - 1)); }
      for (let y = 0; y < H; y++) { pushSeed(idxOf(0, y)); pushSeed(idxOf(W - 1, y)); }
      while (head < tail) {
        const cur = q[head++];
        const cx = cur % W, cy = (cur / W) | 0;
        if (cx > 0) { const n = cur - 1; if (!blocked[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; } }
        if (cx < W - 1) { const n = cur + 1; if (!blocked[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; } }
        if (cy > 0) { const n = cur - W; if (!blocked[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; } }
        if (cy < H - 1) { const n = cur + W; if (!blocked[n] && !visited[n]) { visited[n] = 1; q[tail++] = n; } }
      }
      // 3. 未被访问且不是轨迹的格子 = 圈内区域
      let interior = 0, stolen = 0, totalNew = trailNew;
      const samples = [];
      let sampleTick = 0;
      for (let idx = 0; idx < N; idx++) {
        if (visited[idx] || blocked[idx]) continue;
        const prev = this.owner[idx];
        if (prev === e.id) continue;
        if (prev > 0 && this.byId[prev] && this.mode.teams && this.byId[prev].team === e.team) continue; // 队友领地保留
        // 内部格子全部收归己有
        this._setOwner(idx, e.id);
        interior++; totalNew++;
        if (prev > 0) stolen++;
        if ((sampleTick++ & 3) === 0 && samples.length < 70) samples.push({ x: idx % W, y: (idx / W) | 0 });
      }
      // 轨迹格若原本属于敌人，也算占领
      for (let i = 0; i < trail.length; i++) blocked[trail[i].idx] = 0;

      // 4. 找出被围住的敌人（头部或轨迹在圈内 / 踩到我们的新领地）
      const victims = [];
      if (this.mode === 'teams' || true) {
        for (let i = 0; i < this.entities.length; i++) {
          const o = this.entities[i];
          if (o === e || !o.alive || this._friendly(o.id, e)) continue;
          const hIdx = idxOf(clamp(o.x, 0, W - 1), clamp(o.y, 0, H - 1));
          let inside = visited[hIdx] === 0;
          if (!inside) {
            for (let j = 0; j < o.trail.length; j++) {
              if (visited[o.trail[j].idx] === 0) { inside = true; break; }
            }
          }
          // 正在移动的头部进入圈内也算
          if (!inside) {
            const fx = clamp(Math.round(o.x + o.dir.x * o.progress), 0, W - 1);
            const fy = clamp(Math.round(o.y + o.dir.y * o.progress), 0, H - 1);
            if (visited[idxOf(fx, fy)] === 0) inside = true;
          }
          if (inside) victims.push(o);
        }
      }

      // 5. 清理自己的轨迹
      e.trail.length = 0;
      this.mapDirty = true;
      e.bestCapture = Math.max(e.bestCapture, totalNew);
      this._spawnCaptureFx(e, totalNew, interior, samples);

      // 6. 奖励与事件（先结算围地，再处理被围住的敌人）
      if (totalNew > 0 && e.isPlayer) {
        const pw = this.power;
        let coins = Math.round((totalNew * 0.45 + (pw.captureFlat || 0)) * (1 + (pw.coins || 0)));
        coins = Math.max(1, coins);
        let gems = 0;
        if (pw.gemChance && this.rng() < pw.gemChance) gems = 1;
        this._award(coins, gems);
        this._addText(e.x, e.y - 1.6, '+' + totalNew + ' 格', e.palette.top, 860, totalNew >= 40 ? 1.15 : 0.85);
        this.emit('capture', {
          cells: totalNew, interior, stolen, coins, gems,
          percent: this.getPlayerPercent(), big: totalNew >= 70,
          samples: samples.slice(0, 10)
        });
      }

      // 7. 击杀被围住的敌人
      for (let i = 0; i < victims.length; i++) {
        if (victims[i].alive) this._killEntity(victims[i], 'enclosed', e);
      }
      this._checkDominance();
      this._emitHud();
    }

    _award(coins, gems) {
      this.coinsEarned += coins || 0;
      this.gemsEarned += gems || 0;
      if (this.player) {
        this.player.coinsEarned += coins || 0;
        this.player.gemsEarned += gems || 0;
      }
    }

    /* ---------- 淘汰 ---------- */
    _killEntity(e, cause, by, force) {
      if (!e.alive) return;
      if (!force && e.shieldTime > 0) return;
      const rx = e.x + e.dir.x * e.progress, ry = e.y + e.dir.y * e.progress;
      e.deathX = rx; e.deathY = ry;
      e.deathCause = cause; e.killedBy = by ? by.id : null; e.killerName = by ? by.name : '';
      e.alive = false; e.progress = 0; e.queue.length = 0;
      this._clearTrail(e);
      this._spawnExplosion(rx, ry, e.palette.top, e.palette.light);
      this._addShake(0.7);

      if (e.isPlayer) {
        this.state = 'dead';
        this.emit('playerDied', this._deathPayload(e, by, cause));
        this._emitHud();
        return;
      }

      // 机器人被淘汰
      let coinReward = 0;
      if (by && by !== e && by.alive) {
        by.kills++;
        if (by.isPlayer) {
          coinReward = 12 + (this.power.killCoins || 0);
          this.kills++;
          this._award(coinReward, 0);
          this._addText(rx, ry - 2.0, '淘汰 ' + e.name, '#FFD43B', 900, 1.1);
        }
      }
      const escortClear = this._dissolveTerritory(e);
      e.eliminated = this.mode.br;
      e.respawnTimer = this.mode.br ? 0 : (2.3 + this.rng() * 1.4);
      this.mapDirty = true;
      this.emit('kill', {
        victimName: e.name, victimHero: e.skinId, victimColor: e.palette.top,
        byPlayer: !!(by && by.isPlayer), killerName: by ? by.name : '',
        killerHero: by ? by.skinId : '', coins: coinReward, cause, x: rx, y: ry,
        cleared: escortClear
      });
      // 淘汰赛：所有对手出局 -> 立即获胜
      if (this.mode.br && this.player.alive) {
        const others = this.entities.filter((o) => o !== this.player && !o.eliminated && o.alive);
        if (others.length === 0) this._winGame('last');
      }
      this._emitHud();
    }

    _deathPayload(e, by, cause) {
      let causeText = '';
      if (cause === 'wall') causeText = '撞上了地图边界';
      else if (cause === 'self') causeText = '不小心碰到了自己的轨迹';
      else if (cause === 'trail') causeText = '被 ' + (by ? by.name : '对手') + ' 截断了轨迹';
      else if (cause === 'territory') causeText = '撞上了 ' + (by ? by.name : '对手') + ' 的领地';
      else if (cause === 'enclosed') causeText = '被 ' + (by ? by.name : '对手') + ' 围困吞并';
      return {
        cause, causeText, killerName: by ? by.name : '', killerHero: by ? by.skinId : '',
        percent: this.getPlayerPercent(), kills: e.kills, cells: e.territoryCount,
        revive: this.getReviveInfo(), time: this.matchTime
      };
    }

    getReviveInfo() {
      const p = this.player;
      const cost = Math.max(1, 2 - (this.power.reviveDiscount || 0));
      return { freeLeft: p ? p.freeReviveLeft : 0, revivesLeft: p ? p.revivesLeft : 0, cost };
    }

    revivePlayer(useFree) {
      const p = this.player;
      if (!p || p.alive || this.state !== 'dead') return false;
      if (p.revivesLeft <= 0) return false;
      if (useFree) {
        if (p.freeReviveLeft <= 0) return false;
        p.freeReviveLeft--;
      }
      p.revivesLeft--;
      const pos = this._findOwnRespawn(p);
      p.x = pos.x; p.y = pos.y; p.baseX = pos.x; p.baseY = pos.y;
      p.dir = pos.dir; p.queue = []; p.progress = 0; p.alive = true;
      p.shieldTime = 2.8 + (this.power.shield || 0);
      p.deathCause = null; p.killerName = '';
      this._clearTrail(p);
      this.state = 'playing';
      this._spawnRing(pos.x + 0.5, pos.y + 0.5, '#5FE0FF', 1.2);
      this._addText(pos.x, pos.y - 1.8, '护盾生效！', '#8FF3FF', 920, 1.05);
      this.emit('revive', { cost: useFree ? 0 : this.getReviveInfo().cost, free: !!useFree, shield: p.shieldTime });
      this._emitHud();
      return true;
    }

    _findOwnRespawn(p) {
      const cx = clamp(Math.round(p.baseX), 2, W - 3), cy = clamp(Math.round(p.baseY), 2, H - 3);
      let best = null, bestScore = -1;
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const idx = idxOf(x, y);
          if (this.owner[idx] !== p.id) continue;
          let friendlyNeighbors = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const n = idxOf(clamp(x + dx, 0, W - 1), clamp(y + dy, 0, H - 1));
            if (this._friendly(this.owner[n], p)) friendlyNeighbors++;
          }
          const dist = Math.abs(x - cx) + Math.abs(y - cy);
          const score = friendlyNeighbors * 10 - dist * 0.15 + this.rng() * 2;
          if (score > bestScore) { bestScore = score; best = { x, y }; }
        }
      }
      if (!best) best = { x: cx, y: cy };
      let dir = { x: 1, y: 0 };
      const dx = W / 2 - best.x, dy = H / 2 - best.y;
      if (Math.abs(dy) > Math.abs(dx)) dir = { x: 0, y: dy >= 0 ? 1 : -1 };
      else dir = { x: dx >= 0 ? 1 : -1, y: 0 };
      // 避免朝向边界
      const nx = best.x + dir.x, ny = best.y + dir.y;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) dir = { x: -dir.x, y: -dir.y };
      return { x: best.x, y: best.y, dir };
    }

    _respawnBot(e) {
      for (let attempt = 0; attempt < 260; attempt++) {
        const x = 5 + Math.floor(this.rng() * (W - 10));
        const y = 5 + Math.floor(this.rng() * (H - 10));
        if (!this._spotFree(x, y, 2, e)) {
          if (attempt > 180) {
            const okSmall = this._spotFree(x, y, 1, e);
            if (okSmall) { this._doBotRespawn(e, x, y, 1); return; }
          }
          continue;
        }
        this._doBotRespawn(e, x, y, 2);
        return;
      }
      e.respawnTimer = 1.2;
    }

    _spotFree(cx, cy, r, e) {
      // 需要全部为中立格，且远离其他存活实体
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) === r && Math.abs(dy) === r) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return false;
        const idx = idxOf(x, y);
        if (this.owner[idx] !== 0 || this.trailAt[idx] >= 0) return false;
      }
      for (let i = 0; i < this.entities.length; i++) {
        const o = this.entities[i];
        if (o === e || !o.alive) continue;
        const dx = o.x - cx, dy = o.y - cy;
        if (dx * dx + dy * dy < (r + 8) * (r + 8)) return false;
      }
      return true;
    }

    _doBotRespawn(e, x, y, r) {
      e.alive = true; e.active = true; e.x = x; e.y = y; e.baseX = x; e.baseY = y;
      e.progress = 0; e.queue = []; e.trail = [];
      const dx = W / 2 - x, dy = H / 2 - y;
      if (Math.abs(dx) >= Math.abs(dy)) e.dir = { x: dx >= 0 ? 1 : -1, y: 0 };
      else e.dir = { x: 0, y: dy >= 0 ? 1 : -1 };
      e.shieldTime = 2.2;
      e.ai.stage = 'roam';
      e.ai.outLeft = 0; e.ai.sideLeft = 0;
      this._paintBase(e, x, y, r);
      this._spawnRing(x + 0.5, y + 0.5, e.palette.light, 1.0);
      this.mapDirty = true;
    }

    /* ============================================================
       机器人 AI
       ============================================================ */
    _botInfo(e, d) {
      const nx = e.x + d.x, ny = e.y + d.y;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) return { ok: false, type: 'wall', d };
      const idx = idxOf(nx, ny);
      const o = this.owner[idx];
      if (this._friendly(o, e)) return { ok: true, type: 'home', d, idx };
      if (this.trailAt[idx] === e.id) return { ok: false, type: 'self', d, idx };
      if (o > 0) return { ok: false, type: 'enemyLand', d, idx };
      if (this.trailAt[idx] >= 0) return { ok: true, type: 'trail', d, idx };
      return { ok: true, type: 'neutral', d, idx };
    }

    _botChooseDir(e) {
      const ai = e.ai;
      const rng = this.rng;
      const onLand = e.trail.length === 0;
      const infos = DIRS.map((d) => this._botInfo(e, d));
      const reverse = (d) => d.x === -e.dir.x && d.y === -e.dir.y;

      if (onLand) {
        ai.stage = 'roam';
        let best = null, bestScore = -1e9;
        for (let i = 0; i < 4; i++) {
          const info = infos[i], d = info.d;
          if (!info.ok) continue;
          if (reverse(d)) continue;
          let score = 0;
          if (info.type === 'neutral' || info.type === 'trail') {
            score = 34 + rng() * 7 + (d.x === e.dir.x && d.y === e.dir.y ? 4 : 0);
          } else {
            // 在自家领地上：朝最近的领地边缘 / 空地前进
            let nearOpen = 0, nearEnemy = 0;
            for (let step = 2; step <= 7; step++) {
              const x = e.x + d.x * step, y = e.y + d.y * step;
              if (x < 0 || y < 0 || x >= W || y >= H) break;
              const o = this.owner[idxOf(x, y)];
              if (o === 0) nearOpen += (8 - step) * 2.2;
              else if (!this._friendly(o, e)) nearEnemy += (8 - step) * 1.6;
            }
            score = nearOpen - nearEnemy * 0.35 + (d.x === e.dir.x && d.y === e.dir.y ? 3.5 : 0) + rng() * 2.6;
          }
          if (score > bestScore) { bestScore = score; best = info; }
        }
        if (!best) {
          // 只能掉头
          best = infos.find((x) => x.ok) || infos[0];
        }
        if (best.type === 'neutral' || best.type === 'trail') {
          ai.stage = 'out';
          ai.outLeft = 2 + Math.floor(rng() * 5) + Math.min(3, Math.floor(e.territoryCount / 160));
          ai.turnSide = rng() < 0.5 ? 1 : -1;
          ai.sideLeft = 2 + Math.floor(rng() * 5);
        }
        return best.d;
      }

      // ===== 已在领地外（留下轨迹） =====
      if (ai.stage === 'out') {
        const fwdInfo = infos.find((x) => x.d.x === e.dir.x && x.d.y === e.dir.y);
        if (fwdInfo && fwdInfo.type === 'home') return fwdInfo.d;
        if (ai.outLeft > 0 && fwdInfo && fwdInfo.ok) {
          ai.outLeft--;
          return fwdInfo.d;
        }
        // 走到预定长度或前方受阻：尝试侧转
        const side = { x: -e.dir.y * ai.turnSide, y: e.dir.x * ai.turnSide };
        let sideInfo = this._botInfo(e, side);
        if (!sideInfo.ok || sideInfo.type === 'home') {
          const otherSide = { x: -side.x, y: -side.y };
          const oi = this._botInfo(e, otherSide);
          if (oi.ok && oi.type !== 'home') { ai.turnSide *= -1; sideInfo = oi; }
        }
        if (sideInfo.ok && sideInfo.type !== 'home') {
          ai.stage = 'side';
          ai.sideLeft = Math.max(1, ai.sideLeft - 1);
          return sideInfo.d;
        }
        ai.stage = 'back';
      } else if (ai.stage === 'side') {
        const side = { x: -e.dir.y * ai.turnSide, y: e.dir.x * ai.turnSide };
        const sideInfo = this._botInfo(e, side);
        if (ai.sideLeft > 0 && sideInfo.ok && sideInfo.type !== 'home') {
          ai.sideLeft--;
          return sideInfo.d;
        }
        // 也可以提前往自己的领地方向折返
        ai.stage = 'back';
      }

      // ===== 返回自家领地（BFS 最短路径） =====
      const step = this._botFindHomeStep(e);
      if (step) return step;
      // 兜底：选择安全方向
      let fb = infos.find((x) => x.ok && !reverse(x.d) && x.type !== 'trail');
      if (!fb) fb = infos.find((x) => x.ok && x.d.x === e.dir.x && x.d.y === e.dir.y);
      if (!fb) fb = infos.find((x) => x.ok);
      if (fb) return fb.d;
      return e.dir;
    }

    _botFindHomeStep(e) {
      const stamp = ++this._aiStamp;
      const seen = this._aiSeen, first = this.aiFirst, q = this.queueBfs;
      seen[idxOf(e.x, e.y)] = stamp;
      let head = 0, tail = 0;
      q[tail++] = idxOf(e.x, e.y);
      const order = [0, 1, 2, 3].map((i) => DIRS[i]);
      // 方向顺序：优先直行、左右，最后掉头（掉头会撞自己轨迹，自动被过滤）
      const rev = (d) => d.x === -e.dir.x && d.y === -e.dir.y;
      order.sort((a, b) => {
        const pa = (a.x === e.dir.x && a.y === e.dir.y) ? 0 : rev(a) ? 2 : 1;
        const pb = (b.x === e.dir.x && b.y === e.dir.y) ? 0 : rev(b) ? 2 : 1;
        return pa - pb;
      });
      let expanded = 0;
      while (head < tail && expanded++ < 3200) {
        const cur = q[head++];
        const cx = cur % W, cy = (cur / W) | 0;
        for (let k = 0; k < 4; k++) {
          const d = order[k];
          const nx = cx + d.x, ny = cy + d.y;
          if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const ni = idxOf(nx, ny);
          if (seen[ni] === stamp) continue;
          if (this.trailAt[ni] === e.id) continue; // 自己/队友的轨迹不可走
          const o = this.owner[ni];
          if (this._friendly(o, e)) {
            // 找到回家的第一步
            if (cur === q[0]) return d;
            return DIRS[first[cur]] || d;
          }
          if (o > 0) continue; // 敌方领地不可走
          // 中立格或敌方轨迹（可以踩上去淘汰对手）
          seen[ni] = stamp;
          first[ni] = cur === q[0] ? DIRS.indexOf(d) : first[cur];
          q[tail++] = ni;
        }
      }
      return null;
    }

    /* ============================================================
       胜负与统计
       ============================================================ */
    getPlayerPercent() {
      const p = this.player;
      if (!p) return 0;
      if (this.mode.teams) {
        let c = 0;
        for (const e of this.entities) if (e.team === p.team) c += e.territoryCount;
        return (c / N) * 100;
      }
      return (p.territoryCount / N) * 100;
    }

    _enemyPercent() {
      const p = this.player;
      if (!p) return 0;
      if (this.mode.teams) {
        let c = 0;
        for (const e of this.entities) if (e.team !== p.team) c += e.territoryCount;
        return (c / N) * 100;
      }
      let max = 0;
      for (const e of this.entities) if (e !== p) max = Math.max(max, (e.territoryCount / N) * 100);
      return max;
    }

    _checkDominance() {
      if (this.state !== 'playing') return;
      const pp = this.getPlayerPercent();
      if (pp >= 99.999) { this._winGame('map'); return; }
      if (this._enemyPercent() >= 99.999) this._loseGame('enemyMap');
    }

    _winGame(reason) {
      if (this.state === 'won' || this.state === 'over') return;
      if (this.state === 'dead') return;
      this.state = 'won';
      this.won = true;
      this.endReason = reason;
      this._addShake(1.2);
      this.emit('win', {
        reason, percent: this.getPlayerPercent(), kills: this.kills,
        cells: this.player.territoryCount, time: this.matchTime,
        coins: this.coinsEarned, gems: this.gemsEarned
      });
      this._emitHud();
    }

    _loseGame(reason) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.won = false;
      this.endReason = reason;
      this.emit('lose', { reason, percent: this.getPlayerPercent() });
      this._emitHud();
    }

    getHudData() {
      const p = this.player;
      const rows = this.entities.map((e) => ({
        id: e.id, name: e.name, isPlayer: e.isPlayer, hero: e.skinId,
        color: e.palette.top, colorDark: e.palette.dark, team: e.team,
        alive: e.alive, eliminated: e.eliminated,
        pct: (e.territoryCount / N) * 100, kills: e.kills, cells: e.territoryCount
      }));
      rows.sort((a, b) => (b.pct - a.pct) || (b.kills - a.kills) || (Number(b.alive) - Number(a.alive)));
      rows.forEach((r, i) => { r.rank = i + 1; });
      const teamScores = {};
      if (this.mode.teams) {
        teamScores[0] = rows.filter((r) => r.team === 0).reduce((s, r) => s + r.pct, 0);
        teamScores[1] = rows.filter((r) => r.team === 1).reduce((s, r) => s + r.pct, 0);
      }
      const pct = this.getPlayerPercent();
      return {
        mode: this.mode.id, map: this.map.id, time: this.matchTime,
        percent: pct, rows, teamScores, totalCells: N,
        player: p ? {
          alive: p.alive, shield: p.shieldTime, kills: p.kills,
          cells: p.territoryCount, color: p.palette.top,
          revive: this.getReviveInfo()
        } : null,
        leader: rows[0] || null
      };
    }

    _emitHud() { this.emit('hud', this.getHudData()); }

    getResults() {
      const p = this.player;
      const N2 = N;
      const rows = this.entities.map((e) => {
        let teamPct = 0;
        if (this.mode.teams) {
          teamPct = this.entities.filter((o) => o.team === e.team).reduce((s, o) => s + o.territoryCount, 0) / N2 * 100;
        }
        return {
          id: e.id, name: e.isPlayer ? (this.config.playerName || '纸片玩家') : e.name,
          isPlayer: e.isPlayer, hero: e.skinId, color: e.palette.top, colorDark: e.palette.dark,
          team: e.team, alive: e.alive, eliminated: e.eliminated, kills: e.kills,
          cells: e.territoryCount, pct: (e.territoryCount / N2) * 100,
          teamPct, teamName: this.mode.teams ? (e.team === 0 ? '黄队' : '紫队') : ''
        };
      });
      if (this.mode.teams) {
        rows.sort((a, b) => (b.teamPct - a.teamPct) || (b.pct - a.pct) || (b.kills - a.kills));
      } else if (this.mode.br) {
        rows.sort((a, b) => (Number(b.alive) - Number(a.alive)) || (b.pct - a.pct) || (b.kills - a.kills));
      } else {
        rows.sort((a, b) => (b.pct - a.pct) || (b.kills - a.kills));
      }
      rows.forEach((r, i) => { r.rank = i + 1; });
      const playerRow = rows.find((r) => r.isPlayer) || rows[0];
      const teamScores = this.mode.teams ? {
        0: rows.filter((r) => r.team === 0).reduce((s, r) => s + r.pct, 0),
        1: rows.filter((r) => r.team === 1).reduce((s, r) => s + r.pct, 0)
      } : null;
      return {
        rows, playerRow, modeId: this.mode.id, mapId: this.map.id,
        teamScores, percent: this.getPlayerPercent(), kills: this.kills,
        cells: p ? p.territoryCount : 0, time: this.matchTime,
        coins: this.coinsEarned, gems: this.gemsEarned,
        won: this.won, reason: this.endReason, totalCells: N2
      };
    }

    /* ============================================================
       粒子与特效
       ============================================================ */
    _addShake(v) {
      if (!this.shakeEnabled) return;
      this.shake = Math.min(1.6, this.shake + v);
    }

    _addText(x, y, text, color, size, scale) {
      this.texts.push({ x, y, text, color: color || '#FFD43B', size: size || 900, scale: scale || 1, life: 1.15, maxLife: 1.15, vy: -1.15 });
    }

    _spawnBurst(x, y, color, count, opt) {
      const o = opt || {};
      for (let i = 0; i < count; i++) {
        const a = this.rng() * TAU, sp = (o.speed || 3.2) * (0.35 + this.rng() * 0.85);
        this.particles.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up || 1.0),
          life: 0.45 + this.rng() * (o.life || 0.45), maxLife: 0.9,
          size: (o.size || 0.16) * (0.6 + this.rng() * 0.9), color: Array.isArray(color) ? color[Math.floor(this.rng() * color.length)] : color,
          kind: o.kind || (this.rng() < 0.45 ? 'confetti' : 'circle'), rot: this.rng() * TAU, vr: (this.rng() - 0.5) * 12, gravity: o.gravity != null ? o.gravity : 4.5
        });
      }
    }

    _spawnRing(x, y, color, size) {
      this.particles.push({ x, y, vx: 0, vy: 0, life: 0.55, maxLife: 0.55, size: size || 1, color: color || '#FFFFFF', kind: 'ring', rot: 0, vr: 0, gravity: 0 });
    }

    _spawnCaptureFx(e, total, interior, samples) {
      const pal = e.palette;
      this._spawnRing(e.x + 0.5, e.y + 0.5, pal.light, 0.8 + Math.min(1.4, total / 120));
      this._spawnBurst(e.x + 0.5, e.y + 0.5, [pal.light, pal.top, '#FFFFFF', '#FFE45C'], total >= 70 ? 26 : 14, { speed: total >= 70 ? 4.6 : 3.2, life: 0.6, size: 0.17 });
      if (samples && samples.length) {
        const cnt = Math.min(samples.length, total >= 70 ? 8 : 4);
        for (let i = 0; i < cnt; i++) {
          const s = samples[Math.floor(this.rng() * samples.length)];
          this._spawnBurst(s.x + 0.5, s.y + 0.5, [pal.light, '#FFFFFF', pal.top], 3, { speed: 1.8, up: 0.6, life: 0.35, size: 0.13, gravity: 2.0 });
        }
      }
      if (e.isPlayer && total >= 70) this._addShake(0.45);
    }

    _spawnExplosion(x, y, color, light) {
      this._spawnRing(x + 0.5, y + 0.5, '#FFFFFF', 1.3);
      this._spawnRing(x + 0.5, y + 0.5, color, 0.8);
      this._spawnBurst(x + 0.5, y + 0.5, [color, light || color, '#FFFFFF', '#FFE45C', '#FF8A3D'], 30, { speed: 5.2, life: 0.7, size: 0.22, gravity: 6 });
    }

    _updateEffects(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        if (p.kind !== 'ring') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          p.vy += (p.gravity || 0) * dt;
          p.vx *= Math.pow(0.2, dt);
          p.rot += p.vr * dt;
        }
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.life -= dt;
        t.y += t.vy * dt;
        t.vy *= Math.pow(0.25, dt);
        if (t.life <= 0) this.texts.splice(i, 1);
      }
    }

    /* ============================================================
       地图缓存绘制
       ============================================================ */
    _buildNeutralCache() {
      const th = this.map.theme;
      const c = this.cacheCanvas.getContext('2d');
      const w = W * CC, h = H * CC;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.clearRect(0, 0, w, h);
      c.fillStyle = th.base;
      c.fillRect(0, 0, w, h);
      const seed = this.map.id.split('').reduce((s, ch) => s + ch.charCodeAt(0), 7);
      const rng = mulberry32(seed * 97 + 13);

      // 柔和大色块
      for (let i = 0; i < 14; i++) {
        const x = rng() * w, y = rng() * h, r = (0.07 + rng() * 0.13) * w;
        c.save();
        c.globalAlpha = 0.55;
        const col = rng() < 0.5 ? th.blobA : th.blobB;
        const g = c.createRadialGradient(x, y, r * 0.1, x, y, r);
        g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
        c.restore();
      }

      // 主题花纹
      if (th.pattern === 'sprinkles') {
        const cols = ['#FFB0CE', '#FFD86B', '#8FDDFF', '#B9A2FF', '#93E6BD', '#FF9E7A'];
        for (let i = 0; i < 240; i++) {
          const x = rng() * w, y = rng() * h, len = 16 + rng() * 22, a = rng() * TAU;
          c.save(); c.globalAlpha = 0.42;
          c.translate(x, y); c.rotate(a);
          c.strokeStyle = cols[Math.floor(rng() * cols.length)]; c.lineWidth = 6; c.lineCap = 'round';
          c.beginPath(); c.moveTo(-len / 2, 0); c.lineTo(len / 2, 0); c.stroke();
          c.restore();
        }
      } else if (th.pattern === 'paper') {
        for (let i = 0; i < 22; i++) {
          const x = rng() * w, y = rng() * h, s = 26 + rng() * 36;
          c.save(); c.globalAlpha = 0.55;
          polyC(c, [[x, y - s], [x + s, y + s * 0.7], [x - s * 0.9, y + s * 0.8]], i % 2 ? '#FFFFFF' : '#DCEEFF');
          c.restore();
        }
        c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 2;
        for (let x = 0; x < w; x += CC * 6) { c.beginPath(); c.moveTo(x + 0.5, 0); c.lineTo(x + 0.5, h); c.stroke(); }
        for (let y = 0; y < h; y += CC * 6) { c.beginPath(); c.moveTo(0, y + 0.5); c.lineTo(w, y + 0.5); c.stroke(); }
      } else if (th.pattern === 'stars') {
        for (let i = 0; i < 160; i++) {
          const x = rng() * w, y = rng() * h, s = 3 + rng() * 10;
          c.save(); c.globalAlpha = 0.2 + rng() * 0.45;
          c.fillStyle = rng() < 0.3 ? '#9B8CFF' : rng() < 0.5 ? '#5FE0FF' : '#FFFFFF';
          c.beginPath();
          for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rad = k % 2 ? s * 0.3 : s; const px = x + Math.cos(a) * rad, py = y + Math.sin(a) * rad; k ? c.lineTo(px, py) : c.moveTo(px, py); }
          c.closePath(); c.fill(); c.restore();
        }
        for (let i = 0; i < 30; i++) {
          c.save(); c.globalAlpha = 0.14; c.strokeStyle = '#5FE0FF'; c.lineWidth = 3;
          c.strokeRect(rng() * w, rng() * h, 60 + rng() * 140, 40 + rng() * 90);
          c.restore();
        }
      } else if (th.pattern === 'dunes') {
        for (let i = 0; i < 26; i++) {
          const y = rng() * h, amp = 18 + rng() * 30, len = 200 + rng() * 300, x = rng() * w;
          c.save(); c.globalAlpha = 0.4; c.strokeStyle = i % 2 ? '#F4C36E' : '#FFF6DD'; c.lineWidth = 6 + rng() * 6; c.lineCap = 'round';
          c.beginPath(); c.moveTo(x - len / 2, y);
          c.bezierCurveTo(x - len / 4, y - amp, x + len / 4, y + amp, x + len / 2, y);
          c.stroke(); c.restore();
        }
        for (let i = 0; i < 26; i++) {
          const x = rng() * w, y = rng() * h, r = 8 + rng() * 12;
          c.save(); c.globalAlpha = 0.55;
          c.fillStyle = '#E6AD55'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
          c.fillStyle = '#F8D187'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, TAU); c.fill();
          c.restore();
        }
      }

      // 纸面方格
      c.strokeStyle = th.grid; c.lineWidth = 2;
      for (let x = 0; x <= W; x++) { c.beginPath(); c.moveTo(x * CC + 0.5, 0); c.lineTo(x * CC + 0.5, h); c.stroke(); }
      for (let y = 0; y <= H; y++) { c.beginPath(); c.moveTo(0, y * CC + 0.5); c.lineTo(w, y * CC + 0.5); c.stroke(); }

      // 地图内边缘高光/阴影
      const eg = c.createLinearGradient(0, 0, 0, h);
      eg.addColorStop(0, 'rgba(255,255,255,.22)'); eg.addColorStop(0.12, 'rgba(255,255,255,0)'); eg.addColorStop(0.88, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.07)');
      c.fillStyle = eg; c.fillRect(0, 0, w, h);
      this.neutralCanvas = this.cacheCanvas;
    }

    _rebuildTerritoryCaches() {
      const top = this.topCanvas.getContext('2d');
      const side = this.sideCanvas.getContext('2d');
      const w = W * CC, h = H * CC;
      top.setTransform(1, 0, 0, 1, 0, 0); side.setTransform(1, 0, 0, 1, 0, 0);
      top.clearRect(0, 0, w, h); side.clearRect(0, 0, w, h);
      top.globalCompositeOperation = 'source-over';
      const paths = {};
      const owner = this.owner;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;
          const o = owner[idx];
          if (!o) continue;
          const e = this.byId[o];
          if (!e) continue;
          const px = x * CC, py = y * CC;
          top.fillStyle = e.palette.top;
          top.fillRect(px, py, CC + 0.5, CC + 0.5);
          side.fillStyle = e.palette.side;
          side.fillRect(px - 0.5, py - 0.5, CC + 1, CC + 1);
          let path = paths[o]; if (!path) path = paths[o] = new Path2D();
          // 上边界
          if (y === 0 || owner[idx - W] !== o) { path.moveTo(px, py); path.lineTo(px + CC, py); }
          // 下边界
          if (y === H - 1 || owner[idx + W] !== o) { path.moveTo(px, py + CC); path.lineTo(px + CC, py + CC); }
          // 左边界
          if (x === 0 || owner[idx - 1] !== o) { path.moveTo(px, py); path.lineTo(px, py + CC); }
          // 右边界
          if (x === W - 1 || owner[idx + 1] !== o) { path.moveTo(px + CC, py); path.lineTo(px + CC, py + CC); }
        }
      }
      // 纸张斜纹，只作用于领地上
      top.save();
      top.globalCompositeOperation = 'source-atop';
      top.strokeStyle = 'rgba(255,255,255,.12)'; top.lineWidth = CC * 0.24;
      const step = CC * 2.3;
      for (let d = -h; d < w + h; d += step) {
        top.beginPath(); top.moveTo(d, 0); top.lineTo(d + h, h); top.stroke();
      }
      top.strokeStyle = 'rgba(255,255,255,.08)'; top.lineWidth = 2;
      for (let y = 0; y <= H; y++) {
        top.beginPath(); top.moveTo(0, y * CC + 0.5); top.lineTo(w, y * CC + 0.5); top.stroke();
      }
      top.restore();
      // 边界描边
      for (const key of Object.keys(paths)) {
        const e = this.byId[key]; if (!e) continue;
        top.strokeStyle = e.palette.dark;
        top.lineWidth = Math.max(3, CC * 0.13);
        top.lineJoin = 'round'; top.lineCap = 'round';
        top.stroke(paths[key]);
      }
      this.mapDirty = false;
    }

    /* ============================================================
       渲染
       ============================================================ */
    render() {
      if (!this.ctx || this.state === 'idle') return;
      const ctx = this.ctx;
      const w = this.width, h = this.height, dpr = this.dpr, s = this.cellPx;
      if (this.mapDirty) this._rebuildTerritoryCaches();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const th = this.map.theme;
      // 地图外背景
      const bg = ctx.createLinearGradient(0, 0, w, h);
      bg.addColorStop(0, th.sky1); bg.addColorStop(1, th.sky2);
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 外部点状装饰
      const rng = mulberry32(91);
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 36; i++) {
        const x = rng() * w, y = rng() * h, r = 2 + rng() * 7;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
      ctx.restore();

      let shx = 0, shy = 0;
      if (this.shake > 0.02) {
        shx = (Math.random() - 0.5) * this.shake * s * 0.42;
        shy = (Math.random() - 0.5) * this.shake * s * 0.42;
      }
      const ox = w / 2 - this.cam.x * s + shx;
      const oy = h / 2 - this.cam.y * s + shy;
      const mw = W * s, mh = H * s, rad = s * 2.4;

      ctx.save();
      ctx.translate(ox, oy);
      // 地图投影
      ctx.save();
      ctx.shadowColor = 'rgba(10,30,80,.35)'; ctx.shadowBlur = 28; ctx.shadowOffsetY = s * 0.6;
      roundRectPath(ctx, 0, 0, mw, mh, rad);
      ctx.fillStyle = this.map.side; ctx.fill();
      ctx.restore();
      // 岛屿厚度
      roundRectPath(ctx, 0, 0, mw, mh, rad);
      ctx.fillStyle = this.map.side; ctx.fill();

      // 裁切进地图
      ctx.save();
      roundRectPath(ctx, 0, 0, mw, mh, rad); ctx.clip();
      ctx.drawImage(this.neutralCanvas, 0, 0, W * CC, H * CC, 0, 0, mw, mh);
      // 领地立体侧边 + 顶面
      ctx.drawImage(this.sideCanvas, 0, 0, W * CC, H * CC, s * 0.10, s * 0.24, mw, mh);
      ctx.drawImage(this.topCanvas, 0, 0, W * CC, H * CC, 0, 0, mw, mh);
      // 轨迹
      for (let i = 0; i < this.entities.length; i++) {
        const e = this.entities[i];
        if (e.alive && e.trail.length) this._drawTrail(ctx, e);
      }
      // 粒子（地图内）
      this._drawParticles(ctx, false);
      // 角色
      this._drawEntities(ctx);
      ctx.restore();

      // 地图边缘描边
      roundRectPath(ctx, 1.5, 1.5, mw - 3, mh - 3, rad);
      ctx.strokeStyle = 'rgba(255,255,255,.72)'; ctx.lineWidth = Math.max(2, s * 0.13); ctx.stroke();
      roundRectPath(ctx, 0, 0, mw, mh, rad);
      ctx.strokeStyle = this.map.side; ctx.lineWidth = Math.max(3, s * 0.16); ctx.stroke();

      // 浮动文字
      this._drawFloatingTexts(ctx);
      // 名字与提示文字（不受地图裁切）
      this._drawNameLabels(ctx);
      ctx.restore();

      // 倒计时时轻微暗角
      if (this.state === 'countdown') {
        ctx.save();
        const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
        vg.addColorStop(0, 'rgba(8,20,60,0)'); vg.addColorStop(1, 'rgba(8,20,60,.28)');
        ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
    }

    _renderPos(e) {
      if (!e.alive) return { x: e.deathX != null ? e.deathX : e.x, y: e.deathY != null ? e.deathY : e.y };
      return { x: e.x + e.dir.x * e.progress, y: e.y + e.dir.y * e.progress };
    }

    _drawTrail(ctx, e) {
      const s = this.cellPx, pal = e.palette;
      const pts = e.trail.map((t) => [t.x * s + s / 2, t.y * s + s / 2]);
      const pos = this._renderPos(e);
      pts.push([pos.x * s + s / 2, pos.y * s + s / 2]);
      if (pts.length < 2) return;
      const path = new Path2D();
      path.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) path.lineTo(pts[i][0], pts[i][1]);
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      // 投影
      ctx.save(); ctx.translate(s * 0.10, s * 0.24);
      ctx.strokeStyle = 'rgba(15,25,70,.15)'; ctx.lineWidth = s * 0.72; ctx.stroke(path);
      ctx.restore();
      // 深色立体边
      ctx.strokeStyle = pal.dark; ctx.lineWidth = s * 0.72; ctx.stroke(path);
      // 主体
      ctx.strokeStyle = pal.top; ctx.lineWidth = s * 0.58; ctx.stroke(path);
      // 高光
      ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = s * 0.16; ctx.stroke(path);
      // 流动虚线
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = s * 0.12;
      ctx.setLineDash([s * 0.24, s * 0.6]);
      ctx.lineDashOffset = -this.time * s * 3.4;
      ctx.stroke(path);
      ctx.setLineDash([]);
      // 队首脚印 / 起点小点
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.arc(pts[0][0], pts[0][1], s * 0.11, 0, TAU); ctx.fill();
      ctx.restore();
    }

    _drawEntities(ctx) {
      const s = this.cellPx;
      const alive = this.entities.filter((e) => e.alive);
      alive.sort((a, b) => {
        if (a.isPlayer !== b.isPlayer) return a.isPlayer ? 1 : -1;
        return (this._renderPos(b).y - this._renderPos(a).y);
      });
      for (const e of alive) this._drawEntity(ctx, e, s);
    }

    _drawEntity(ctx, e, s) {
      const pos = this._renderPos(e);
      const sx = pos.x * s + s / 2, sy = pos.y * s + s / 2;
      // 影子
      ctx.save();
      ctx.fillStyle = 'rgba(16,26,68,.24)';
      ctx.beginPath(); ctx.ellipse(sx, sy + s * 0.24, s * 0.62, s * 0.27, 0, 0, TAU); ctx.fill();
      ctx.restore();
      // 方向箭头（贴地）
      const ang = Math.atan2(e.dir.y, e.dir.x);
      ctx.save();
      ctx.translate(sx + e.dir.x * s * 0.98, sy + e.dir.y * s * 0.98);
      ctx.rotate(ang);
      polyPath(ctx, [[s * 0.3, 0], [-s * 0.14, -s * 0.22], [-s * 0.04, 0], [-s * 0.14, s * 0.22]], e.palette.top, e.palette.dark, Math.max(2, s * 0.075));
      ctx.restore();
      // 护盾
      if (e.shieldTime > 0) {
        const pulse = 0.72 + Math.sin(this.time * 8 + e.id) * 0.2;
        ctx.save();
        ctx.strokeStyle = `rgba(95,224,255,${pulse})`;
        ctx.lineWidth = s * 0.13;
        ctx.setLineDash([s * 0.34, s * 0.26]);
        ctx.lineDashOffset = -this.time * s * 1.4;
        ctx.beginPath(); ctx.ellipse(sx, sy + s * 0.1, s * 1.08, s * 0.72, 0, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(95,224,255,.12)';
        ctx.beginPath(); ctx.ellipse(sx, sy + s * 0.1, s * 1.03, s * 0.68, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }
      // 英雄贴图
      const bob = Math.sin(this.time * 7 + e.id * 1.9) * s * 0.07 + s * 0.04;
      const size = s * 2.8;
      const spr = window.PaperArt.getHeroSprite(e.skin);
      const dx = sx - size / 2;
      const dy = sy + s * 0.22 - size * 0.89 - bob;
      ctx.drawImage(spr, dx, dy, size, size);
      // 玩家脚下小光环
      if (e.isPlayer) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = s * 0.09;
        ctx.beginPath(); ctx.ellipse(sx, sy + s * 0.24, s * 0.74, s * 0.32, 0, 0, TAU); ctx.stroke();
        ctx.restore();
      }
    }

    _drawNameLabels(ctx) {
      const s = this.cellPx;
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      for (const e of this.entities) {
        if (!e.alive) continue;
        const pos = this._renderPos(e);
        const sx = pos.x * s + s / 2, sy = pos.y * s + s / 2;
        const label = e.isPlayer ? '你' : e.name;
        const by = sy - s * 2.3 - (e.isPlayer ? 3 : 0);
        const fs = e.isPlayer ? Math.max(15, s * 0.62) : Math.max(11, s * 0.46);
        ctx.font = `900 ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,.96)'; ctx.lineWidth = e.isPlayer ? Math.max(5, fs * 0.38) : Math.max(3.5, fs * 0.36);
        ctx.strokeText(label, sx, by);
        ctx.fillStyle = e.isPlayer ? '#1F2E70' : 'rgba(35,48,104,.92)';
        ctx.fillText(label, sx, by);
      }
      ctx.restore();
    }

    _drawParticles(ctx, outside) {
      const s = this.cellPx;
      ctx.save();
      for (const p of this.particles) {
        if (p.kind === 'ring') continue;
        if (p.kind === 'text') continue;
        const px = (p.x + 0.5) * s, py = (p.y + 0.5) * s;
        const ratio = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = Math.min(1, ratio * 1.4);
        if (p.kind === 'confetti') {
          ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot);
          ctx.fillStyle = p.color; ctx.fillRect(-p.size * s, -p.size * s * 0.55, p.size * s * 2, p.size * s * 1.1);
          ctx.restore();
        } else if (p.kind === 'spark') {
          ctx.save(); ctx.translate(px, py); ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          const r = p.size * s * 1.5;
          ctx.beginPath();
          for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.32 : r; const qx = Math.cos(a) * rr, qy = Math.sin(a) * rr; k ? ctx.lineTo(qx, qy) : ctx.moveTo(qx, qy); }
          ctx.closePath(); ctx.fill(); ctx.restore();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(px, py, Math.max(1, p.size * s * (0.6 + ratio * 0.5)), 0, TAU); ctx.fill();
        }
      }
      // 扩散圆环
      for (const p of this.particles) {
        if (p.kind !== 'ring') continue;
        const px = (p.x + 0.5) * s, py = (p.y + 0.5) * s;
        const prog = 1 - p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, (1 - prog)) * 0.85;
        ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(2, s * 0.16 * (1 - prog * 0.6));
        ctx.beginPath(); ctx.ellipse(px, py, s * p.size * (0.4 + prog * 1.15), s * p.size * (0.3 + prog * 0.82), 0, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }

    _drawFloatingTexts(ctx) {
      const s = this.cellPx;
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const t of this.texts) {
        if (t.size < 800) continue;
        const px = (t.x + 0.5) * s, py = (t.y + 0.5) * s;
        const ratio = Math.max(0, t.life / t.maxLife);
        const pop = t.life > t.maxLife - 0.15 ? 1.18 : 1;
        const fs = Math.max(15, s * 0.62 * t.scale * pop);
        ctx.globalAlpha = Math.min(1, ratio * 2.4);
        ctx.font = `900 ${fs}px "Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif`;
        ctx.strokeStyle = 'rgba(27,38,96,.96)'; ctx.lineWidth = Math.max(5, fs * 0.34);
        ctx.strokeText(t.text, px, py);
        ctx.fillStyle = t.color; ctx.fillText(t.text, px, py);
      }
      ctx.restore();
      // 飘字中的小字也绘制（保持简单：全部按纯文本绘制）
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const t of this.texts) {
        if (t.size >= 800) continue;
        const px = (t.x + 0.5) * s, py = (t.y + 0.5) * s;
        const ratio = Math.max(0, t.life / t.maxLife);
        ctx.globalAlpha = Math.min(1, ratio * 2);
        const fs = Math.max(12, s * 0.46 * t.scale);
        ctx.font = `800 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        ctx.strokeStyle = 'rgba(27,38,96,.9)'; ctx.lineWidth = Math.max(4, fs * 0.32);
        ctx.strokeText(t.text, px, py); ctx.fillStyle = t.color; ctx.fillText(t.text, px, py);
      }
      ctx.restore();
    }

    /* 小地图 */
    drawMinimap(mctx, w, h) {
      if (!mctx || !this.owner) return;
      const mode = this.mode;
      const cols = this.entities.reduce((m, e) => m, {});
      mctx.clearRect(0, 0, w, h);
      mctx.fillStyle = this.map ? this.map.theme.base : '#F5F9FF';
      mctx.fillRect(0, 0, w, h);
      const sx = w / W, sy = h / H;
      // 领地格
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const o = this.owner[y * W + x];
          if (!o) continue;
          const e = this.byId[o]; if (!e) continue;
          mctx.fillStyle = e.palette.top;
          mctx.fillRect(x * sx, y * sy, Math.ceil(sx), Math.ceil(sy));
        }
      }
      // 轨迹
      for (const e of this.entities) {
        if (!e.alive) continue;
        mctx.fillStyle = e.palette.top;
        for (const t of e.trail) mctx.fillRect(t.x * sx, t.y * sy, Math.max(1.4, sx * 1.1), Math.max(1.4, sy * 1.1));
      }
      // 视野矩形
      const halfW = this.width / this.cellPx / 2, halfH = this.height / this.cellPx / 2;
      mctx.strokeStyle = 'rgba(34,50,112,.55)'; mctx.lineWidth = 1.2;
      mctx.strokeRect((this.cam.x - halfW) * sx, (this.cam.y - halfH) * sy, halfW * 2 * sx, halfH * 2 * sy);
      // 玩家点
      for (const e of this.entities) {
        if (!e.alive) continue;
        const p = this._renderPos(e);
        const px = p.x * sx + sx / 2, py = p.y * sy + sy / 2;
        if (e.isPlayer) {
          mctx.beginPath(); mctx.arc(px, py, 4.2, 0, TAU); mctx.fillStyle = '#FFFFFF'; mctx.fill();
          mctx.beginPath(); mctx.arc(px, py, 2.8, 0, TAU); mctx.fillStyle = '#FF3B5C'; mctx.fill();
        } else {
          mctx.beginPath(); mctx.arc(px, py, 2.2, 0, TAU); mctx.fillStyle = e.palette.top; mctx.fill();
          mctx.strokeStyle = 'rgba(255,255,255,.9)'; mctx.lineWidth = 0.8; mctx.stroke();
        }
      }
    }
  }

  /* ---------- 本地绘制辅助 ---------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }
  function polyC(ctx, pts, fill) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function polyPath(ctx, pts, fill, stroke, lw) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 3; ctx.lineJoin = 'round'; ctx.stroke(); }
  }

  window.PaperGame = PaperGame;
})();
