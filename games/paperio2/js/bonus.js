/* Paper.io 2 中文版 · 100% 奖励关卡（金币宝石雨） */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  class BonusGame {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.active = false;
      this.running = false;
      this.state = 'idle';
      this.cbs = {};
      this.w = 1280; this.h = 720; this.dpr = 1;
      this.hero = { x: 640, y: 520, vx: 0, vy: 0 };
      this.target = { x: 640, y: 520 };
      this.keys = {};
      this.tokens = [];
      this.particles = [];
      this.texts = [];
      this.coins = 0; this.gems = 0;
      this.timeLeft = 15;
      this.spawnTimer = 0;
      this.t = 0;
      this.last = 0;
      this._loop = this._loop.bind(this);
      this.canvas.addEventListener('pointermove', (e) => this._onPointer(e));
      this.canvas.addEventListener('pointerdown', (e) => this._onPointer(e));
      window.addEventListener('keydown', (e) => {
        if (!this.active) return;
        const k = this._dirKey(e.code);
        if (k) { this.keys[k] = true; e.preventDefault(); }
      });
      window.addEventListener('keyup', (e) => {
        const k = this._dirKey(e.code);
        if (k) this.keys[k] = false;
      });
      window.addEventListener('resize', () => { if (this.active) { this.resize(); if (this.state === 'running') { this.target.x = clamp(this.target.x, 40, this.w - 40); this.target.y = clamp(this.target.y, 80, this.h - 40); } } });
    }
    _dirKey(code) {
      if (code === 'KeyW' || code === 'ArrowUp') return 'up';
      if (code === 'KeyS' || code === 'ArrowDown') return 'down';
      if (code === 'KeyA' || code === 'ArrowLeft') return 'left';
      if (code === 'KeyD' || code === 'ArrowRight') return 'right';
      return null;
    }
    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.w = Math.max(320, rect.width || window.innerWidth);
      this.h = Math.max(320, rect.height || window.innerHeight);
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.canvas.width = Math.round(this.w * this.dpr);
      this.canvas.height = Math.round(this.h * this.dpr);
    }
    _onPointer(e) {
      if (!this.active || this.state !== 'running') return;
      const rect = this.canvas.getBoundingClientRect();
      this.target.x = e.clientX - rect.left;
      this.target.y = e.clientY - rect.top;
    }
    show(heroSkin, cbs) {
      this.heroSkin = heroSkin || 'chick';
      this.cbs = cbs || {};
      this.active = true;
      this.state = 'intro';
      this.coins = 0; this.gems = 0; this.timeLeft = 15;
      this.tokens = []; this.particles = []; this.texts = [];
      this.keys = {};
      this.resize();
      this.hero.x = this.w * 0.5; this.hero.y = this.h * 0.68;
      this.target.x = this.hero.x; this.target.y = this.hero.y;
      if (!this.running) { this.running = true; this.last = 0; requestAnimationFrame(this._loop); }
      this._emitUpdate();
    }
    begin() {
      if (!this.active) return;
      this.resize();
      this.state = 'running';
      this.timeLeft = 15;
      this.spawnTimer = 0.1;
      this.tokens = []; this.particles = []; this.texts = [];
      this.hero.x = this.w * 0.5; this.hero.y = this.h * 0.72;
      this.target.x = this.hero.x; this.target.y = this.hero.y;
      this.keys = {};
      // 开场先在场内放一批靠近玩家的金币与宝石，让奖励立刻开始
      const burst = ['coin', 'coin', 'gem', 'coinStack', 'coin', 'coinStack', 'coin', 'coin'];
      for (let i = 0; i < burst.length; i++) {
        const x = clamp(this.w / 2 + (i - (burst.length - 1) / 2) * Math.min(78, this.w * 0.075) + (Math.random() * 2 - 1) * 24, 40, this.w - 40);
        const y = clamp(this.h * 0.3 + (i % 3) * Math.min(70, this.h * 0.09) + Math.random() * 30, 120, this.h - 180);
        this.tokens.push(this._makeToken(burst[i], x, y, false));
      }
    }
    finish(skipped) {
      if (this.state !== 'running') return;
      this.state = 'ended';
      if (this.cbs.onEnd) this.cbs.onEnd({ coins: this.coins, gems: this.gems, skipped: !!skipped });
    }
    hide() { this.active = false; this.state = 'idle'; this.running = false; }
    _emitUpdate() {
      if (this.cbs.onUpdate) this.cbs.onUpdate({ coins: this.coins, gems: this.gems, timeLeft: Math.max(0, this.timeLeft), state: this.state });
    }
    _loop(now) {
      if (!this.running) return;
      const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016;
      this.last = now;
      if (this.active) {
        this.t += dt;
        if (this.state === 'intro') this._updateIntro(dt);
        else if (this.state === 'running') { this._updateRun(dt); this._emitUpdate(); }
        this._updateParticles(dt);
        this._render();
      }
      requestAnimationFrame(this._loop);
    }
    _updateIntro(dt) {
      // 待机展示：漂浮金币与宝石缓缓上升
      if (this.tokens.length < 16 && Math.random() < dt * 8) {
        this.tokens.push(this._makeToken('coin', Math.random() * this.w, this.h + 30, true));
      }
      for (const tk of this.tokens) {
        tk.y -= (tk.vy || 120) * dt * 0.45;
        tk.x += Math.sin(this.t + tk.seed) * 18 * dt;
        tk.rot += dt * 0.6;
      }
      this.tokens = this.tokens.filter((tk) => tk.y > -60);
      const sw = this.w / 2, sh = this.h * 0.7;
      this.hero.x = sw + Math.sin(this.t * 0.8) * Math.min(140, this.w * 0.12);
      this.hero.y = sh + Math.abs(Math.sin(this.t * 1.6)) * 16;
    }
    _updateRun(dt) {
      this.timeLeft -= dt;
      // 键盘或指针控制
      const k = this.keys;
      let kx = (k.right ? 1 : 0) - (k.left ? 1 : 0);
      let ky = (k.down ? 1 : 0) - (k.up ? 1 : 0);
      if (kx || ky) {
        const len = Math.hypot(kx, ky) || 1;
        this.hero.x += (kx / len) * 620 * dt;
        this.hero.y += (ky / len) * 620 * dt;
        this.target.x = this.hero.x; this.target.y = this.hero.y;
      } else {
        const follow = 1 - Math.exp(-7.5 * dt);
        this.hero.x += (this.target.x - this.hero.x) * follow;
        this.hero.y += (this.target.y - this.hero.y) * follow;
      }
      const minX = Math.min(70, this.w * 0.12), maxX = this.w - minX;
      const minY = Math.min(150, this.h * 0.24) + 30, maxY = this.h - 90;
      this.hero.x = clamp(this.hero.x, minX, maxX);
      this.hero.y = clamp(this.hero.y, minY, maxY);

      // 生成掉落物
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 0.17 + Math.random() * 0.07;
        const r = Math.random();
        let kind = 'coin';
        if (r > 0.93) kind = 'star';
        else if (r > 0.81) kind = 'gem';
        else if (r > 0.62) kind = 'coinStack';
        let x, y;
        if (Math.random() < 0.68) {
          x = clamp(this.hero.x + (Math.random() * 2 - 1) * Math.min(260, this.w * 0.32), 40, this.w - 40);
          y = -30 - Math.random() * 50;
        } else {
          x = 40 + Math.random() * (this.w - 80);
          y = -30 - Math.random() * 100;
        }
        this.tokens.push(this._makeToken(kind, x, y, false));
      }
      // 掉落物运动 + 磁吸 + 碰撞
      const heroR = Math.max(46, Math.min(68, this.w * 0.055));
      for (let i = this.tokens.length - 1; i >= 0; i--) {
        const tk = this.tokens[i];
        tk.age += dt;
        tk.y += tk.vy * dt;
        tk.x += tk.vx * dt + Math.sin(tk.age * 3 + tk.seed) * 24 * dt;
        tk.rot += tk.spin * dt;
        // 磁吸
        const dx = this.hero.x - tk.x, dy = this.hero.y - tk.y;
        const dist = Math.hypot(dx, dy);
        const magnetR = 155 + tk.r;
        if (dist < magnetR && dist > 1) {
          const pull = (1 - dist / magnetR) * 620 * dt;
          tk.x += (dx / dist) * pull; tk.y += (dy / dist) * pull;
        }
        if (dist < heroR + tk.r * 0.75) {
          this._collect(tk);
          this.tokens.splice(i, 1);
          continue;
        }
        if (tk.y > this.h + 60 || tk.x < -80 || tk.x > this.w + 80) this.tokens.splice(i, 1);
      }
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this._emitUpdate();
        // 把剩余场上掉落物自动结算一部分，避免浪费
        this.finish(false);
      }
    }
    _makeToken(kind, x, y, intro) {
      const base = { coin: 230 + Math.random() * 80, coinStack: 190 + Math.random() * 70, gem: 210 + Math.random() * 80, star: 290 + Math.random() * 90 };
      return {
        kind, x, y, vx: intro ? 0 : (Math.random() * 2 - 1) * 55,
        vy: base[kind] || 160, r: kind === 'gem' || kind === 'star' ? 21 : kind === 'coinStack' ? 25 : 19,
        rot: Math.random() * TAU, spin: (Math.random() * 2 - 1) * (intro ? 0 : 1.4), age: 0, seed: Math.random() * 10
      };
    }
    _collect(tk) {
      let dc = 0, dg = 0, label = '', color = '#FFE45C';
      if (tk.kind === 'coin') { dc = 10; label = '+10'; color = '#FFE45C'; }
      else if (tk.kind === 'coinStack') { dc = 25; label = '+25'; color = '#FFE45C'; }
      else if (tk.kind === 'gem') { dg = 2; label = '+2 宝石'; color = '#FFB1E6'; }
      else if (tk.kind === 'star') { dc = 20; label = '+20'; color = '#8FF3FF'; }
      this.coins += dc; this.gems += dg;
      this.texts.push({ x: tk.x, y: tk.y - 8, text: label, color, life: 0.9, max: 0.9 });
      const n = tk.kind === 'gem' ? 12 : 8;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = 80 + Math.random() * 220;
        this.particles.push({ x: tk.x, y: tk.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0.45 + Math.random() * 0.35, max: 0.8, size: 4 + Math.random() * 6, color: tk.kind === 'gem' ? ['#FF8AD8', '#FFD0EF', '#FFFFFF'] : ['#FFE45C', '#FFFFFF', '#FFB21C'], rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 14 });
      }
      if (window.PaperAudio) window.PaperAudio.play(tk.kind === 'gem' ? 'gem' : 'coin');
    }
    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt; if (p.life <= 0) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; p.rot += p.vr * dt;
        p.vx *= Math.pow(0.3, dt);
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i]; t.life -= dt; t.y -= 60 * dt;
        if (t.life <= 0) this.texts.splice(i, 1);
      }
    }
    _render() {
      const ctx = this.ctx, w = this.w, h = this.h;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      // 金色背景
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#FFD43B'); g.addColorStop(0.55, '#FFC21C'); g.addColorStop(1, '#FFAD0D');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h * 0.55;
      // 旋转光芒
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(this.t * 0.12);
      const rays = 16, maxR = Math.hypot(w, h);
      for (let i = 0; i < rays; i++) {
        ctx.rotate(TAU / rays);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(maxR, -maxR * 0.085); ctx.lineTo(maxR, maxR * 0.085); ctx.closePath();
        ctx.fillStyle = i % 2 ? 'rgba(255,248,190,.28)' : 'rgba(255,255,255,.10)'; ctx.fill();
      }
      ctx.restore();
      // 中央柔光
      const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.58);
      glow.addColorStop(0, 'rgba(255,255,255,.36)'); glow.addColorStop(0.45, 'rgba(255,240,130,.16)'); glow.addColorStop(1, 'rgba(255,200,20,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
      // 漂浮的背景装饰
      ctx.save(); ctx.globalAlpha = 0.1;
      for (let i = 0; i < 12; i++) {
        const px = ((i * 197 + 53) % 1000) / 1000 * w + Math.sin(this.t * 0.4 + i) * 22;
        const py = ((i * 331 + 97) % 1000) / 1000 * h - ((this.t * (12 + (i % 4) * 7)) % (h + 120)) + 60;
        const yy = py < -60 ? py + h + 120 : py;
        if (i % 3 === 0) this._drawGem(ctx, px, yy, 22 + (i % 3) * 6, Math.sin(this.t * 0.5 + i) * 0.3);
        else this._drawCoin(ctx, px, yy, 24 + (i % 3) * 6, Math.sin(this.t * 0.6 + i) * 0.4, false);
      }
      ctx.restore();

      // 掉落物
      for (const tk of this.tokens) {
        if (tk.kind === 'gem') this._drawGem(ctx, tk.x, tk.y, tk.r * 1.15, Math.sin(tk.rot) * 0.25);
        else if (tk.kind === 'star') this._drawBonusStar(ctx, tk.x, tk.y, tk.r * 1.25, tk.rot);
        else if (tk.kind === 'coinStack') {
          this._drawCoin(ctx, tk.x, tk.y + 9, tk.r * 0.95, 0.15, true);
          this._drawCoin(ctx, tk.x, tk.y + 2, tk.r * 0.95, 0.06, true);
          this._drawCoin(ctx, tk.x, tk.y - 6, tk.r * 0.98, 0, true);
        } else this._drawCoin(ctx, tk.x, tk.y, tk.r, Math.sin(tk.rot) * 0.35, false);
      }

      // 玩家英雄
      const bob = Math.sin(this.t * 7) * 6;
      ctx.save();
      ctx.translate(this.hero.x, this.hero.y - 6);
      // 光环与影子
      ctx.fillStyle = 'rgba(120,63,0,.22)';
      ctx.beginPath(); ctx.ellipse(0, 40, 56, 17, 0, 0, TAU); ctx.fill();
      const halo = ctx.createRadialGradient(0, 10, 6, 0, 10, 88);
      halo.addColorStop(0, 'rgba(255,255,255,.55)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(0, 10, 88, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = 4; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -this.t * 40;
      ctx.beginPath(); ctx.ellipse(0, 40, 60, 20, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      const spr = window.PaperArt.getHeroSprite(this.heroSkin);
      const size = Math.max(122, Math.min(168, Math.min(w, h) * 0.24));
      ctx.drawImage(spr, -size / 2, -size * 0.78 + bob, size, size);
      ctx.restore();

      // 粒子
      for (const p of this.particles) {
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.max * 1.6));
        ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.3);
        ctx.restore();
      }
      // 飘字
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const t of this.texts) {
        const a = Math.min(1, (t.life / t.max) * 2.2);
        const fs = Math.max(20, Math.min(34, w * 0.024));
        ctx.globalAlpha = a;
        ctx.font = `900 ${fs}px "Microsoft YaHei", "PingFang SC", sans-serif`;
        ctx.strokeStyle = 'rgba(96,52,0,.95)'; ctx.lineWidth = 7;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
    _drawCoin(ctx, x, y, r, squash, simple) {
      ctx.save(); ctx.translate(x, y); ctx.scale(Math.max(0.3, 1 - Math.abs(squash) * 0.9), 1);
      ctx.beginPath(); ctx.arc(0, 3, r, 0, TAU); ctx.fillStyle = '#C97C00'; ctx.fill();
      ctx.strokeStyle = '#7A4700'; ctx.lineWidth = Math.max(3, r * 0.14); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = '#FFD43B'; ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.fillStyle = '#FFE98B'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 0, r * 0.7, 0, TAU); ctx.strokeStyle = '#E9A400'; ctx.lineWidth = Math.max(2, r * 0.1); ctx.stroke();
      // 星星
      ctx.fillStyle = '#F0A100';
      const sr = r * 0.42;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? sr * 0.46 : sr;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      ctx.beginPath(); ctx.ellipse(-r * 0.36, -r * 0.44, r * 0.22, r * 0.1, -0.6, 0, TAU); ctx.fill();
      ctx.restore();
    }
    _drawGem(ctx, x, y, r, tilt) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
      const pts = [[-r * 0.9, -r * 0.22], [-r * 0.46, -r * 0.86], [r * 0.46, -r * 0.86], [r * 0.9, -r * 0.22], [0, r * 1.02]];
      const poly = (p, fill, stroke) => {
        ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = Math.max(3, r * 0.15); ctx.lineJoin = 'round'; ctx.stroke(); }
      };
      poly(pts, '#FF6BCB', '#7C225E');
      poly([[-r * 0.9, -r * 0.22], [-r * 0.46, -r * 0.86], [0, -r * 0.22]], '#FFB7E5');
      poly([[r * 0.9, -r * 0.22], [r * 0.46, -r * 0.86], [0, -r * 0.22]], '#E24FAB');
      poly([[-r * 0.46, -r * 0.86], [r * 0.46, -r * 0.86], [0, -r * 0.22]], '#FFD6F1');
      poly([[0, -r * 0.22], [r * 0.9, -r * 0.22], [0, r * 1.02]], '#D23A9E');
      poly([[0, -r * 0.22], [-r * 0.9, -r * 0.22], [0, r * 1.02]], '#F260BB');
      // 高光
      ctx.strokeStyle = 'rgba(255,255,255,.65)'; ctx.lineWidth = Math.max(2, r * 0.08); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.55); ctx.lineTo(-r * 0.2, -r * 0.62); ctx.stroke();
      ctx.restore();
    }
    _drawBonusStar(ctx, x, y, r, rot) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(rot) * 0.3);
      // 星星
      const poly = (p, fill, stroke, lw) => { ctx.beginPath(); p.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); } };
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.46 : r * 1.05; pts.push([Math.cos(a) * rad, Math.sin(a) * rad]); }
      poly(pts, '#8FF3FF', '#1B4C96', 4);
      const pts2 = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.26 : r * 0.62; pts2.push([Math.cos(a) * rad, Math.sin(a) * rad - 1]); }
      poly(pts2, '#FFFFFF', null, 0);
      ctx.restore();
    }
  }

  window.PaperBonus = BonusGame;
})();
