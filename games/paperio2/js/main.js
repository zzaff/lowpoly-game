/* Paper.io 2 中文版 · 界面、存档与流程控制 */
(function () {
  'use strict';

  const D = window.PaperData, A = window.PaperArt, AU = window.PaperAudio;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const SKIN_MAP = {};
  D.SKINS.forEach((s) => { SKIN_MAP[s.id] = s; });
  const MODE_MAP = {}; D.MODES.forEach((m) => { MODE_MAP[m.id] = m; });
  const MAP_MAP = {}; D.MAPS.forEach((m) => { MAP_MAP[m.id] = m; });
  const SAVE_KEY = 'paperio2_zh_save_v1';
  const DIR_KEYS = {
    KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0]
  };
  const RARITY_ICON = { classic: 'i-sword', teams: 'i-shield', br: 'i-crown' };

  let save = null;
  let lobbyScene = null, game = null, bonus = null;
  let currentScreen = 'lobby';
  let currentMode = null, currentMap = null, currentHero = null;
  let gameFinished = false, lastResult = null, bonusReward = null;
  let sessionCoins = 0, sessionGems = 0, gameToken = 0;
  let killTimes = [], hudBoardCache = '', hudTeamCache = '';
  let hintTimer = null, countdownHideTimer = null, bannerTimer = null, winTimer = null;
  let modalStack = [];
  let heroFilter = 'all', missionTab = 'daily';
  let confirmCb = null;
  let deathInfo = null;
  let joystick = { active: false, pointerId: null, lastDir: null };
  let swipe = { active: false, pointerId: null, x: 0, y: 0, lastDir: null };

  /* ============================================================
     工具
     ============================================================ */
  const pad2 = (n) => String(n).padStart(2, '0');
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function freshSave() {
    const s = JSON.parse(JSON.stringify(D.DEFAULT_SAVE));
    s.missionsDate = todayStr();
    return s;
  }
  function loadSave() {
    let s = freshSave();
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') {
          const def = freshSave();
          s = Object.assign(def, obj);
          s.settings = Object.assign({}, def.settings, obj.settings || {});
          s.missions = Object.assign({}, def.missions, obj.missions || {});
          if (!Array.isArray(s.missions.claimed)) s.missions.claimed = [];
          if (!Array.isArray(s.owned)) s.owned = ['chick'];
          if (!Array.isArray(s.achievementsClaimed)) s.achievementsClaimed = [];
          if (!SKIN_MAP[s.hero] || !s.owned.includes(s.hero)) { s.hero = 'chick'; if (!s.owned.includes('chick')) s.owned.push('chick'); }
          if (!MODE_MAP[s.selectedMode]) s.selectedMode = 'classic';
          if (!MAP_MAP[s.selectedMap]) s.selectedMap = 'candy';
          if (typeof s.name !== 'string' || !s.name.trim()) s.name = '纸片玩家';
          s.name = s.name.slice(0, 10);
          s.coins = Math.max(0, Number(s.coins) || 0);
          s.gems = Math.max(0, Number(s.gems) || 0);
        }
      }
    } catch (e) { s = freshSave(); }
    return s;
  }
  function saveData() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
  }
  function refreshDaily() {
    const t = todayStr();
    if (save.missionsDate !== t) {
      save.missionsDate = t;
      save.missions = { cap: 0, kills: 0, games: 0, claimed: [] };
    }
    if (!save.missions) save.missions = { cap: 0, kills: 0, games: 0, claimed: [] };
    if (!Array.isArray(save.missions.claimed)) save.missions.claimed = [];
  }
  function getHero(id) { return SKIN_MAP[id] || D.SKINS[0]; }
  function getMode(id) { return MODE_MAP[id] || D.MODES[0]; }
  function getMap(id) { return MAP_MAP[id] || D.MAPS[0]; }
  function fmtPct(v) {
    const n = Number(v) || 0;
    return (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10) + '%';
  }
  function fmtTime(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    return Math.floor(s / 60) + ':' + pad2(s % 60);
  }
  function chineseNum(n) { return ['零', '一', '二', '三', '四', '五', '六', '七', '八'][Math.min(8, n)]; }
  function rarityClass(r) { return r === 'common' ? 'common' : r === 'rare' ? 'rare' : r === 'epic' ? 'epic' : 'legend'; }

  /* ============================================================
     通知 / 弹窗
     ============================================================ */
  function toast(text, opt) {
    const o = opt || {};
    const layer = $('#global-toast-layer');
    if (!layer) return;
    const el = document.createElement('div');
    el.className = 'toast' + (o.type ? ' toast-' + o.type : '');
    let iconHtml = '';
    if (o.icon) iconHtml = `<span class="toast-ico"><svg><use href="#${o.icon}"/></svg></span>`;
    el.innerHTML = iconHtml + '<span>' + text + '</span>';
    layer.appendChild(el);
    while (layer.children.length > 4) layer.removeChild(layer.firstElementChild);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 260); }, o.duration || 2400);
  }

  function modalEl(id) { return document.getElementById(String(id || '').replace(/^#/, '')); }
  function openModal(id, opt) {
    id = String(id || '').replace(/^#/, '');
    const el = modalEl(id);
    if (!el) return;
    if (!modalStack.includes(id)) modalStack.push(id);
    el.classList.add('open');
    el.setAttribute('aria-hidden', 'false');
    modalStack.forEach((mid, i) => { const m = modalEl(mid); if (m) m.style.zIndex = 120 + (opt && opt.baseZ ? opt.baseZ : 0) + i * 4; });
    document.body.classList.add('modal-open');
  }
  function closeModal(id, silent) {
    id = String(id || '').replace(/^#/, '');
    const el = modalEl(id);
    if (!el) return;
    el.classList.remove('open');
    el.setAttribute('aria-hidden', 'true');
    modalStack = modalStack.filter((x) => x !== id);
    if (!modalStack.length) document.body.classList.remove('modal-open');
    else { const top = modalEl(modalStack[modalStack.length - 1]); if (top) top.style.zIndex = 160 + modalStack.length * 4; }
  }
  function closeAllModals() {
    $$('.modal.open').forEach((m) => { m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); });
    modalStack = [];
    document.body.classList.remove('modal-open');
    confirmCb = null;
  }
  function topModal() { return modalStack.length ? modalStack[modalStack.length - 1] : null; }
  function closeByUser(id) {
    if (id === 'modal-confirm') { cancelConfirm(); return; }
    if (id === 'modal-pause') { resumeGame(); return; }
    closeModal(id, true);
  }

  /* ============================================================
     界面切换
     ============================================================ */
  function setScreen(name) {
    currentScreen = name;
    $$('.screen').forEach((s) => s.classList.remove('active'));
    const el = document.getElementById('screen-' + name);
    if (el) el.classList.add('active');
    document.body.dataset.screen = name;
  }

  /* ============================================================
     大厅
     ============================================================ */
  function updateCurrencyUI() {
    $('#lobby-coins').textContent = save.coins;
    $('#lobby-gems').textContent = save.gems;
    $('#heroes-coins').textContent = save.coins;
    $('#heroes-gems').textContent = save.gems;
    $$('.js-coins').forEach((el) => { el.textContent = save.coins; });
    $$('.js-gems').forEach((el) => { el.textContent = save.gems; });
  }
  function addCoins(n) { if (!n) return; save.coins = Math.max(0, save.coins + n); saveData(); updateCurrencyUI(); bumpWallet('.coin'); }
  function addGems(n) { if (!n) return; save.gems = Math.max(0, save.gems + n); saveData(); updateCurrencyUI(); bumpWallet('.gem'); }
  function bumpWallet(cls) {
    $$('.wallet-pill' + cls).forEach((el) => { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); });
  }
  function updateHeroPreview(canvas, heroId, size) {
    const c = canvas.getContext('2d');
    const w = canvas.width, h = canvas.height;
    c.clearRect(0, 0, w, h);
    c.save();
    // 柔和光晕
    const g = c.createRadialGradient(w / 2, h * 0.52, w * 0.1, w / 2, h * 0.52, w * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(w / 2, h * 0.52, w * 0.55, 0, Math.PI * 2); c.fill();
    // 小星星
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.5, r = w * (0.33 + (i % 2) * 0.08);
      A.star(c, w / 2 + Math.cos(a) * r, h * 0.46 + Math.sin(a) * r * 0.8, w * 0.035, i % 2 ? '#FFE45C' : '#FFB7D9', null, 0, 4, 0.4);
    }
    A.drawHeroSprite(c, heroId, w / 2, h * 0.54, size || w * 0.92);
    c.restore();
  }
  function renderModes() {
    const wrap = $('#lobby-modes');
    wrap.innerHTML = D.MODES.map((m) => `
      <button class="mode-card ${m.id === save.selectedMode ? 'active' : ''}" data-mode="${m.id}" style="--mode-color:${m.color}">
        <span class="mode-ico"><svg><use href="#${RARITY_ICON[m.id] || 'i-sword'}"/></svg></span>
        <span class="mode-info"><b>${m.name}</b><small><span class="desc-full">${m.desc}</span><span class="desc-short">${m.mobileDesc || m.desc}</span></small></span>
        ${m.badge ? `<em class="mode-badge">${m.badge}</em>` : ''}
      </button>`).join('');
  }
  function renderMaps() {
    $('#lobby-maps').innerHTML = D.MAPS.map((m) => `
      <button class="map-chip ${m.id === save.selectedMap ? 'active' : ''}" data-map="${m.id}" title="${m.desc}">
        <span class="map-swatch" style="--c1:${m.theme.sky1};--c2:${m.theme.sky2};--c3:${m.theme.blobA}"></span>
        <span>${m.name}</span>
      </button>`).join('');
  }
  function updateLobbyHero() {
    currentHero = getHero(save.hero);
    const input = $('#player-name');
    if (document.activeElement !== input) input.value = save.name;
    $('#lobby-hero-name').textContent = currentHero.name;
    const rEl = $('#lobby-hero-rarity');
    rEl.textContent = D.RARITY[currentHero.rarity].name;
    rEl.className = 'rarity-tag r-' + rarityClass(currentHero.rarity);
    $('#lobby-hero-power').textContent = currentHero.title + '：' + currentHero.desc;
    updateHeroPreview($('#lobby-hero-preview'), currentHero.id, 162);
    $('#tile-owned').textContent = `已拥有 ${save.owned.length} / ${D.SKINS.length}`;
    $('#tile-badge-hero').style.display = save.owned.length >= D.SKINS.length ? 'none' : '';
    const mode = getMode(save.selectedMode), map = getMap(save.selectedMap);
    $('#play-sub').textContent = `${mode.name} · ${map.name}`;
  }
  function getPlayerPoints() {
    return Math.round((Number(save.bestPercent) || 0) * 60 + (Number(save.wins) || 0) * 90 + (Number(save.totalKills) || 0) * 5);
  }
  function getLeaderboardRows() {
    const rows = D.LEADERBOARD.map((r) => ({ name: r.name, hero: r.hero, score: r.score, tag: r.tag, isPlayer: false }));
    const pts = getPlayerPoints();
    const tag = pts >= 7500 ? '大师' : pts >= 5000 ? '钻石' : pts >= 3000 ? '铂金' : pts >= 1500 ? '黄金' : pts >= 500 ? '白银' : '新星';
    rows.push({ name: save.name || '纸片玩家', hero: save.hero, score: pts, tag, isPlayer: true });
    rows.sort((a, b) => (b.score - a.score) || (a.isPlayer ? -1 : 1));
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  }
  function dailyProgress(field) { return Math.min(1e9, Number(save.missions[field]) || 0); }
  function achieveStat(field) {
    if (field === 'hasCaptured') return save.hasCaptured ? 1 : 0;
    if (field === 'ownedCount') return save.owned.length;
    return Number(save[field]) || 0;
  }
  function getDailyClaimable() {
    return D.DAILY_MISSIONS.filter((m) => dailyProgress(m.field) >= m.target && !save.missions.claimed.includes(m.id));
  }
  function getAchieveClaimable() {
    return D.ACHIEVEMENTS.filter((a) => achieveStat(a.stat) >= a.target && !save.achievementsClaimed.includes(a.id));
  }
  function updateMissionBadge() {
    refreshDaily();
    const n = getDailyClaimable().length + getAchieveClaimable().length;
    const dot = $('#tile-badge-mission');
    if (dot) dot.style.display = n > 0 ? 'block' : 'none';
    const tm = $('#tile-missions');
    if (tm) tm.textContent = n > 0 ? `有 ${n} 个奖励可领取` : '每日奖励等你拿';
  }
  function updateDailyUI() {
    const claimed = save.dailyClaimed === todayStr();
    const btn = $('#btn-daily');
    if (claimed) {
      $('#daily-card').classList.add('claimed');
      $('#daily-desc').textContent = '今日已领取，明天再来打开新宝箱';
      btn.textContent = '已领取';
      btn.disabled = true;
    } else {
      $('#daily-card').classList.remove('claimed');
      $('#daily-desc').textContent = '打开领取 160 金币 + 2 宝石';
      btn.textContent = '领取';
      btn.disabled = false;
    }
  }
  function updateLobbyMeta() {
    updateCurrencyUI();
    updateLobbyHero();
    updateDailyUI();
    updateMissionBadge();
    const rows = getLeaderboardRows();
    const me = rows.find((r) => r.isPlayer);
    $('#tile-rank').textContent = me ? `全球第 ${me.rank} 名 · ${getPlayerPoints()} 积分` : '未上榜 · 快去挑战';
  }
  function updateAllLobby() {
    refreshDaily();
    updateLobbyMeta();
    renderModes();
    renderMaps();
  }

  function bindLobby() {
    $('#lobby-modes').addEventListener('click', (e) => {
      const b = e.target.closest('[data-mode]'); if (!b) return;
      save.selectedMode = b.dataset.mode; saveData(); renderModes(); updateLobbyHero(); AU.play('click');
    });
    $('#lobby-maps').addEventListener('click', (e) => {
      const b = e.target.closest('[data-map]'); if (!b) return;
      save.selectedMap = b.dataset.map; saveData(); renderMaps(); updateLobbyHero(); AU.play('click');
    });
    $('#btn-open-heroes').addEventListener('click', () => { AU.play('click'); openHeroes(); });
    $('#btn-howto').addEventListener('click', () => { AU.play('click'); openModal('modal-howto'); });
    $$('[data-open]').forEach((b) => b.addEventListener('click', () => {
      AU.play('click');
      const which = b.dataset.open;
      if (which === 'heroes') openHeroes();
      else if (which === 'missions') openMissions();
      else if (which === 'leaderboard') openLeaderboard();
      else if (which === 'howto') openModal('modal-howto');
    }));
    $('#btn-daily').addEventListener('click', () => {
      if (save.dailyClaimed === todayStr()) { toast('今天的宝箱已经领取过啦，明天再来吧！', { icon: 'i-clock' }); return; }
      save.dailyClaimed = todayStr();
      save.coins += 160; save.gems += 2; saveData();
      updateCurrencyUI(); updateDailyUI(); updateMissionBadge();
      bumpWallet('.coin'); bumpWallet('.gem');
      AU.play('purchase');
      toast('每日宝箱：金币 +160，宝石 +2！', { icon: 'i-gift', type: 'good', duration: 2800 });
    });
    $('#btn-settings').addEventListener('click', () => { AU.play('click'); openSettings(); });
    $('#btn-sound').addEventListener('click', () => { toggleMute(); });
    const nameInput = $('#player-name');
    const commitName = () => {
      let v = nameInput.value.trim().replace(/\s+/g, ' ');
      if (!v) v = '纸片玩家';
      v = Array.from(v).slice(0, 10).join('');
      save.name = v; nameInput.value = v; saveData(); updateLobbyMeta();
    };
    nameInput.addEventListener('change', commitName);
    nameInput.addEventListener('blur', commitName);
    nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameInput.blur(); } });
    $('#btn-edit-name').addEventListener('click', () => { AU.play('click'); nameInput.focus(); nameInput.select(); });
    $('#btn-play').addEventListener('click', () => { AU.play('click'); startGame(); });
  }

  /* ============================================================
     音效开关
     ============================================================ */
  function syncSoundUI() {
    const use = $('#sound-icon-use');
    if (use) use.setAttribute('href', AU.muted ? '#i-mute' : '#i-volume');
    const btn = $('#btn-sound');
    if (btn) btn.classList.toggle('muted', !!AU.muted);
    const sw = $('#set-sound');
    if (sw) { sw.classList.toggle('on', !AU.muted); sw.setAttribute('aria-checked', String(!AU.muted)); }
  }
  function toggleMute() {
    AU.init();
    save.settings.muted = AU.toggleMute();
    saveData(); syncSoundUI();
    if (save.settings.muted) toast('已静音', { icon: 'i-mute', duration: 1400 });
    else { AU.play('click'); toast('声音已开启', { icon: 'i-volume', duration: 1400 }); }
  }

  /* ============================================================
     英雄与皮肤
     ============================================================ */
  function openHeroes() {
    renderHeroFilters();
    renderHeroGrid();
    updateCurrencyUI();
    openModal('modal-heroes');
  }
  function renderHeroFilters() {
    $$('#hero-filters .filter-btn').forEach((b) => b.classList.toggle('active', b.dataset.filter === heroFilter));
  }
  function renderHeroGrid() {
    const grid = $('#hero-grid');
    const list = D.SKINS.filter((s) => {
      if (heroFilter === 'all') return true;
      if (heroFilter === 'owned') return save.owned.includes(s.id);
      return s.rarity === heroFilter;
    });
    if (!list.length) { grid.innerHTML = '<div class="empty-tip">这里还没有英雄，去“全部”看看吧！</div>'; return; }
    grid.innerHTML = list.map((s) => {
      const owned = save.owned.includes(s.id), equipped = save.hero === s.id;
      const rc = rarityClass(s.rarity), rar = D.RARITY[s.rarity];
      let action = '';
      if (equipped) action = '<span class="hero-equipped"><svg><use href="#i-check"/></svg> 使用中</span>';
      else if (owned) action = `<button class="btn-card-equip" data-action="equip" data-id="${s.id}"><svg><use href="#i-check"/></svg> 使用</button>`;
      else action = `<button class="btn-card-buy ${s.currency}" data-action="buy" data-id="${s.id}"><svg><use href="#${s.currency === 'gems' ? 'i-gem' : 'i-coin'}"/></svg> ${s.price}</button>`;
      return `<div class="hero-card r-${rc} ${equipped ? 'equipped' : ''} ${owned ? 'owned' : 'locked'}" data-card="${s.id}">
        <div class="hero-card-top">
          <span class="rarity-tag r-${rc}">${rar.name}</span>
          <span class="hero-card-tag">${s.tag || ''}</span>
        </div>
        <div class="hero-card-art"><canvas width="260" height="200" data-hero-card="${s.id}"></canvas>${owned ? '' : '<span class="hero-lock"></span>'}</div>
        <div class="hero-card-info">
          <h3>${s.name}</h3>
          <div class="hero-skill"><b>${s.title}</b><p>${s.desc}</p></div>
        </div>
        <div class="hero-card-action">${action}</div>
      </div>`;
    }).join('');
    $$('#hero-grid canvas[data-hero-card]').forEach((cv) => {
      const s = getHero(cv.dataset.heroCard), c = cv.getContext('2d');
      c.clearRect(0, 0, cv.width, cv.height);
      const g = c.createRadialGradient(130, 112, 8, 130, 112, 112);
      const tint = s.rarity === 'legend' ? '255,224,120' : s.rarity === 'epic' ? '196,168,255' : s.rarity === 'rare' ? '150,200,255' : '190,235,255';
      g.addColorStop(0, `rgba(${tint},.62)`); g.addColorStop(1, `rgba(${tint},0)`);
      c.fillStyle = g; c.beginPath(); c.arc(130, 112, 112, 0, Math.PI * 2); c.fill();
      // 底座阴影
      c.fillStyle = 'rgba(21,38,91,.14)'; c.beginPath(); c.ellipse(130, 168, 58, 13, 0, 0, Math.PI * 2); c.fill();
      A.drawHeroSprite(c, s.id, 130, 115, 188);
      if (!save.owned.includes(s.id)) { c.fillStyle = 'rgba(255,255,255,.08)'; }
    });
  }
  function bindHeroModal() {
    $('#hero-filters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-filter]'); if (!b) return;
      heroFilter = b.dataset.filter; AU.play('click'); renderHeroFilters(); renderHeroGrid();
    });
    $('#hero-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-action]'); if (!b) return;
      const id = b.dataset.id, skin = getHero(id);
      if (b.dataset.action === 'equip') {
        if (!save.owned.includes(id)) return;
        save.hero = id; saveData(); AU.play('click');
        renderHeroGrid(); updateLobbyMeta(); toast(`已装备「${skin.name}」`, { icon: 'i-check', type: 'good', duration: 1800 });
      } else if (b.dataset.action === 'buy') {
        buySkin(skin, b);
      }
    });
  }
  function buySkin(skin, btn) {
    if (save.owned.includes(skin.id)) return;
    if (skin.currency === 'gems') {
      if (save.gems < skin.price) {
        AU.play('deny'); toast(`宝石不足，还差 ${skin.price - save.gems} 宝石`, { icon: 'i-gem', type: 'warn' }); shakeEl(btn); return;
      }
      save.gems -= skin.price;
    } else {
      if (save.coins < skin.price) {
        AU.play('deny'); toast(`金币不足，还差 ${skin.price - save.coins} 金币，去完成任务或领取每日宝箱吧！`, { icon: 'i-coin', type: 'warn' }); shakeEl(btn); return;
      }
      save.coins -= skin.price;
    }
    save.owned.push(skin.id); save.hero = skin.id; saveData();
    AU.play('purchase'); updateCurrencyUI();
    renderHeroGrid(); updateLobbyMeta();
    toast(`解锁并装备「${skin.name}」！`, { icon: 'i-sparkle', type: 'good', duration: 2600 });
    checkAchievementToast();
  }
  function shakeEl(el) { if (!el) return; el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  function checkAchievementToast() {
    // 成就达成时在下次打开任务中心时领取，这里只在主界面更新红点
    updateMissionBadge();
  }

  /* ============================================================
     任务中心
     ============================================================ */
  function openMissions() {
    refreshDaily();
    renderMissions();
    openModal('modal-missions');
  }
  function renderMissions() {
    $$('#modal-missions .tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === missionTab));
    const list = $('#mission-list');
    const note = $('#missions-note');
    if (missionTab === 'daily') {
      note.textContent = `每日 0 点刷新 · 已完成 ${D.DAILY_MISSIONS.filter((m) => dailyProgress(m.field) >= m.target).length} / ${D.DAILY_MISSIONS.length}`;
      list.innerHTML = D.DAILY_MISSIONS.map((m, i) => {
        const cur = dailyProgress(m.field), done = cur >= m.target, claimed = save.missions.claimed.includes(m.id);
        return missionRow({
          key: 'daily:' + m.id, icon: m.icon, name: m.name, desc: m.desc, cur: Math.min(cur, m.target), target: m.target,
          reward: m.reward, done, claimed, index: i
        });
      }).join('');
    } else {
      note.textContent = `已领取 ${save.achievementsClaimed.length} / ${D.ACHIEVEMENTS.length} 个成就奖励`;
      list.innerHTML = D.ACHIEVEMENTS.map((a, i) => {
        const cur = achieveStat(a.stat), done = cur >= a.target, claimed = save.achievementsClaimed.includes(a.id);
        return missionRow({
          key: 'achieve:' + a.id, icon: a.icon, name: a.name, desc: a.desc, cur: Math.min(cur, a.target), target: a.target,
          reward: a.reward, done, claimed, index: i, unit: a.stat === 'bestPercent' ? '%' : '次'
        });
      }).join('');
    }
  }
  function missionRow(o) {
    const claimable = o.done && !o.claimed;
    let btn;
    if (o.claimed) btn = '<span class="mission-claimed"><svg><use href="#i-check"/></svg> 已领取</span>';
    else if (claimable) btn = `<button class="btn-claim-reward ${o.key.startsWith('achieve') ? 'ach' : 'daily'}" data-claim="${o.key}">领取奖励</button>`;
    else btn = '<span class="mission-locked">进行中</span>';
    const rewardHtml = (o.reward.coins ? `<span class="reward-chip coin"><svg><use href="#i-coin"/></svg>${o.reward.coins}</span>` : '') +
      (o.reward.gems ? `<span class="reward-chip gem"><svg><use href="#i-gem"/></svg>${o.reward.gems}</span>` : '');
    const pct = Math.min(100, Math.round((o.cur / o.target) * 100));
    const curText = o.unit === '%' ? `${Math.round(o.cur)}% / ${o.target}%` : `${o.cur} / ${o.target}`;
    return `<div class="mission-row ${claimable ? 'claimable' : ''} ${o.claimed ? 'done' : ''}" style="--i:${o.index}">
      <span class="mission-ico m${o.index % 4}"><svg><use href="#i-${o.icon === 'pencil' ? 'edit' : o.icon === 'sword' ? 'sword' : o.icon === 'flag' ? 'flag' : o.icon === 'play' ? 'play' : o.icon === 'pie' ? 'podium' : o.icon === 'crown' ? 'crown' : o.icon === 'hanger' ? 'hanger' : 'star'}"/></svg></span>
      <div class="mission-main">
        <div class="mission-title"><b>${o.name}</b><span>${o.desc}</span></div>
        <div class="mission-progress"><div class="mission-bar"><i style="width:${pct}%"></i></div><small>${curText}</small></div>
      </div>
      <div class="mission-rewards">${rewardHtml}</div>
      <div class="mission-action">${btn}</div>
    </div>`;
  }
  function claimMission(key) {
    const [kind, id] = key.split(':');
    if (kind === 'daily') {
      const m = D.DAILY_MISSIONS.find((x) => x.id === id); if (!m) return;
      if (dailyProgress(m.field) < m.target || save.missions.claimed.includes(id)) return;
      save.missions.claimed.push(id);
      grantReward(m.reward);
      AU.play('purchase'); toast(`领取成功：${rewardText(m.reward)}`, { icon: 'i-check', type: 'good' }); saveData();
    } else {
      const a = D.ACHIEVEMENTS.find((x) => x.id === id); if (!a) return;
      if (achieveStat(a.stat) < a.target || save.achievementsClaimed.includes(id)) return;
      save.achievementsClaimed.push(id);
      grantReward(a.reward);
      AU.play('purchase'); toast(`成就奖励：${rewardText(a.reward)}`, { icon: 'i-trophy', type: 'good' }); saveData();
    }
    updateCurrencyUI(); renderMissions(); updateMissionBadge();
  }
  function grantReward(r) { if (!r) return; if (r.coins) save.coins += r.coins; if (r.gems) save.gems += r.gems; }
  function rewardText(r) { return [r.coins ? `金币 +${r.coins}` : '', r.gems ? `宝石 +${r.gems}` : ''].filter(Boolean).join('，'); }
  function bindMissionsModal() {
    $$('#modal-missions .tab-btn').forEach((b) => b.addEventListener('click', () => {
      missionTab = b.dataset.tab; AU.play('click'); renderMissions();
    }));
    $('#mission-list').addEventListener('click', (e) => {
      const b = e.target.closest('[data-claim]'); if (!b) return;
      claimMission(b.dataset.claim);
    });
  }

  /* ============================================================
     排行榜
     ============================================================ */
  function openLeaderboard() {
    renderLeaderboard();
    openModal('modal-leaderboard');
  }
  function renderLeaderboard() {
    const rows = getLeaderboardRows();
    const top = rows.slice(0, 3);
    const me = rows.find((r) => r.isPlayer);
    const order = [top[1], top[0], top[2]].filter(Boolean);
    $('#lb-podium').innerHTML = order.map((r) => {
      const rank = r.rank;
      return `<div class="lb-spot lb-rank-${rank} ${r.isPlayer ? 'is-me' : ''}">
        ${rank === 1 ? '<div class="lb-crown"><svg><use href="#i-crown"/></svg></div>' : ''}
        <div class="lb-avatar"><canvas width="200" height="190" data-lb-hero="${r.hero}"></canvas>${r.isPlayer ? '<span class="lb-you">你</span>' : ''}</div>
        <b class="lb-name">${esc(r.name)}</b>
        <span class="lb-score"><svg><use href="#i-star"/></svg> ${r.score.toLocaleString()}</span>
        <div class="lb-block"><span>${rank}</span><small>${esc(r.tag)}</small></div>
      </div>`;
    }).join('');
    $$('#lb-podium canvas[data-lb-hero]').forEach((cv) => {
      const c = cv.getContext('2d'); A.drawHeroSprite(c, cv.dataset.lbHero, 100, 100, 165);
    });
    $('#lb-me').innerHTML = `<div class="lb-me-card ${me.rank <= 3 ? 'top' : ''}">
      <span class="lb-me-rank">#${me.rank}</span>
      <canvas width="80" height="80" data-lb-mini="${me.hero}"></canvas>
      <div class="lb-me-info"><small>我的排名</small><b>${esc(me.name)}</b></div>
      <div class="lb-me-score"><small>最佳积分</small><b>${me.score.toLocaleString()}</b></div>
    </div>`;
    const miniMe = $('#lb-me canvas'); if (miniMe) { const c = miniMe.getContext('2d'); A.drawHeroSprite(c, miniMe.dataset.lbMini, 40, 40, 66); }
    const rest = rows.slice(3);
    $('#lb-list').innerHTML = rest.map((r) => `<div class="lb-row ${r.isPlayer ? 'is-me' : ''}">
      <span class="lb-row-rank">${r.rank}</span>
      <canvas width="64" height="64" data-lb-mini="${r.hero}"></canvas>
      <div class="lb-row-name"><b>${esc(r.name)}</b><small>${esc(r.tag)}</small></div>
      <span class="lb-row-score"><svg><use href="#i-star"/></svg>${r.score.toLocaleString()}</span>
    </div>`).join('');
    $$('#lb-list canvas[data-lb-mini]').forEach((cv) => { const c = cv.getContext('2d'); A.drawHeroSprite(c, cv.dataset.lbMini, 32, 34, 54); });
  }

  /* ============================================================
     设置 / 玩法说明 / 确认框
     ============================================================ */
  function openSettings() {
    syncSettingsUI();
    openModal('modal-settings');
  }
  function syncSettingsUI() {
    const mu = Math.round((save.settings.music != null ? save.settings.music : 0.55) * 100);
    const sf = Math.round((save.settings.sfx != null ? save.settings.sfx : 0.75) * 100);
    $('#set-music').value = mu; $('#set-music-val').textContent = mu + '%';
    $('#set-sfx').value = sf; $('#set-sfx-val').textContent = sf + '%';
    const sh = $('#set-shake'); sh.classList.toggle('on', save.settings.shake !== false); sh.setAttribute('aria-checked', String(save.settings.shake !== false));
    syncSoundUI();
  }
  function bindSettings() {
    $('#set-music').addEventListener('input', (e) => {
      const v = Number(e.target.value); save.settings.music = v / 100; $('#set-music-val').textContent = v + '%'; AU.setVolumes(save.settings.music, save.settings.sfx); saveData();
    });
    $('#set-music').addEventListener('change', () => AU.play('click'));
    $('#set-sfx').addEventListener('input', (e) => {
      const v = Number(e.target.value); save.settings.sfx = v / 100; $('#set-sfx-val').textContent = v + '%'; AU.setVolumes(save.settings.music, save.settings.sfx); saveData();
    });
    $('#set-sfx').addEventListener('change', () => AU.play('click'));
    $('#set-shake').addEventListener('click', () => {
      save.settings.shake = !(save.settings.shake !== false); syncSettingsUI(); saveData(); AU.play('click');
      if (game) game.shakeEnabled = save.settings.shake;
    });
    $('#set-sound').addEventListener('click', () => { toggleMute(); });
    $('#btn-reset-progress').addEventListener('click', () => {
      openConfirm({ icon: '!', title: '重置游戏进度？', text: '金币、宝石、已解锁英雄、任务与排行榜记录都会清空，且无法恢复。', okText: '确认重置', danger: true, onOk: () => {
        try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
        save = freshSave(); saveData(); AU.muted = false; if (AU.master) AU.master.gain.value = 0.9; AU.setVolumes(save.settings.music, save.settings.sfx);
        syncSettingsUI(); updateAllLobby(); closeModal('modal-confirm', true); closeModal('modal-settings', true);
        AU.play('back'); toast('游戏进度已重置，重新出发吧！', { icon: 'i-refresh' });
      } });
    });
  }
  function openConfirm(opt) {
    $('#confirm-title').textContent = opt.title || '确认操作';
    $('#confirm-text').textContent = opt.text || '';
    $('#confirm-icon').textContent = opt.icon || '!';
    const ok = $('#btn-confirm-ok');
    ok.textContent = opt.okText || '确定';
    ok.classList.toggle('danger', opt.danger !== false);
    $('#btn-confirm-cancel').textContent = opt.cancelText || '取消';
    confirmCb = opt.onOk || null;
    openModal('modal-confirm');
    AU.play('click');
  }
  function cancelConfirm() {
    confirmCb = null; closeModal('modal-confirm', true); AU.play('back');
  }
  function populateTips() {
    const ul = $('#howto-tips'); if (!ul) return;
    ul.innerHTML = D.TIPS.map((t) => `<li>${t}</li>`).join('');
  }
  function bindModals() {
    // 通用关闭按钮
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => {
      const m = b.closest('.modal'); if (!m) return; AU.play('back'); closeByUser(m.id);
    }));
    // 点击遮罩关闭
    $$('.modal').forEach((m) => m.addEventListener('mousedown', (e) => {
      if (e.target !== m) return;
      if (m.id === 'modal-pause' || m.id === 'modal-death') return;
      if (m.id === 'modal-confirm') { cancelConfirm(); return; }
      AU.play('back'); closeByUser(m.id);
    }));
    bindHeroModal();
    bindMissionsModal();
    $('#btn-confirm-cancel').addEventListener('click', cancelConfirm);
    $('#btn-confirm-ok').addEventListener('click', () => {
      const cb = confirmCb; confirmCb = null; closeModal('modal-confirm', true); if (cb) cb();
    });
  }

  /* ============================================================
     开局、游戏事件与 HUD
     ============================================================ */
  function startGame() {
    AU.init(); AU.startMusic(); AU.resume();
    refreshDaily();
    const mode = getMode(save.selectedMode), map = getMap(save.selectedMap), hero = getHero(save.hero);
    gameToken++;
    const token = gameToken;
    closeAllModals();
    currentMode = mode; currentMap = map; currentHero = hero;
    gameFinished = false; lastResult = null; bonusReward = null; sessionCoins = 0; sessionGems = 0;
    killTimes = []; hudBoardCache = ''; hudTeamCache = ''; deathInfo = null;
    lobbyScene.stop();
    if (bonus) bonus.hide();
    setScreen('game');
    // 重置 HUD
    $('#hud-toasts').innerHTML = '';
    $('#hud-banner').classList.remove('show');
    $('#hud-coins').textContent = '+0';
    $('#hud-shield').classList.remove('show');
    $('#hud-countdown').classList.remove('show', 'go');
    $('#hud-hint').classList.remove('hide');
    $('#hud-mode-name').textContent = mode.name;
    $('#hud-mode-sub').textContent = mode.teams ? '3 v 3 团队对决' : mode.br ? '6 人淘汰赛' : '8 人乱斗';
    $('#hud-percent').textContent = '0%';
    $('#hud-progress-fill').style.width = '0%';
    const p0 = D.PALETTE[0];
    $('#hud-progress').style.setProperty('--hud-color', p0.top);
    $('#hud-progress').style.setProperty('--hud-light', p0.light);
    $('#hud-team-row').style.display = mode.teams ? 'flex' : 'none';
    $('#hud-team-row').innerHTML = '';
    $('#hud-board-list').innerHTML = '';
    const mctx = $('#minimap-canvas').getContext('2d'); mctx.clearRect(0, 0, 184, 136);
    game.start({ mode, map, hero, playerName: save.name.trim() || '纸片玩家', shake: save.settings.shake !== false, onEvent: handleGameEvent });
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => { if (token === gameToken) hideHint(); }, 7500);
  }
  function hideHint() { const h = $('#hud-hint'); if (h) h.classList.add('hide'); }
  function addGameToast(html, type) {
    const layer = $('#hud-toasts');
    const el = document.createElement('div');
    el.className = 'hud-toast' + (type ? ' t-' + type : '');
    el.innerHTML = html;
    layer.appendChild(el);
    while (layer.children.length > 4) layer.removeChild(layer.firstElementChild);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 280); }, 2500);
  }
  function showBanner(text, tone) {
    const el = $('#hud-banner');
    clearTimeout(bannerTimer);
    el.textContent = text;
    el.className = 'hud-banner tone-' + (tone || 'gold');
    void el.offsetWidth;
    el.classList.add('show');
    bannerTimer = setTimeout(() => { el.classList.remove('show'); }, 1500);
  }
  function showCountdown(val) {
    const box = $('#hud-countdown'), txt = $('#countdown-text'), sub = $('#countdown-sub');
    clearTimeout(countdownHideTimer);
    box.classList.add('show');
    box.classList.toggle('go', val === 0);
    txt.textContent = val > 0 ? String(val) : '开始!';
    sub.textContent = val > 0 ? '准备好了吗？' : '离开领地画出轨迹，再回到自己的领地！';
    txt.classList.remove('pop'); void txt.offsetWidth; txt.classList.add('pop');
    if (val > 0) AU.play('countdown');
    else {
      AU.play('go');
      countdownHideTimer = setTimeout(() => { box.classList.remove('show', 'go'); }, 950);
    }
  }
  function handleGameEvent(type, data) {
    switch (type) {
      case 'countdown': showCountdown(data.value); break;
      case 'capture': onCapture(data); break;
      case 'kill': onKill(data); break;
      case 'playerDied': onPlayerDied(data); break;
      case 'revive': addGameToast('<span class="gt-ico shield">◆</span> 复活成功，护盾已生效！', 'shield'); AU.play('shield'); break;
      case 'win': onWin(data); break;
      case 'lose': onLose(data); break;
      case 'hud': updateHud(data); break;
      default: break;
    }
  }
  function updateMissionProgress(field, amount) {
    refreshDaily();
    save.missions[field] = (Number(save.missions[field]) || 0) + amount;
    updateMissionBadge();
  }
  function onCapture(data) {
    updateMissionProgress('cap', data.cells);
    save.totalCaptured = (Number(save.totalCaptured) || 0) + data.cells;
    save.hasCaptured = 1;
    save.bestPercent = Math.max(Number(save.bestPercent) || 0, Math.round(data.percent * 10) / 10);
    save.coins += data.coins; if (data.gems) save.gems += data.gems;
    sessionCoins += data.coins; sessionGems += data.gems;
    saveData(); updateCurrencyUI();
    $('#hud-coins').textContent = '+' + sessionCoins;
    addGameToast(`<span class="gt-ico cap">▲</span> 围地 <b>+${data.cells} 格</b> <em>+${data.coins} 金币</em>${data.gems ? ` <em class="gem">+${data.gems} 宝石</em>` : ''}`, 'cap');
    AU.play(data.big ? 'bigCapture' : 'capture');
    if (data.big) showBanner('漂亮圈地！', 'gold');
  }
  function onKill(data) {
    if (!data.byPlayer) return;
    updateMissionProgress('kills', 1);
    save.totalKills = (Number(save.totalKills) || 0) + 1;
    save.coins += data.coins; sessionCoins += data.coins;
    saveData(); updateCurrencyUI();
    $('#hud-coins').textContent = '+' + sessionCoins;
    const now = performance.now();
    killTimes = killTimes.filter((t) => now - t < 2200); killTimes.push(now);
    const n = killTimes.length;
    const text = n >= 3 ? chineseNum(n) + '杀！' : n === 2 ? '双杀！' : '淘汰！';
    showBanner(text, n >= 2 ? 'pink' : 'cyan');
    addGameToast(`<span class="gt-ico kill">✦</span> 淘汰了 <b>${esc(data.victimName)}</b> <em>+${data.coins} 金币</em>`, 'kill');
    AU.play('kill');
  }
  function onWin(data) {
    if (gameFinished) return;
    lastResult = game.getResults(); lastResult.won = true;
    registerGameFinished(lastResult);
    AU.play('win');
    showBanner(data.reason === 'map' ? '100% 领地制霸！' : '最后的赢家！', 'gold');
    const token = gameToken;
    clearTimeout(winTimer);
    winTimer = setTimeout(() => {
      if (token !== gameToken || currentScreen !== 'game') return;
      if (data.reason === 'map') enterBonusFlow(); else showResultScreen(lastResult);
    }, 1100);
  }
  function onLose(data) {
    if (gameFinished) return;
    lastResult = game.getResults(); lastResult.won = false;
    registerGameFinished(lastResult);
    AU.play('death');
    showBanner('领地失守…', 'blue');
    const token = gameToken;
    clearTimeout(winTimer);
    winTimer = setTimeout(() => {
      if (token !== gameToken || currentScreen !== 'game') return;
      showResultScreen(lastResult);
    }, 950);
  }
  function registerGameFinished(result) {
    if (gameFinished) return;
    gameFinished = true;
    save.gamesPlayed = (Number(save.gamesPlayed) || 0) + 1;
    if (result.won) save.wins = (Number(save.wins) || 0) + 1;
    save.bestPercent = Math.max(Number(save.bestPercent) || 0, Math.round((Number(result.percent) || 0) * 10) / 10);
    save.bestKills = Math.max(Number(save.bestKills) || 0, Number(result.kills) || 0);
    updateMissionProgress('games', 1);
    const pts = getPlayerPoints();
    save.bestScore = Math.max(Number(save.bestScore) || 0, pts);
    saveData();
  }
  function finalizeAbandoned() {
    if (!gameFinished) {
      const r = game.getResults(); r.won = false;
      registerGameFinished(r);
    }
  }

  /* ---------- HUD 更新 ---------- */
  function updateHud(data) {
    const pct = Math.max(0, Math.min(100, data.percent || 0));
    $('#hud-percent').textContent = pct >= 99.999 ? '100%' : Math.floor(pct) + '%';
    $('#hud-progress-fill').style.width = pct.toFixed(1) + '%';
    const pl = data.player;
    if (pl) {
      if (pl.shield > 0.05) {
        $('#hud-shield').classList.add('show');
        $('#hud-shield-text').textContent = '护盾 ' + pl.shield.toFixed(1) + 's';
      } else $('#hud-shield').classList.remove('show');
    }
    // 团队比分
    if (currentMode && currentMode.teams && data.teamScores) {
      const a = data.teamScores[0] || 0, b = data.teamScores[1] || 0;
      const key = a.toFixed(0) + '|' + b.toFixed(0);
      if (key !== hudTeamCache) {
        hudTeamCache = key;
        $('#hud-team-row').innerHTML = `<span class="team-pill team-yellow"><i></i>黄队 <b>${a.toFixed(0)}%</b></span><span class="team-vs">VS</span><span class="team-pill team-purple"><i></i>紫队 <b>${b.toFixed(0)}%</b></span>`;
      }
    }
    // 实时排行
    const rows = data.rows || [];
    const meIdx = rows.findIndex((r) => r.isPlayer);
    let show = rows.slice(0, 6);
    if (meIdx > 5) show = rows.slice(0, 5).concat([rows[meIdx]]);
    const html = show.map((r, i) => {
      const gap = meIdx > 5 && i === 5 ? '<div class="board-gap">···</div>' : '';
      return gap + `<div class="board-row ${r.isPlayer ? 'me' : ''} ${!r.alive ? 'out' : ''}">
        <span class="b-rank ${r.rank <= 3 ? 'top' : ''}">${r.rank}</span>
        <span class="b-dot" style="background:${r.color}"></span>
        <span class="b-name">${esc(r.name)}${r.isPlayer ? '<em>你</em>' : ''}${!r.alive && !r.eliminated ? '<small>复活中</small>' : ''}</span>
        <span class="b-pct">${fmtPct(r.pct)}</span>
      </div>`;
    }).join('');
    if (html !== hudBoardCache) {
      hudBoardCache = html;
      $('#hud-board-list').innerHTML = html;
      $('#hud-count').textContent = currentMode && currentMode.teams ? '3 v 3' : rows.length + ' 人';
    }
    // 小地图
    const mctx = $('#minimap-canvas').getContext('2d');
    game.drawMinimap(mctx, 184, 136);
  }

  /* ---------- 暂停 ---------- */
  function updatePauseStats() {
    const hud = game.getHudData();
    const me = hud.rows.find((r) => r.isPlayer);
    $('#pause-stats').innerHTML = `
      <div class="pause-stat"><small>当前领地</small><b>${fmtPct(hud.percent)}</b></div>
      <div class="pause-stat"><small>实时排名</small><b>#${me ? me.rank : '-'}</b></div>
      <div class="pause-stat"><small>已淘汰</small><b>${hud.player ? hud.player.kills : 0}</b></div>
      <div class="pause-stat"><small>本局金币</small><b>+${sessionCoins}</b></div>`;
  }
  function pauseGame() {
    if (currentScreen !== 'game' || game.state !== 'playing') return;
    game.pause(); updatePauseStats(); openModal('modal-pause'); AU.play('click');
  }
  function resumeGame() {
    if (currentScreen !== 'game') return;
    closeModal('modal-pause', true);
    if (game.state === 'paused') game.resume();
    AU.play('click');
  }
  function togglePause() {
    if (currentScreen !== 'game') return;
    if (game.state === 'playing') pauseGame();
    else if (game.state === 'paused') resumeGame();
  }

  /* ---------- 淘汰 / 复活 ---------- */
  function onPlayerDied(data) {
    deathInfo = data.revive || game.getReviveInfo();
    AU.play('death');
    const cv = $('#death-hero-canvas'); const c = cv.getContext('2d'); c.clearRect(0, 0, cv.width, cv.height);
    c.save(); const g = c.createRadialGradient(110, 115, 10, 110, 115, 115); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(0.7, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.arc(110, 112, 112, 0, Math.PI * 2); c.fill();
    A.drawHeroSprite(c, currentHero ? currentHero.id : save.hero, 110, 118, 188); c.restore();
    const titles = { trail: '轨迹被截断了！', territory: '领地失守！', enclosed: '被围住了！', wall: '撞上边界了！', self: '被自己绊倒了！' };
    $('#death-title').textContent = titles[data.cause] || '被淘汰了！';
    $('#death-cause').textContent = data.causeText || '遭到了对手的伏击';
    $('#death-stats').innerHTML = `
      <div class="death-stat"><small>领地占比</small><b>${fmtPct(data.percent)}</b></div>
      <div class="death-stat"><small>淘汰对手</small><b>${data.kills}</b></div>
      <div class="death-stat"><small>剩余领地</small><b>${data.cells} 格</b></div>`;
    refreshDeathRevive(deathInfo);
    openModal('modal-death');
  }
  function refreshDeathRevive(info) {
    const btn = $('#btn-revive'), label = $('#revive-label'), note = $('#death-note');
    btn.disabled = false; btn.classList.remove('free');
    if (!info || info.revivesLeft <= 0) {
      btn.disabled = true; label.textContent = '复活次数已用完';
      note.textContent = '本局已经无法复活，点击下方重新开始或返回大厅。';
    } else if (info.freeLeft > 0) {
      label.textContent = `免费复活（剩余 ${info.freeLeft} 次）`; btn.classList.add('free');
      note.textContent = '英雄能力触发：本次复活不消耗宝石，并保留全部领地。';
    } else if (save.gems >= info.cost) {
      label.textContent = `宝石复活（${info.cost} 宝石 · 剩 ${info.revivesLeft} 次）`;
      note.textContent = '复活后保留全部领地，并获得护盾保护。';
    } else {
      btn.disabled = true; label.textContent = `宝石不足（需要 ${info.cost} 宝石）`;
      note.textContent = `还差 ${info.cost - save.gems} 宝石，可以重新开始或返回大厅。`;
    }
  }
  function doRevive() {
    if (currentScreen !== 'game' || game.state !== 'dead') return;
    const info = game.getReviveInfo();
    if (info.revivesLeft <= 0) { AU.play('deny'); return; }
    let useFree = info.freeLeft > 0, cost = 0;
    if (!useFree) {
      cost = info.cost;
      if (save.gems < cost) { AU.play('deny'); toast('宝石不足，无法复活', { icon: 'i-gem', type: 'warn' }); return; }
      save.gems -= cost; saveData(); updateCurrencyUI();
    }
    // 引擎内会再次扣减免费复活/复活次数
    let ok = false;
    try { ok = game.revivePlayer(useFree); } catch (e) { ok = false; }
    if (ok) {
      closeModal('modal-death', true);
      AU.play('revive');
    } else {
      if (cost) { save.gems += cost; saveData(); updateCurrencyUI(); }
      AU.play('deny'); toast('复活失败，请重新开始或返回大厅', { icon: 'i-info', type: 'warn' });
    }
  }

  /* ============================================================
     奖励关卡
     ============================================================ */
  function enterBonusFlow() {
    if (!lastResult) lastResult = game.getResults();
    try { game.stop(); } catch (e) {}
    currentScreen = 'bonus'; setScreen('bonus');
    $('#bonus-start').classList.add('show');
    $('#bonus-end').classList.remove('show');
    $('#btn-bonus-skip').hidden = true;
    $('#bonus-coins').textContent = '+0'; $('#bonus-gems').textContent = '+0';
    $('#bonus-time').textContent = '15.0'; $('#bonus-time-fill').style.width = '100%';
    bonus.show(currentHero.id, { onUpdate: onBonusUpdate, onEnd: onBonusEnd });
    AU.play('win');
  }
  function onBonusUpdate(d) {
    $('#bonus-coins').textContent = '+' + d.coins;
    $('#bonus-gems').textContent = '+' + d.gems;
    $('#bonus-time').textContent = Math.max(0, d.timeLeft).toFixed(1);
    $('#bonus-time-fill').style.width = Math.max(0, Math.min(100, (d.timeLeft / 15) * 100)) + '%';
  }
  function onBonusEnd(d) {
    bonusReward = { coins: d.coins, gems: d.gems, skipped: d.skipped };
    if (d.coins) addCoins(d.coins);
    if (d.gems) addGems(d.gems);
    if (lastResult) {
      lastResult.bonus = { coins: d.coins, gems: d.gems, skipped: d.skipped };
      lastResult.totalCoins = (Number(lastResult.coins) || 0) + d.coins;
      lastResult.totalGems = (Number(lastResult.gems) || 0) + d.gems;
    }
    $('#btn-bonus-skip').hidden = true;
    $('#bonus-result').innerHTML = `
      <div class="bonus-res-item"><svg><use href="#i-coin"/></svg><b>+${d.coins}</b><span>金币</span></div>
      <div class="bonus-res-item gem"><svg><use href="#i-gem"/></svg><b>+${d.gems}</b><span>宝石</span></div>`;
    $('#bonus-end').classList.add('show');
    AU.play('win');
  }
  function bindBonus() {
    $('#btn-bonus-go').addEventListener('click', () => {
      AU.play('click');
      $('#bonus-start').classList.remove('show');
      $('#btn-bonus-skip').hidden = false;
      bonus.begin();
    });
    $('#btn-bonus-skip').addEventListener('click', () => {
      if (bonus.state === 'running') { AU.play('click'); bonus.finish(true); }
    });
    $('#btn-bonus-finish').addEventListener('click', () => {
      AU.play('click'); bonus.hide();
      showResultScreen(lastResult || {});
    });
  }

  /* ============================================================
     结算
     ============================================================ */
  function showResultScreen(data) {
    if (!data) data = { rows: [], won: false, modeId: save.selectedMode, mapId: save.selectedMap, percent: 0, kills: 0, cells: 0, time: 0, coins: 0, gems: 0 };
    try { if (game && game.running) game.stop(); } catch (e) {}
    currentScreen = 'result'; setScreen('result');
    const mode = getMode(data.modeId || (currentMode && currentMode.id) || save.selectedMode);
    const map = getMap(data.mapId || (currentMap && currentMap.id) || save.selectedMap);
    const won = !!data.won;
    $('#result-kicker').textContent = won ? '对局结算 · 胜利' : '对局结算 · 本局结束';
    const title = won ? (mode.br ? '最后的赢家！' : mode.teams ? '团队胜利！' : '领地制霸！') : (mode.br ? '遗憾出局' : '再接再厉！');
    const titleEl = $('#result-title'); titleEl.textContent = title; titleEl.className = won ? 'is-win' : 'is-lose';
    $('#result-mode').textContent = mode.name;
    $('#result-map').textContent = map.name;
    const status = $('#result-status'); status.textContent = won ? '胜利' : (mode.br ? '出局' : '落败'); status.className = 'pill pill-status ' + (won ? 'win' : 'lose');
    const rows = Array.isArray(data.rows) ? data.rows : [];
    const top = rows.slice(0, 3);
    const order = [top[1], top[0], top[2]].filter(Boolean);
    const podium = $('#result-podium');
    podium.innerHTML = order.map((r) => {
      const rank = r.rank || 1;
      const meta = mode.teams ? `领地 ${Number(r.pct || 0).toFixed(1)}% · ${esc(r.teamName || '')}` : `领地 ${Number(r.pct || 0).toFixed(1)}%`;
      return `<div class="podium-spot rank-${rank} ${r.isPlayer ? 'is-me' : ''}">
        ${rank === 1 ? '<div class="podium-crown"><svg><use href="#i-crown"/></svg></div>' : ''}
        <div class="podium-avatar"><canvas width="280" height="250" data-podium-hero="${r.hero}"></canvas>${r.isPlayer ? '<span class="podium-you">你</span>' : ''}</div>
        <div class="podium-name">${esc(r.name || '纸片玩家')}</div>
        <div class="podium-meta">${meta}</div>
        <div class="podium-block"><span class="podium-rank">${rank}</span><small>${Number(r.kills) || 0} 淘汰</small></div>
      </div>`;
    }).join('');
    $$('#result-podium canvas[data-podium-hero]').forEach((cv) => {
      const c = cv.getContext('2d'); A.drawHeroSprite(c, cv.dataset.podiumHero, 140, 130, 198);
    });
    const p = data.playerRow || rows.find((r) => r.isPlayer) || { name: save.name, hero: save.hero, rank: '-', pct: data.percent || 0, kills: data.kills || 0, cells: data.cells || 0, teamPct: data.percent || 0 };
    const mainPct = mode.teams ? Number(p.teamPct != null ? p.teamPct : data.percent) : Number(p.pct != null ? p.pct : data.percent);
    const bonus = data.bonus || null;
    const totalCoins = data.totalCoins != null ? data.totalCoins : (data.coins || 0);
    const totalGems = data.totalGems != null ? data.totalGems : (data.gems || 0);
    const teamHtml = mode.teams && data.teamScores ? `<div class="summary-teams"><span class="team-pill team-yellow"><i></i>黄队 <b>${Number(data.teamScores[0] || 0).toFixed(1)}%</b></span><span class="team-vs">VS</span><span class="team-pill team-purple"><i></i>紫队 <b>${Number(data.teamScores[1] || 0).toFixed(1)}%</b></span></div>` : '';
    $('#result-summary').innerHTML = `
      <div class="summary-me-card">
        <div class="summary-avatar"><canvas width="110" height="110" data-summary-hero="${p.hero || save.hero}"></canvas></div>
        <div class="summary-me-info"><small>你的成绩</small><b>${esc(p.name || save.name)}</b><span>${mode.name} · 第 ${p.rank || '-'} 名</span></div>
        <span class="summary-rank ${Number(p.rank) === 1 ? 'gold' : ''}">#${p.rank || '-'}</span>
      </div>
      <div class="summary-stats">
        <div class="summary-stat"><small>领地占比</small><b>${Number(mainPct || 0).toFixed(1)}%</b></div>
        <div class="summary-stat"><small>淘汰对手</small><b>${Number(data.kills) || 0}</b></div>
        <div class="summary-stat"><small>占领格数</small><b>${Number(p.cells != null ? p.cells : data.cells) || 0}</b></div>
        <div class="summary-stat"><small>对局用时</small><b>${fmtTime(data.time)}</b></div>
      </div>
      ${teamHtml}
      <div class="summary-rewards">
        <div class="reward-line"><span>对局金币</span><b class="gold"><svg><use href="#i-coin"/></svg>+${Number(data.coins) || 0}</b></div>
        <div class="reward-line"><span>对局宝石</span><b class="pink"><svg><use href="#i-gem"/></svg>+${Number(data.gems) || 0}</b></div>
        ${bonus ? `<div class="reward-line bonus"><span>奖励关卡</span><b class="gold"><svg><use href="#i-coin"/></svg>+${bonus.coins}</b><b class="pink"><svg><use href="#i-gem"/></svg>+${bonus.gems}</b></div>` : ''}
      </div>
      <div class="summary-total"><span>本局总收益</span><b>+${totalCoins} 金币 · +${totalGems} 宝石</b></div>
      <p class="summary-note">${won ? '太棒了！奖励已存入你的账户，继续挑战更高纪录吧。' : '别灰心，利用护盾和英雄能力，下一局把土地全圈回来！'}</p>`;
    const scv = $('#result-summary canvas[data-summary-hero]');
    if (scv) { const c = scv.getContext('2d'); A.drawHeroSprite(c, scv.dataset.summaryHero, 55, 58, 86); }
    AU.init(); AU.startMusic();
  }

  /* ============================================================
     离开对局 / 返回大厅
     ============================================================ */
  function leaveToLobby() {
    gameToken++;
    clearTimeout(winTimer); clearTimeout(hintTimer); clearTimeout(countdownHideTimer);
    closeAllModals();
    if (game) game.stop();
    if (bonus) bonus.hide();
    setScreen('lobby');
    lobbyScene.resize(); lobbyScene.start();
    updateAllLobby();
    AU.startMusic();
  }

  /* ============================================================
     输入：键盘 / 摇杆 / 滑动
     ============================================================ */
  function bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') { if (e.code === 'Escape') e.target.blur(); return; }
      if (e.code === 'Escape') {
        if (modalStack.length) {
          const top = topModal();
          e.preventDefault();
          if (top === 'modal-confirm') cancelConfirm();
          else if (top === 'modal-pause') resumeGame();
          else if (top === 'modal-death') { /* 必须选择操作 */ }
          else { closeByUser(top); AU.play('back'); }
        } else if (currentScreen === 'game') {
          if (game.state === 'playing') pauseGame();
        }
        return;
      }
      if (modalStack.length) return;
      if (currentScreen === 'game') {
        const d = DIR_KEYS[e.code];
        if (d) {
          e.preventDefault();
          if (e.repeat) return;
          if (game.state === 'playing') { game.setDir(d[0], d[1]); hideHint(); }
          return;
        }
        if (e.code === 'Space') {
          e.preventDefault();
          if (e.repeat) return;
          togglePause();
          return;
        }
        if (e.code === 'KeyP' && !e.repeat) togglePause();
      }
    });
  }
  function bindTouch() {
    // 虚拟摇杆
    const joy = $('#joystick'), knob = $('#joystick-knob'), base = joy.querySelector('.joystick-base');
    function joyUpdate(e) {
      if (!joystick.active || e.pointerId !== joystick.pointerId) return;
      const r = base.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const max = r.width * 0.3;
      const len = Math.hypot(dx, dy);
      const cl = Math.min(len, max);
      knob.style.transform = `translate(${len ? (dx / len) * cl : 0}px, ${len ? (dy / len) * cl : 0}px)`;
      if (len > 12) {
        let dir = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
        const key = dir[0] + ',' + dir[1];
        if (joystick.lastDir !== key) {
          joystick.lastDir = key;
          if (currentScreen === 'game' && game.state === 'playing') { game.setDir(dir[0], dir[1]); hideHint(); }
        }
      }
    }
    function joyEnd(e) {
      if (!joystick.active || (e.pointerId != null && e.pointerId !== joystick.pointerId)) return;
      joystick.active = false; joystick.pointerId = null; joystick.lastDir = null; knob.style.transform = 'translate(0px,0px)';
    }
    joy.addEventListener('pointerdown', (e) => {
      if (currentScreen !== 'game') return;
      e.preventDefault();
      joystick.active = true; joystick.pointerId = e.pointerId; joystick.lastDir = null;
      try { joy.setPointerCapture(e.pointerId); } catch (err) {}
      joyUpdate(e);
    });
    joy.addEventListener('pointermove', joyUpdate);
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);
    joy.addEventListener('lostpointercapture', joyEnd);

    // 在游戏画面上滑动控制
    const cv = $('#game-canvas');
    cv.addEventListener('pointerdown', (e) => {
      if (currentScreen !== 'game' || game.state !== 'playing') return;
      swipe.active = true; swipe.pointerId = e.pointerId; swipe.x = e.clientX; swipe.y = e.clientY; swipe.lastDir = null;
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    });
    cv.addEventListener('pointermove', (e) => {
      if (!swipe.active || e.pointerId !== swipe.pointerId || currentScreen !== 'game' || game.state !== 'playing') return;
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
      const dir = Math.abs(dx) >= Math.abs(dy) ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
      const key = dir[0] + ',' + dir[1];
      if (swipe.lastDir !== key) { swipe.lastDir = key; game.setDir(dir[0], dir[1]); hideHint(); }
      // 重新设置基准点，方便连续转向
      swipe.x = e.clientX; swipe.y = e.clientY; swipe.lastDir = null;
    });
    const endSwipe = (e) => { if (e.pointerId === swipe.pointerId) { swipe.active = false; swipe.pointerId = null; } };
    cv.addEventListener('pointerup', endSwipe);
    cv.addEventListener('pointercancel', endSwipe);
    cv.addEventListener('lostpointercapture', endSwipe);
  }

  function bindGameButtons() {
    $('#btn-pause').addEventListener('click', () => { if (currentScreen === 'game') { if (game.state === 'playing') pauseGame(); else if (game.state === 'paused') resumeGame(); } });
    $('#btn-resume').addEventListener('click', resumeGame);
    $('#btn-pause-restart').addEventListener('click', () => { if (currentScreen !== 'game') return; AU.play('click'); startGame(); });
    $('#btn-pause-howto').addEventListener('click', () => { AU.play('click'); openModal('modal-howto'); });
    $('#btn-pause-lobby').addEventListener('click', () => {
      AU.play('click');
      openConfirm({ icon: '!', title: '返回大厅？', text: '本局将不会计入结算，已经获得的金币、宝石与任务进度会保留。', okText: '返回大厅', danger: false, onOk: () => { leaveToLobby(); } });
    });
    // 淘汰弹窗
    $('#btn-revive').addEventListener('click', doRevive);
    $('#btn-death-result').addEventListener('click', () => {
      if (currentScreen !== 'game') return;
      AU.play('click'); finalizeAbandoned();
      // 放弃复活视为领地全部丢失
      try { game._dissolveTerritory(game.player); game.mapDirty = true; } catch (e) {}
      const res = game.getResults(); res.won = false; res.percent = 0; lastResult = res;
      closeModal('modal-death', true); game.freeze(); showResultScreen(res);
    });
    $('#btn-death-restart').addEventListener('click', () => {
      if (currentScreen !== 'game') return;
      AU.play('click'); finalizeAbandoned(); closeModal('modal-death', true); startGame();
    });
    $('#btn-death-lobby').addEventListener('click', () => {
      if (currentScreen !== 'game') return;
      AU.play('back'); finalizeAbandoned(); closeModal('modal-death', true); leaveToLobby();
    });
    // 结算按钮
    $('#btn-result-again').addEventListener('click', () => { AU.play('click'); startGame(); });
    $('#btn-result-lobby').addEventListener('click', () => { AU.play('back'); leaveToLobby(); });
    // 身体触摸设备标识
    if (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(max-width: 760px)').matches)) {
      document.body.classList.add('touch-device');
    }
  }

  /* ============================================================
     初始化
     ============================================================ */
  function init() {
    save = loadSave();
    refreshDaily();
    AU.muted = !!save.settings.muted;
    AU.setVolumes(save.settings.music != null ? save.settings.music : 0.55, save.settings.sfx != null ? save.settings.sfx : 0.75);
    lobbyScene = new A.LobbyScene($('#lobby-canvas'));
    game = new window.PaperGame($('#game-canvas'));
    bonus = new window.PaperBonus($('#bonus-canvas'));
    bindLobby(); bindModals(); bindMissionsModal(); bindSettings(); bindBonus(); bindKeyboard(); bindTouch(); bindGameButtons();
    populateTips();
    updateAllLobby();
    syncSoundUI();
    setScreen('lobby');
    lobbyScene.start();
    // 首次交互时初始化音频（浏览器自动播放策略）
    const kickAudio = () => {
      AU.init(); AU.resume(); AU.startMusic();
      document.removeEventListener('pointerdown', kickAudio);
      document.removeEventListener('keydown', kickAudio);
    };
    document.addEventListener('pointerdown', kickAudio);
    document.addEventListener('keydown', kickAudio);
    // 页面切到后台时自动暂停对局
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && currentScreen === 'game' && game.state === 'playing') pauseGame();
    });
    // 调试与自动化测试辅助（不影响正常游玩）
    window.__paperio = {
      get save() { return save; }, get game() { return game; }, get bonus() { return bonus; },
      get screen() { return currentScreen; },
      startGame, leaveToLobby, enterBonusFlow, _debug: { openModal, closeModal, showResultScreen, startBonus() { if (currentScreen === 'bonus') { $('#bonus-start').classList.remove('show'); $('#btn-bonus-skip').hidden = false; bonus.begin(); } } }
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
