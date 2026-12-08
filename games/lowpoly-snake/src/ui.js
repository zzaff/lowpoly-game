import { ARENA_RADIUS } from "./config.js";
import { formatTime } from "./utils.js";
import { BACKGROUNDS, RARITIES, SKINS, getSkin } from "./profile.js";

const REWARDS = [400, 500, 10, 200, 1000, 200, 600, 5000];

function remainingText(ms) {
  if (ms <= 0) return "";
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function skinColor(skin) {
  return skin.id === "custom" ? skin.color : skin.color;
}

export class UI {
  constructor({ profile, callbacks }) {
    this.profile = profile;
    this.callbacks = callbacks;
    this.isTouch = window.matchMedia("(pointer: coarse)").matches;

    this.hud = document.getElementById("hud");
    this.menu = document.getElementById("menu");
    this.modes = document.getElementById("modes");
    this.modal = document.getElementById("modal");
    this.pause = document.getElementById("pause");
    this.gameover = document.getElementById("gameover");
    this.loading = document.getElementById("loading");
    this.error = document.getElementById("error");
    this.edge = document.getElementById("edge-vignette");
    this.weight = document.getElementById("weight-value");
    this.length = document.getElementById("length-value");
    this.boost = document.getElementById("boost-fill");
    this.leaderboard = document.getElementById("leaderboard-list");
    this.toastEl = document.getElementById("toast");
    this.minimap = document.getElementById("minimap");
    this.ctx = this.minimap.getContext("2d");
    this.mobileBoost = document.getElementById("mobile-boost");
    this.soundButtons = [document.getElementById("sound-btn"), document.getElementById("menu-sound-btn")];

    this.coinCount = document.getElementById("coin-count");
    this.gemCount = document.getElementById("gem-count");
    this.hudCoins = document.getElementById("hud-coins");
    this.hudGems = document.getElementById("hud-gems");
    this.hudLevel = document.getElementById("hud-level");
    this.levelNum = document.getElementById("level-num");
    this.xpFill = document.getElementById("xp-fill");
    this.xpText = document.getElementById("xp-text");
    this.bestLine = document.getElementById("best-line");
    this.skinName = document.getElementById("skin-name");
    this.skinSwatch = document.getElementById("skin-swatch");
    this.giftBadge = document.getElementById("gift-badge");
    this.freeBadge = document.getElementById("freecoins-badge");
    this.wheelBadge = document.getElementById("wheel-badge");

    this.challengeBanner = document.getElementById("challenge-banner");
    this.challengeIcon = document.getElementById("challenge-icon");
    this.challengeLabel = document.getElementById("challenge-label");
    this.challengeTime = document.getElementById("challenge-time");
    this.challengeFill = document.getElementById("challenge-fill");
    this.challengeProgress = document.getElementById("challenge-progress");
    this.modeName = document.getElementById("mode-name");
    this.statALabel = document.getElementById("stat-a-label");
    this.statAValue = document.getElementById("stat-a-value");
    this.statBLabel = document.getElementById("stat-b-label");
    this.statBValue = document.getElementById("stat-b-value");

    this.minimapTimer = 0;
    this.leaderboardTimer = 0;
    this.toastTimer = null;
    this.wheelRotation = 0;
    this.wheelSpinning = false;
    this.labFilter = "all";

    this.bind();
    this.refreshProfile();
    this.setSoundLabel(callbacks.isMuted ? callbacks.isMuted() : false);
    setInterval(() => this.updateBadges(), 1000);
  }

  bind() {
    document.getElementById("play-btn").addEventListener("click", () => this.openModes());
    document.getElementById("edit-btn").addEventListener("click", () => this.openLab("all"));
    document.getElementById("lab-btn").addEventListener("click", () => this.openLab("all"));
    document.getElementById("shop-btn").addEventListener("click", () => this.openShop());
    document.getElementById("gift-btn").addEventListener("click", () => this.openGift());
    document.getElementById("freecoins-btn").addEventListener("click", () => this.openFreeCoins());
    document.getElementById("wheel-btn").addEventListener("click", () => this.openWheel());
    document.getElementById("background-btn").addEventListener("click", () => this.openBackgrounds());
    document.getElementById("settings-btn").addEventListener("click", () => this.openSettings());

    document.getElementById("modes-close").addEventListener("click", () => {
      this.modes.classList.add("hidden");
      this.menu.classList.remove("hidden");
      this.callbacks.onCloseModes();
    });
    document.querySelectorAll(".mode-card").forEach((button) => {
      button.addEventListener("click", () => {
        const mode = button.dataset.mode;
        this.modes.classList.add("hidden");
        this.callbacks.onStartMode(mode);
      });
    });

    document.getElementById("modal-close").addEventListener("click", () => this.closeModal());
    this.modal.addEventListener("click", (event) => {
      if (event.target === this.modal) this.closeModal();
    });

    document.getElementById("restart-btn").addEventListener("click", () => this.callbacks.onRestart());
    document.getElementById("resume-btn").addEventListener("click", () => this.callbacks.onResume());
    document.getElementById("pause-btn").addEventListener("click", () => this.callbacks.onPause());
    document.getElementById("pause-menu-btn").addEventListener("click", () => this.callbacks.onMenu());
    document.getElementById("gameover-menu-btn").addEventListener("click", () => this.callbacks.onMenu());
    document.getElementById("change-mode-btn").addEventListener("click", () => this.callbacks.onChangeMode());
    document.getElementById("revive-btn").addEventListener("click", () => this.callbacks.onRevive());

    for (const button of this.soundButtons) {
      if (!button) continue;
      button.addEventListener("click", () => this.callbacks.onSound());
    }

    const boostDown = (event) => {
      event.preventDefault();
      if (this.mobileBoost.setPointerCapture && event.pointerId !== undefined) {
        try { this.mobileBoost.setPointerCapture(event.pointerId); } catch (error) {}
      }
      this.callbacks.onBoost(true);
    };
    const boostUp = (event) => {
      event.preventDefault();
      this.callbacks.onBoost(false);
    };
    this.mobileBoost.addEventListener("pointerdown", boostDown);
    this.mobileBoost.addEventListener("pointerup", boostUp);
    this.mobileBoost.addEventListener("pointercancel", boostUp);
    this.mobileBoost.addEventListener("pointerleave", boostUp);

    if (this.isTouch) {
      const move = document.getElementById("hint-move");
      const boost = document.getElementById("hint-boost");
      const pause = document.getElementById("hint-pause");
      if (move) move.textContent = "拖动屏幕";
      if (boost) boost.textContent = "加速按钮";
      if (pause) pause.textContent = "右上角按钮";
    }
  }

  setSoundLabel(muted) {
    for (const button of this.soundButtons) {
      if (!button) continue;
      if (button.id === "menu-sound-btn") button.textContent = muted ? "音效：关" : "音效：开";
      else {
        button.textContent = muted ? "×" : "♪";
        button.classList.toggle("off", muted);
      }
    }
  }

  refreshProfile() {
    const data = this.profile.data;
    this.levelNum.textContent = String(data.level);
    const need = this.profile.xpToNext;
    this.xpFill.style.width = `${Math.min(100, (data.xp / need) * 100)}%`;
    this.xpText.textContent = `${data.xp} / ${need}`;
    this.coinCount.textContent = data.coins.toLocaleString();
    this.gemCount.textContent = data.gems.toLocaleString();
    if (this.hudCoins) this.hudCoins.textContent = data.coins.toLocaleString();
    if (this.hudGems) this.hudGems.textContent = data.gems.toLocaleString();
    if (this.hudLevel) this.hudLevel.textContent = String(data.level);
    this.bestLine.textContent = data.best > 0 ? `最高重量 ${data.best.toLocaleString()}` : "最高重量 —";
    const skin = this.profile.skin;
    this.skinName.textContent = skin.id === "custom" ? "自定义" : skin.name;
    this.skinSwatch.style.background = skin.id === "custom" ? this.profile.customColor : skin.color;
    this.updateBadges();
  }

  updateBadges() {
    if (!this.giftBadge) return;
    const gift = this.profile.giftRemaining();
    this.giftBadge.textContent = gift > 0 ? remainingText(gift) : "可领取";
    const free = this.profile.freeCoinsRemaining();
    this.freeBadge.textContent = free > 0 ? remainingText(free) : "可领取";
    const wheel = this.profile.wheelRemaining();
    this.wheelBadge.textContent = wheel > 0 ? remainingText(wheel) : "可转动";
  }

  setLoading(progress) {
    const fill = document.getElementById("loading-fill");
    const status = document.getElementById("loading-status");
    const pct = Math.round(progress * 100);
    fill.style.width = `${pct}%`;
    status.textContent = `${pct}%`;
  }

  hideLoading() {
    this.loading.classList.add("hidden");
  }

  hideOverlays() {
    this.menu.classList.add("hidden");
    this.modes.classList.add("hidden");
    this.modal.classList.add("hidden");
    this.pause.classList.add("hidden");
    this.gameover.classList.add("hidden");
    this.error.classList.add("hidden");
  }

  showMenu() {
    this.hideOverlays();
    this.menu.classList.remove("hidden");
    this.hud.classList.add("hidden");
    this.mobileBoost.classList.add("hidden");
    this.edge.style.opacity = "0";
    this.refreshProfile();
  }

  openModes() {
    this.menu.classList.add("hidden");
    this.gameover.classList.add("hidden");
    this.pause.classList.add("hidden");
    this.modal.classList.add("hidden");
    this.modes.classList.remove("hidden");
    this.hud.classList.add("hidden");
    this.mobileBoost.classList.add("hidden");
    this.refreshProfile();
    this.callbacks.onOpenModes();
  }

  showPlaying(mode) {
    this.hideOverlays();
    this.hud.classList.remove("hidden");
    this.mobileBoost.classList.toggle("hidden", !this.isTouch);
    this.edge.style.opacity = "0";
    this.modeName.textContent = mode.short;
    this.challengeBanner.classList.add("hidden");
    this.refreshProfile();
  }

  showPause() {
    this.pause.classList.remove("hidden");
    this.mobileBoost.classList.add("hidden");
  }

  hidePause() {
    this.pause.classList.add("hidden");
    if (this.isTouch) this.mobileBoost.classList.remove("hidden");
  }

  showGameOver(result) {
    this.hud.classList.add("hidden");
    this.mobileBoost.classList.add("hidden");
    this.edge.style.opacity = "0";

    document.getElementById("victory-badge").classList.toggle("hidden", !result.victory);
    document.getElementById("new-best").classList.toggle("hidden", !result.isBest);
    document.getElementById("result-title").textContent = result.victory ? "胜利！" : "结算";
    document.getElementById("result-subtitle").textContent = result.subtitle;
    document.getElementById("final-rank").textContent = String(result.rank);
    document.getElementById("final-rank-suffix").textContent = "名";
    document.getElementById("final-max-weight").textContent = String(result.maxWeight);
    document.getElementById("final-knockouts").textContent = String(result.knockouts);
    document.getElementById("final-duration").textContent = formatTime(result.duration);
    document.getElementById("reward-row").textContent =
      `+${result.coins.toLocaleString()} 金币 · +${result.xp.toLocaleString()} 经验${result.gems ? ` · +${result.gems} 宝石` : ""}`;

    const revive = document.getElementById("revive-btn");
    revive.classList.toggle("hidden", !result.canRevive);
    if (result.canRevive) revive.textContent = `复活（${result.reviveCost} 金币）`;

    this.gameover.classList.remove("hidden");
  }

  showError(message) {
    document.getElementById("error-message").textContent = message;
    this.error.classList.remove("hidden");
    this.loading.classList.add("hidden");
  }

  flashChallengeComplete() {
    this.challengeBanner.classList.remove("completed");
    void this.challengeBanner.offsetWidth;
    this.challengeBanner.classList.add("completed");
  }

  updateChallenge(challenge) {
    if (!challenge) {
      this.challengeBanner.classList.add("hidden");
      return;
    }
    this.challengeBanner.classList.remove("hidden");
    this.challengeIcon.textContent = challenge.icon;
    this.challengeLabel.textContent = challenge.label;
    this.challengeTime.textContent = challenge.timeLimit > 0 ? formatTime(challenge.timeLeft) : "不限时";
    const pct = challenge.target > 0 ? Math.min(100, (challenge.progress / challenge.target) * 100) : 0;
    this.challengeFill.style.width = `${pct}%`;
    this.challengeProgress.textContent = challenge.progressText || "";
  }

  updateModeStats(mode, data) {
    this.modeName.textContent = mode.short;
    if (mode.id === "battle") {
      this.statALabel.textContent = "存活";
      this.statAValue.textContent = String(data.battleAlive);
      this.statBLabel.textContent = "时间";
      this.statBValue.textContent = formatTime(data.matchTime);
    } else if (mode.id === "arena") {
      this.statALabel.textContent = "排名";
      this.statAValue.textContent = `${data.rank} / ${data.totalPlayers}`;
      this.statBLabel.textContent = "时间";
      this.statBValue.textContent = formatTime(data.matchTime);
    } else {
      this.statALabel.textContent = "在线";
      this.statAValue.textContent = String(data.totalPlayers);
      this.statBLabel.textContent = "时间";
      this.statBValue.textContent = formatTime(data.matchTime);
    }
  }

  updateLeaderboard(player, snakes, ghosts, mode) {
    let entries;
    if (mode.id === "infinity" && ghosts && ghosts.length) {
      entries = [
        ...snakes.filter((snake) => snake.alive).map((snake) => ({
          name: snake.name,
          weight: snake.mass,
          color: `#${snake.color.getHexString()}`,
          player: snake.isPlayer,
          snake
        })),
        ...ghosts.map((ghost) => ({
          name: ghost.name,
          weight: ghost.weight,
          color: ghost.color,
          player: false,
          snake: null
        }))
      ];
    } else {
      entries = snakes
        .filter((snake) => snake.alive)
        .map((snake) => ({
          name: snake.name,
          weight: snake.mass,
          color: `#${snake.color.getHexString()}`,
          player: snake.isPlayer,
          snake
        }));
    }
    entries.sort((a, b) => b.weight - a.weight);
    const top = entries.slice(0, 5);
    const playerEntry = entries.find((entry) => entry.player);
    const playerIndex = playerEntry ? entries.indexOf(playerEntry) : -1;
    if (playerEntry && playerIndex >= 5) top.push(playerEntry);

    const fragment = document.createDocumentFragment();
    for (const entry of top) {
      const li = document.createElement("li");
      if (entry.player) li.classList.add("me");
      const rank = document.createElement("span");
      rank.className = "rank";
      rank.textContent = String(entries.indexOf(entry) + 1);
      const dot = document.createElement("span");
      dot.className = "dot";
      dot.style.background = entry.color;
      const name = document.createElement("span");
      name.className = "name";
      name.textContent = entry.name;
      const mass = document.createElement("span");
      mass.className = "mass";
      mass.textContent = String(Math.floor(entry.weight));
      li.append(rank, dot, name, mass);
      fragment.appendChild(li);
    }
    this.leaderboard.replaceChildren(fragment);
  }

  drawMinimap(player, snakes, food, mode, arenaRadius) {
    const ctx = this.ctx;
    const size = this.minimap.width;
    const center = size / 2;
    const radius = center - 14;
    const scale = radius / ARENA_RADIUS;
    ctx.clearRect(0, 0, size, size);

    ctx.beginPath();
    ctx.arc(center, center, radius + 8, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(23, 48, 51, 0.70)";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(232, 214, 163, 0.26)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 247, 230, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();

    for (const item of food.getActiveItems()) {
      if (!item.active) continue;
      ctx.beginPath();
      ctx.arc(center + item.x * scale, center + item.z * scale, item.temporary ? 3.2 : item.kind === "food" ? 2.2 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.globalAlpha = item.temporary ? 0.95 : 0.8;
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const snake of snakes) {
      if (!snake.alive) continue;
      const x = center + snake.headPos.x * scale;
      const y = center + snake.headPos.z * scale;
      ctx.beginPath();
      ctx.arc(x, y, snake.isPlayer ? 6 : 4.2, 0, Math.PI * 2);
      ctx.fillStyle = snake.isPlayer ? "#fff7e6" : `#${snake.color.getHexString()}`;
      ctx.fill();
      if (snake.isPlayer) {
        const dir = snake.direction;
        ctx.beginPath();
        ctx.moveTo(x + dir.x * 10, y + dir.z * 10);
        ctx.lineTo(x - dir.z * 5, y + dir.x * 5);
        ctx.lineTo(x + dir.z * 5, y - dir.x * 5);
        ctx.closePath();
        ctx.fillStyle = "#fff7e6";
        ctx.fill();
      }
    }

    if (mode.id === "arena") {
      ctx.beginPath();
      ctx.arc(center, center, arenaRadius * scale, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 59, 48, 0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(center, center, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(98, 214, 195, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  tick(dt, data) {
    const { player, snakes, ghosts, food, mode, challenge, battleAlive, matchTime, rank, totalPlayers, arenaRadius } = data;
    this.weight.textContent = String(Math.floor(player.mass));
    this.length.textContent = String(player.segmentCount);
    this.hudCoins.textContent = this.profile.data.coins.toLocaleString();
    this.hudGems.textContent = this.profile.data.gems.toLocaleString();
    const boost = player.boostFraction;
    this.boost.style.width = `${Math.round(boost * 100)}%`;
    this.boost.classList.toggle("low", boost < 0.22);
    this.edge.style.opacity = String(data.edgeIntensity || 0);
    this.updateChallenge(challenge);
    this.updateModeStats(mode, { battleAlive, matchTime, rank, totalPlayers });

    this.leaderboardTimer -= dt;
    this.minimapTimer -= dt;
    if (this.leaderboardTimer <= 0) {
      this.leaderboardTimer = 0.35;
      this.updateLeaderboard(player, snakes, ghosts, mode);
    }
    if (this.minimapTimer <= 0) {
      this.minimapTimer = 0.12;
      this.drawMinimap(player, snakes, food, mode, arenaRadius);
    }
  }

  toast(message, duration = 1.3) {
    this.toastEl.textContent = message;
    this.toastEl.classList.add("show");
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove("show"), duration * 1000);
  }

  openModal(title, html) {
    document.getElementById("modal-title").textContent = title;
    document.getElementById("modal-body").innerHTML = html;
    this.modal.classList.remove("hidden");
    this.menu.classList.add("hidden");
    this.refreshProfile();
  }

  closeModal() {
    this.modal.classList.add("hidden");
    this.menu.classList.remove("hidden");
    this.refreshProfile();
  }

  openGift() {
    const remaining = this.profile.giftRemaining();
    const claimable = remaining <= 0;
    this.openModal("每日礼物", `
      <div class="reward-panel">
        <div class="reward-big">+300 <span>金币</span></div>
        <div class="reward-sub">${claimable ? "今天的礼物已经准备好了。" : `明天再来，剩余 ${remainingText(remaining)}`}</div>
        <button class="claim-btn" id="claim-gift" ${claimable ? "" : "disabled"}>${claimable ? "领取" : "已领取"}</button>
      </div>
      <p class="modal-note">每天可领取一次。金币可以用来复活，也可以去商店和实验室消费。</p>
    `);
    const button = document.getElementById("claim-gift");
    if (button && claimable) {
      button.addEventListener("click", () => {
        const result = this.profile.claimGift();
        if (result.ok) {
          this.toast("+300 金币", 1.4);
          this.refreshProfile();
          this.callbacks.onProfileChanged();
          this.openGift();
        }
      });
    }
  }

  openFreeCoins() {
    const remaining = this.profile.freeCoinsRemaining();
    const claimable = remaining <= 0;
    this.openModal("免费金币", `
      <div class="reward-panel">
        <div class="reward-big">+400 <span>金币</span></div>
        <div class="reward-sub">${claimable ? "冷却好了，直接领取。" : `下次可领取：${remainingText(remaining)}`}</div>
        <button class="claim-btn" id="claim-free" ${claimable ? "" : "disabled"}>${claimable ? "领取" : "冷却中"}</button>
      </div>
      <p class="modal-note">每 5 分钟可以领取一次，不需要看广告。</p>
    `);
    const button = document.getElementById("claim-free");
    if (button && claimable) {
      button.addEventListener("click", () => {
        const result = this.profile.claimFreeCoins();
        if (result.ok) {
          this.toast("+400 金币", 1.4);
          this.refreshProfile();
          this.callbacks.onProfileChanged();
          this.openFreeCoins();
        }
      });
    }
  }

  openWheel() {
    const remaining = this.profile.wheelRemaining();
    const canSpin = remaining <= 0;
    const labels = REWARDS.map((reward, index) => {
      const angle = index * 45 + 22.5;
      return `<span class="wheel-label" style="transform: translate(-50%, -50%) rotate(${angle}deg) translateY(-104px) rotate(-${angle}deg)">${reward}</span>`;
    }).join("");
    this.openModal("幸运轮盘", `
      <div class="wheel-layout">
        <div class="wheel-wrap">
          <div class="wheel-pointer"></div>
          <div class="wheel" id="wheel"><div class="wheel-labels">${labels}</div><div class="wheel-center">转盘</div></div>
        </div>
        <div class="wheel-side">
          <div class="reward-big">金币奖励</div>
          <p>每 5 分钟可以免费转一次。最高 5000 金币。</p>
          <div class="reward-sub">${canSpin ? "现在可以转动" : `下次可转：${remainingText(remaining)}`}</div>
          <button class="claim-btn" id="spin-wheel" ${canSpin ? "" : "disabled"}>${canSpin ? "转动" : "冷却中"}</button>
          <div id="wheel-result" class="reward-sub"></div>
        </div>
      </div>
    `);
    const button = document.getElementById("spin-wheel");
    if (!button) return;
    button.addEventListener("click", () => {
      if (this.wheelSpinning) return;
      const result = this.profile.spinWheel();
      if (!result.ok) {
        this.toast(`还要等 ${remainingText(result.remaining)}`, 1.6);
        return;
      }
      this.wheelSpinning = true;
      button.disabled = true;
      const index = REWARDS.indexOf(result.amount);
      const wheel = document.getElementById("wheel");
      this.wheelRotation += 360 * 5 + (360 - index * 45 - 22.5) - (this.wheelRotation % 360);
      if (wheel) wheel.style.transform = `rotate(${this.wheelRotation}deg)`;
      setTimeout(() => {
        this.wheelSpinning = false;
        const resultEl = document.getElementById("wheel-result");
        if (resultEl) resultEl.textContent = `抽中 +${result.amount} 金币！`;
        this.toast(`轮盘：+${result.amount} 金币`, 1.8);
        this.refreshProfile();
        this.callbacks.onProfileChanged();
      }, 2300);
    });
  }

  openLab(filter = this.labFilter) {
    this.labFilter = filter;
    const unlocked = SKINS.filter((skin) => this.profile.isUnlocked(skin.id)).length;
    const tabs = ["all", "common", "rare", "epic", "legendary"]
      .map((key) => {
        const label = key === "all" ? "全部" : RARITIES[key].name;
        return `<button class="rarity-tab ${filter === key ? "active" : ""}" data-rarity="${key}">${label}</button>`;
      })
      .join("");
    const cards = SKINS.filter((skin) => filter === "all" || skin.rarity === filter)
      .map((skin) => {
        const selected = this.profile.data.skin === skin.id;
        const owned = this.profile.isUnlocked(skin.id);
        const price = this.profile.skinPrice(skin.id);
        return `
          <button class="skin-card ${selected ? "selected" : ""} ${owned ? "" : "locked"}" data-skin="${skin.id}">
            <span class="skin-dot" style="background:${skin.color}"></span>
            <b>${skin.name}</b>
            <span class="skin-rarity" style="color:${RARITIES[skin.rarity].color}">${RARITIES[skin.rarity].name}</span>
            ${owned ? `<span class="skin-owned">${selected ? "使用中" : "已拥有"}</span>` : `<span class="skin-price"><span class="gem-icon"></span>${price}</span>`}
          </button>
        `;
      })
      .join("");
    const custom = `
      <button class="skin-card ${this.profile.data.skin === "custom" ? "selected" : ""}" data-skin="custom">
        <span class="skin-dot" style="background:${this.profile.customColor}"></span>
        <b>自定义</b>
        <span class="skin-rarity">自定</span>
        <span class="skin-owned">${this.profile.data.skin === "custom" ? "使用中" : "免费"}</span>
      </button>
    `;
    this.openModal("皮肤实验室", `
      <div class="lab-top">
        <div class="rarity-tabs">${tabs}</div>
        <div class="reward-sub">已解锁 ${unlocked} / ${SKINS.length}</div>
      </div>
      <div class="skin-grid">${cards}${custom}</div>
      <div class="lab-custom">
        <span>自定义颜色：</span>
        <input type="color" id="custom-color" value="${this.profile.customColor}">
        <button class="claim-btn" id="apply-custom" style="padding:7px 14px;font-size:10px">使用自定义</button>
      </div>
      <p class="modal-note">普通 20 宝石 · 稀有 50 · 史诗 100 · 传说 200。挑战、升级和胜利会获得宝石。</p>
    `);
    document.querySelectorAll("[data-rarity]").forEach((tab) => {
      tab.addEventListener("click", () => this.openLab(tab.dataset.rarity));
    });
    document.querySelectorAll("[data-skin]").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.skin;
        if (id === "custom") {
          this.profile.data.skin = "custom";
          this.profile.save();
          this.refreshProfile();
          this.callbacks.onProfileChanged();
          this.openLab(this.labFilter);
          return;
        }
        const result = this.profile.buyOrEquipSkin(id);
        if (!result.ok) {
          this.toast(`还需要 ${result.price - this.profile.data.gems} 宝石`, 1.5);
          return;
        }
        if (result.bought) this.toast(`解锁 ${getSkin(id).name}`, 1.4);
        else this.toast(`已装备 ${getSkin(id).name}`, 1.2);
        this.refreshProfile();
        this.callbacks.onProfileChanged();
        this.openLab(this.labFilter);
      });
    });
    const apply = document.getElementById("apply-custom");
    const color = document.getElementById("custom-color");
    if (apply && color) {
      apply.addEventListener("click", () => {
        this.profile.setCustomColor(color.value);
        this.refreshProfile();
        this.callbacks.onProfileChanged();
        this.openLab(this.labFilter);
      });
    }
  }

  openShop() {
    const featured = SKINS.filter((skin) => !this.profile.isUnlocked(skin.id)).slice(0, 3);
    const cards = featured.map((skin) => `
      <button class="skin-card" data-shop-skin="${skin.id}">
        <span class="skin-dot" style="background:${skin.color}"></span>
        <b>${skin.name}</b>
        <span class="skin-rarity" style="color:${RARITIES[skin.rarity].color}">${RARITIES[skin.rarity].name}</span>
        <span class="skin-price"><span class="gem-icon"></span>${this.profile.skinPrice(skin.id)}</span>
      </button>
    `).join("") || `<p class="modal-note">皮肤已经全部解锁了，去实验室换一款吧。</p>`;
    this.openModal("商店", `
      <div class="modal-section-title">今日推荐</div>
      <div class="skin-grid">${cards}</div>
      <div class="lab-custom">
        <button class="claim-btn" id="shop-lab" style="padding:8px 16px;font-size:11px">打开皮肤实验室</button>
        <button class="claim-btn" id="shop-bg" style="padding:8px 16px;font-size:11px">选择背景</button>
        <button class="claim-btn" id="shop-free" style="padding:8px 16px;font-size:11px">免费金币</button>
      </div>
      <p class="modal-note">商店使用宝石解锁皮肤；金币用于复活。没有真实支付。</p>
    `);
    document.querySelectorAll("[data-shop-skin]").forEach((card) => {
      card.addEventListener("click", () => {
        const id = card.dataset.shopSkin;
        const result = this.profile.buyOrEquipSkin(id);
        if (!result.ok) {
          this.toast(`还需要 ${result.price - this.profile.data.gems} 宝石`, 1.5);
          return;
        }
        this.toast(`解锁 ${getSkin(id).name}`, 1.4);
        this.refreshProfile();
        this.callbacks.onProfileChanged();
        this.openShop();
      });
    });
    document.getElementById("shop-lab").addEventListener("click", () => this.openLab("all"));
    document.getElementById("shop-bg").addEventListener("click", () => this.openBackgrounds());
    document.getElementById("shop-free").addEventListener("click", () => this.openFreeCoins());
  }

  openBackgrounds() {
    const cards = BACKGROUNDS.map((background) => `
      <button class="bg-card ${this.profile.data.background === background.id ? "selected" : ""}" data-bg="${background.id}">
        <span class="bg-swatch" style="background:linear-gradient(160deg, ${background.sky}, ${background.ground} 55%, ${background.arena})"></span>
        <b>${background.name}</b>
      </button>
    `).join("");
    this.openModal("背景", `
      <div class="background-grid">${cards}</div>
      <p class="modal-note">背景会改变天空、地面和整体色调；选择后会立刻应用。</p>
    `);
    document.querySelectorAll("[data-bg]").forEach((card) => {
      card.addEventListener("click", () => {
        this.profile.setBackground(card.dataset.bg);
        this.refreshProfile();
        this.callbacks.onProfileChanged();
        this.openBackgrounds();
      });
    });
  }

  openSettings() {
    const data = this.profile.data;
    this.openModal("设置", `
      <div class="reward-panel" style="align-items:flex-start;text-align:left">
        <div class="reward-sub">最高重量：${data.best.toLocaleString()}</div>
        <div class="reward-sub">总场次：${data.runs} · 总击倒：${data.totalKills}</div>
        <div class="reward-sub">等级：${data.level} · 金币：${data.coins} · 宝石：${data.gems}</div>
        <button class="claim-btn" id="settings-sound" style="margin-top:8px">音效：${this.callbacks.isMuted() ? "关" : "开"}</button>
      </div>
      <p class="modal-note">音效会保存在本地浏览器。游戏进度、金币、皮肤和最高分也保存在 localStorage。</p>
    `);
    document.getElementById("settings-sound").addEventListener("click", () => {
      this.callbacks.onSound();
      this.openSettings();
    });
  }
}
