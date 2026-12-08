import * as THREE from "three";
import { ARENA_RADIUS, MIN_MASS, START_MASS } from "./config.js";
import { Snake } from "./snake.js";
import { FoodManager } from "./food.js";
import { buildWorld } from "./world.js";
import { ParticleField } from "./effects.js";
import { AudioEngine } from "./audio.js";
import { UI } from "./ui.js";
import { Profile } from "./profile.js";
import { AI_DEFS, MODES, activeAICount, getMode } from "./modes.js";
import { ChallengeManager } from "./challenges.js";
import { clamp, rand } from "./utils.js";

const REVIVE_COST = 50;
const BATTLE_TOTAL = 100;
const ARENA_LIMIT = 90;
const ARENA_RADIUS_MODE = 50;

const GAME_OVER_LINES = [
  "一条非常自信的蛇把你缠住了。",
  "该转弯的时候你直走了。",
  "花园赢了这一局。",
  "那条蛇拐得也太急了。",
  "离传奇午餐只差一点点。"
];

const GHOST_NAMES = [
  "蛇王", "老六", "面条", "大聪明", "夜行者", "小滑头", "果冻", "闪电",
  "贪吃鬼", "长虫", "绿皮", "小霸王", "扭扭", "阿飞", "团子", "毛毛",
  "火箭", "豆豆", "弯弯", "小蓝", "阿黄", "甜甜", "冰棍", "咕噜",
  "小紫", "弹弹", "老K", "波波", "小星星", "阿呆", "旋风", "棉花糖"
];

const GHOST_COLORS = ["#98a6bb", "#5bc98d", "#f0b23c", "#8f76d6", "#5cb8d8", "#df7b9f", "#a7d94f", "#c98a4b"];

function createGhosts() {
  const ghosts = [];
  for (let i = 0; i < 110; i += 1) {
    const base = GHOST_NAMES[i % GHOST_NAMES.length];
    ghosts.push({
      name: `${base}${i > GHOST_NAMES.length - 1 ? i + 1 : ""}`,
      weight: Math.floor(rand(180, 22000)),
      color: GHOST_COLORS[i % GHOST_COLORS.length]
    });
  }
  return ghosts;
}

function shuffled(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class Game {
  constructor({ assets, quality = "high" }) {
    this.assets = assets;
    this.quality = quality;
    this.low = quality === "low";
    this.profile = new Profile();
    this.container = document.getElementById("game");
    this.state = "menu";
    this.mode = getMode("infinity");
    this.playRadius = ARENA_RADIUS;
    this.lethalBoundary = false;
    this.time = 0;
    this.roundTime = 0;
    this.spawnGrace = 0;
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerActive = false;
    this.keys = new Set();
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.groundPoint = new THREE.Vector3();
    this.cameraLook = new THREE.Vector3(0, 2, 0);
    this.shake = 0;
    this.gameoverPending = false;
    this.gameoverDelay = 0;
    this.deathPos = new THREE.Vector3();
    this.result = null;
    this.revivedThisRun = false;
    this.battle = null;
    this.arena = null;
    this.ghosts = [];
    this.combo = 0;
    this.comboTimer = 0;
    this.aiCollisionTimer = 0;
    this._desired = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._shakeOffset = new THREE.Vector3();

    this.audio = new AudioEngine();
    this.ui = new UI({
      profile: this.profile,
      callbacks: {
        onOpenModes: () => this.openModes(),
        onCloseModes: () => this.toMenu(),
        onStartMode: (mode) => this.startGame(mode),
        onRestart: () => this.restart(),
        onChangeMode: () => this.changeMode(),
        onResume: () => this.resumeGame(),
        onPause: () => this.pauseGame(),
        onMenu: () => this.toMenu(),
        onSound: () => this.toggleSound(),
        onBoost: (value) => this.setBoost(value),
        onProfileChanged: () => this.applyProfile(),
        onRevive: () => this.revive(),
        isMuted: () => this.audio.muted
      }
    });

    this.challenges = new ChallengeManager(this.profile);
    this.setupRenderer();
    this.setupScene();
    this.setupLights();
    this.world = buildWorld(this.scene, this.assets, { quality });
    this.effects = new ParticleField(this.scene, this.low ? 160 : 280);
    this.food = new FoodManager(this.scene, this.assets, {
      count: this.low ? 86 : 150,
      coinCount: this.low ? 16 : 26,
      bonusCount: this.low ? 7 : 10,
      gemCount: this.low ? 2 : 3,
      onCollect: (item, snake) => this.onCollect(item, snake)
    });

    this.player = new Snake({
      scene: this.scene,
      assets: this.assets,
      name: "你",
      color: this.profile.skin.id === "custom" ? this.profile.customColor : this.profile.skin.color,
      isPlayer: true,
      mass: START_MASS,
      x: 0,
      z: 0,
      angle: Math.PI
    });
    this.player.alive = false;
    this.player.headPivot.visible = false;
    this.player.body.visible = false;

    this.ai = AI_DEFS.map((definition) =>
      new Snake({
        scene: this.scene,
        assets: this.assets,
        name: definition.name,
        color: definition.color,
        mass: rand(14, 24),
        x: 0,
        z: 0,
        angle: rand(-Math.PI, Math.PI)
      })
    );
    this.snakes = [this.player, ...this.ai];

    this.bindInput();
    this.applyTheme(this.profile.background);
    this.applyPlayerSkin();
    this.onResize();
    this.resetAISpawns("infinity");
    this.food.reset(ARENA_RADIUS - 8);
    this.ui.showMenu();
    this.snapMenuCamera();
    this.update(0.016);

    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.animate = this.animate.bind(this);
    this.animate();
  }

  setupRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 1.25 : 1.8));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.container.appendChild(this.renderer.domElement);
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xa9d7dd);
    this.scene.fog = new THREE.Fog(0xa9d7dd, 88, 215);
    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(0, 23, 12);
    this.camera.lookAt(0, 0, 0);
  }

  setupLights() {
    this.hemi = new THREE.HemisphereLight(0xe4f8ff, 0x6c8b5c, 0.95);
    this.scene.add(this.hemi);

    this.ambient = new THREE.AmbientLight(0xffffff, 0.22);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xfff1cf, 2.45);
    this.sun.position.set(58, 92, 36);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(this.low ? 1024 : 2048, this.low ? 1024 : 2048);
    this.sun.shadow.camera.left = -120;
    this.sun.shadow.camera.right = 120;
    this.sun.shadow.camera.top = 120;
    this.sun.shadow.camera.bottom = -120;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 240;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.scene.add(this.sun);

    this.fill = new THREE.DirectionalLight(0xa6dcff, 0.55);
    this.fill.position.set(-50, 35, -60);
    this.scene.add(this.fill);
  }

  applyTheme(background) {
    this.scene.background.set(background.sky);
    this.scene.fog.color.set(background.fog);
    this.hemi.color.set(background.hemiSky);
    this.hemi.groundColor.set(background.hemiGround);
    this.sun.color.set(background.sun);
    this.fill.color.set(background.fill);
    this.world.setTheme(background);
  }

  applyPlayerSkin() {
    const skin = this.profile.skin;
    const color = skin.id === "custom" ? this.profile.customColor : skin.color;
    this.player.setColor(color);
  }

  applyProfile() {
    this.applyTheme(this.profile.background);
    this.applyPlayerSkin();
    this.ui.refreshProfile();
  }

  openModes() {
    this.state = "menu";
    this.player.alive = false;
    this.player.headPivot.visible = false;
    this.player.body.visible = false;
    this.player.wantBoost = false;
    this.challenges.stop();
    this.battle = null;
    this.arena = null;
    this.lethalBoundary = false;
    this.playRadius = ARENA_RADIUS;
    this.world.setDanger(this.playRadius, false);
    this.applyTheme(this.profile.background);
    this.resetAISpawns("infinity");
    this.food.reset(ARENA_RADIUS - 8);
    this.effects.clear();
    this.snapMenuCamera();
  }

  startGame(modeId) {
    const mode = getMode(modeId);
    this.mode = mode;
    this.state = "playing";
    this.playRadius = mode.id === "arena" ? ARENA_RADIUS_MODE : ARENA_RADIUS;
    this.lethalBoundary = mode.id === "arena";
    this.world.setDanger(this.playRadius, mode.id === "arena");
    this.applyTheme(this.profile.background);
    this.audio.unlock();
    this.audio.click();
    this.roundTime = 0;
    this.spawnGrace = 2.4;
    this.revivedThisRun = false;
    this.gameoverPending = false;
    this.result = null;
    this.shake = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.effects.clear();
    this.player.reset(0, 0, Math.PI, START_MASS);
    this.applyPlayerSkin();
    this.resetAISpawns(mode.id);
    this.food.reset(this.playRadius - (mode.id === "arena" ? 7 : 8));
    this.challenges.start(mode.id);
    this.setupBattle(mode);
    this.arena = mode.id === "arena" ? { time: 0, limit: ARENA_LIMIT } : null;
    this.ghosts = mode.id === "infinity" ? createGhosts() : [];
    this.ui.showPlaying(mode);
    this.ui.updateChallenge(this.challenges.banner);
    this.ui.refreshProfile();
    this.snapCamera();
    this.ui.toast(mode.desc, 2);
  }

  restart() {
    this.finalizeResult();
    this.startGame(this.mode.id);
  }

  changeMode() {
    this.finalizeResult();
    this.toMenu();
    this.ui.openModes();
  }

  toMenu() {
    this.finalizeResult();
    this.state = "menu";
    this.player.alive = false;
    this.player.headPivot.visible = false;
    this.player.body.visible = false;
    this.player.wantBoost = false;
    this.challenges.stop();
    this.battle = null;
    this.arena = null;
    this.lethalBoundary = false;
    this.playRadius = ARENA_RADIUS;
    this.world.setDanger(this.playRadius, false);
    this.applyTheme(this.profile.background);
    this.resetAISpawns("infinity");
    this.food.reset(ARENA_RADIUS - 8);
    this.effects.clear();
    this.ui.showMenu();
    this.snapMenuCamera();
    this.audio.click();
  }

  pauseGame() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.player.wantBoost = false;
    this.ui.showPause();
  }

  resumeGame() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.ui.showPlaying(this.mode);
    this.timer.update();
  }

  togglePause() {
    if (this.state === "playing") this.pauseGame();
    else if (this.state === "paused") this.resumeGame();
  }

  toggleSound() {
    const muted = this.audio.toggleMute();
    this.ui.setSoundLabel(muted);
  }

  setBoost(value) {
    if (this.state !== "playing") {
      this.player.wantBoost = false;
      return;
    }
    this.player.wantBoost = value;
    if (value) {
      this.audio.unlock();
      this.audio.boost();
    }
  }

  randomAISpawn(minRadius = 26, maxRadius = 80, minPlayerDistance = 22) {
    let x = 0;
    let z = 0;
    for (let attempt = 0; attempt < 18; attempt += 1) {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(minRadius, maxRadius);
      x = Math.cos(angle) * radius;
      z = Math.sin(angle) * radius;
      if (Math.hypot(x - this.player.headPos.x, z - this.player.headPos.z) > minPlayerDistance) break;
    }
    return { x, z };
  }

  resetAISpawns(modeId) {
    const mode = getMode(modeId);
    const count = activeAICount(mode.id, this.quality);
    for (let i = 0; i < this.ai.length; i += 1) {
      const ai = this.ai[i];
      if (i >= count) {
        ai.alive = false;
        ai.headPivot.visible = false;
        ai.body.visible = false;
        ai.respawnAt = Infinity;
        continue;
      }
      const near = i < 2 && mode.id !== "arena";
      let spawn;
      if (mode.id === "arena") {
        spawn = this.randomAISpawn(16, 42, 13);
      } else {
        spawn = this.randomAISpawn(near ? 17 : 26, near ? 30 : 80, near ? 14 : 22);
      }
      const mass = mode.id === "arena" ? rand(14, 22) : mode.id === "battle" ? rand(12, 26) : rand(13, 24);
      ai.reset(spawn.x, spawn.z, rand(-Math.PI, Math.PI), mass);
      ai.targetAngle = rand(-Math.PI, Math.PI);
      ai.wanderAngle = ai.targetAngle;
      ai.thinkTimer = rand(0.1, 0.8);
      ai.respawnAt = mode.id === "infinity" ? 0 : Infinity;
    }
  }

  setupBattle(mode) {
    if (mode.id !== "battle") {
      this.battle = null;
      return;
    }
    const visible = this.ai.filter((ai) => ai.alive);
    const entries = visible.map((ai) => ({ ai, deathAt: 0, dead: false }));
    const abstractCount = BATTLE_TOTAL - 1 - entries.length;
    for (let i = 0; i < abstractCount; i += 1) entries.push({ ai: null, deathAt: 0, dead: false });
    const times = [];
    for (let i = 0; i < 6; i += 1) times.push(3 + i * 0.9 + rand(-0.2, 0.2));
    for (let i = 0; i < entries.length - 6; i += 1) times.push(rand(10, 175));
    times.sort((a, b) => a - b);
    const shuffledEntries = shuffled(entries);
    for (let i = 0; i < shuffledEntries.length; i += 1) shuffledEntries[i].deathAt = times[i];
    this.battle = { entries: shuffledEntries, time: 0 };
  }

  getBattleAlive() {
    if (!this.battle) return 1;
    return 1 + this.battle.entries.filter((entry) => !entry.dead).length;
  }

  getPlayerRank() {
    if (this.mode.id === "battle") return this.player.alive ? this.getBattleAlive() : Math.max(1, this.lastBattleAlive || 1);
    if (this.mode.id === "arena") return 1 + this.ai.filter((ai) => ai.alive).length;
    return 1 +
      this.ghosts.filter((ghost) => ghost.weight > this.player.mass).length +
      this.ai.filter((ai) => ai.alive && ai.mass > this.player.mass).length;
  }

  getTotalPlayers() {
    if (this.mode.id === "battle") return BATTLE_TOTAL;
    if (this.mode.id === "arena") return 6;
    return 1 + this.ghosts.length + activeAICount("infinity", this.quality);
  }

  updateBattle(dt) {
    if (!this.battle || this.state !== "playing") return;
    this.battle.time += dt;
    for (const entry of this.battle.entries) {
      if (entry.dead) continue;
      if (this.battle.time < entry.deathAt) continue;
      if (entry.ai && entry.ai.alive) this.killAI(entry.ai, null);
      entry.dead = true;
    }
    if (this.player.alive && this.getBattleAlive() <= 1) this.winGame();
  }

  updateArena(dt) {
    if (!this.arena || this.state !== "playing") return;
    this.arena.time += dt;
    if (this.arena.time >= this.arena.limit && this.player.alive) {
      const rank = 1 + this.ai.filter((ai) => ai.alive && ai.mass > this.player.mass).length;
      if (rank === 1) this.winGame();
      else this.finishRun({ rank, victory: false, reason: "时间到" });
    }
  }

  checkBoundary() {
    if (!this.lethalBoundary || this.state !== "playing") return;
    const limit = this.playRadius - 0.8;
    if (Math.hypot(this.player.headPos.x, this.player.headPos.z) > limit) {
      this.playerDie("红色边界");
      return;
    }
    for (const ai of this.ai) {
      if (!ai.alive) continue;
      if (Math.hypot(ai.headPos.x, ai.headPos.z) > limit) this.killAI(ai, null);
    }
  }

  onCollect(item, snake) {
    if (snake.isPlayer) {
      if (item.kind === "food") {
        this.audio.eat(item.value);
        this.effects.burst(
          { x: item.x, y: 0.45, z: item.z },
          item.color,
          item.value >= 5 ? 18 : 10,
          { size: item.value >= 5 ? 0.2 : 0.15 }
        );
        if (this.comboTimer > 0) this.combo += 1;
        else this.combo = 1;
        this.comboTimer = 2.5;
        if (this.combo >= 3 && this.combo % 3 === 0) {
          this.player.runCoins += 1;
          this.ui.toast(`连吃 x${this.combo}`, 0.8);
        }
        if (item.value >= 5) {
          const label = item.type.label || "食物";
          this.ui.toast(`${label} +${item.value}`, 0.8);
        }
        if (item.typeKey === "crystal") this.shake = Math.max(this.shake, 0.18);
      } else if (item.kind === "coin") {
        this.audio.coin();
        this.effects.burst({ x: item.x, y: 0.4, z: item.z }, "#ffcf4a", 6, { size: 0.12, speed: 4 });
      } else if (item.kind === "bonus") {
        this.audio.bonus();
        this.effects.burst({ x: item.x, y: 0.5, z: item.z }, "#ffd34d", 10, { size: 0.16, speed: 5 });
        this.ui.toast("加成 +1", 0.7);
      } else if (item.kind === "gem") {
        this.audio.gem();
        this.effects.burst({ x: item.x, y: 0.4, z: item.z }, "#8dffd0", 10, { size: 0.16, speed: 5 });
        this.ui.toast("宝石 +1", 0.9);
      }
    } else {
      this.effects.burst(
        { x: item.x, y: 0.45, z: item.z },
        item.color,
        4,
        { size: 0.1, speed: 3.5 }
      );
    }
  }

  dropSnakeMass(snake, count = 8) {
    const color = `#${snake.color.getHexString()}`;
    for (let i = 0; i < count; i += 1) {
      const index = Math.min(snake.bodyPointCount - 1, Math.max(0, Math.floor((i / count) * snake.bodyPointCount)));
      const point = snake.bodyPoints[index] || { x: snake.headPos.x, z: snake.headPos.z };
      const angle = rand(0, Math.PI * 2);
      const radius = rand(0.4, 2.6);
      this.food.addOrb(point.x + Math.cos(angle) * radius, point.z + Math.sin(angle) * radius, color, 1, rand(0.9, 1.35));
    }
  }

  dropCoins(snake, count = 5) {
    for (let i = 0; i < count; i += 1) {
      const index = Math.min(snake.bodyPointCount - 1, Math.max(0, Math.floor((i / count) * snake.bodyPointCount)));
      const point = snake.bodyPoints[index] || { x: snake.headPos.x, z: snake.headPos.z };
      const angle = rand(0, Math.PI * 2);
      const radius = rand(0.3, 2.2);
      this.food.addCoin(
        point.x + Math.cos(angle) * radius,
        point.z + Math.sin(angle) * radius,
        [1, 2, 3, 5][Math.floor(Math.random() * 4)]
      );
    }
  }

  killAI(ai, killer = null) {
    if (!ai.alive) return;
    this.effects.burst(
      { x: ai.headPos.x, y: 0.55, z: ai.headPos.z },
      `#${ai.color.getHexString()}`,
      16,
      { size: 0.16, speed: 5 }
    );
    this.dropSnakeMass(ai, clamp(Math.floor(ai.mass / 14), 3, 9));
    this.dropCoins(ai, clamp(Math.floor(ai.mass / 25), 2, 6));
    ai.die();
    if (this.battle) {
      const entry = this.battle.entries.find((item) => item.ai === ai);
      if (entry) entry.dead = true;
    }
    if (killer && killer.isPlayer) this.player.knockouts += 1;
    if (this.mode.id === "infinity") ai.respawnAt = this.time + rand(4, 7);
    else ai.respawnAt = Infinity;

    if (this.state === "playing" && this.player.alive) {
      if (this.mode.id === "battle" && this.getBattleAlive() <= 1) this.winGame();
      if (this.mode.id === "arena" && this.ai.every((other) => !other.alive)) this.winGame();
    }
  }

  playerDie(reason = "") {
    if (this.state !== "playing") return;
    this.lastBattleAlive = this.getBattleAlive();
    const rank = this.mode.id === "battle"
      ? this.lastBattleAlive
      : this.mode.id === "arena"
        ? 1 + this.ai.filter((ai) => ai.alive).length
        : this.getPlayerRank();
    this.finishRun({ rank, victory: false, reason });
  }

  winGame() {
    if (this.state !== "playing") return;
    this.finishRun({ rank: 1, victory: true, reason: "最后一条蛇" });
  }

  finishRun({ rank, victory, reason }) {
    this.state = "gameover";
    this.challenges.stop();
    const maxWeight = Math.floor(this.player.maxWeight);
    const knockouts = this.player.knockouts;
    const duration = this.roundTime;
    const prevBest = this.profile.data.best;
    const xp = Math.floor(maxWeight * 0.7) + knockouts * 15 + Math.floor(duration * 0.3) +
      (victory ? 100 : 0) + this.challenges.completed * 15;
    const coins = this.player.runCoins + Math.floor(maxWeight * 0.5) +
      (victory ? 100 : 0) +
      (this.mode.id === "battle" && rank <= 10 ? 50 : 0) +
      (this.mode.id === "arena" && rank <= 3 ? 50 : 0);
    const gems = this.player.runGems + (victory ? 2 : 0) + (maxWeight >= 200 ? 1 : 0);
    this.result = {
      rank,
      victory,
      maxWeight,
      knockouts,
      duration,
      xp,
      coins,
      gems,
      isBest: maxWeight > prevBest,
      canRevive: !this.revivedThisRun && this.profile.data.coins >= REVIVE_COST,
      reviveCost: REVIVE_COST,
      finalized: false,
      subtitle: victory
        ? "你活到了最后！"
        : this.mode.id === "arena"
          ? "竞技场里没有慢动作。"
          : GAME_OVER_LINES[Math.floor(Math.random() * GAME_OVER_LINES.length)]
    };
    this.deathPos.copy(this.player.headPos);
    this.player.wantBoost = false;
    this.audio[victory ? "win" : "death"]();
    if (!victory) {
      this.effects.burst(
        { x: this.player.headPos.x, y: 0.6, z: this.player.headPos.z },
        `#${this.player.color.getHexString()}`,
        30,
        { size: 0.2, speed: 7 }
      );
      this.dropSnakeMass(this.player, 10);
      this.dropCoins(this.player, 6);
    }
    this.player.die();
    this.shake = 1.4;
    this.gameoverPending = true;
    this.gameoverDelay = 0.9;
    this.ui.toast(victory ? "胜利！" : "缠住了！", 1.2);
  }

  finalizeResult() {
    if (!this.result || this.result.finalized) return;
    this.result.finalized = true;
    const levels = this.profile.recordRun({
      coins: this.result.coins,
      gems: this.result.gems,
      xp: this.result.xp,
      weight: this.result.maxWeight,
      knockouts: this.result.knockouts
    });
    this.ui.refreshProfile();
    if (levels.length) {
      this.audio.levelUp();
      this.ui.toast(`升级到 ${levels[levels.length - 1]} 级！`, 2);
    }
  }

  revive() {
    if (!this.result || this.result.finalized || !this.result.canRevive) return;
    if (!this.profile.spendCoins(REVIVE_COST)) {
      this.ui.toast("金币不够", 1.2);
      return;
    }
    const stats = {
      distance: this.player.distance,
      foodEaten: this.player.foodEaten,
      bonuses: this.player.bonuses,
      runCoins: this.player.runCoins,
      runGems: this.player.runGems,
      knockouts: this.player.knockouts,
      maxWeight: this.player.maxWeight
    };
    this.result = null;
    this.revivedThisRun = true;
    this.gameoverPending = false;
    this.state = "playing";
    this.player.reset(0, 0, Math.PI, Math.max(20, Math.floor(this.player.maxWeight * 0.6)));
    Object.assign(this.player, stats);
    this.player.maxWeight = Math.max(stats.maxWeight, this.player.mass);
    this.applyPlayerSkin();
    this.spawnGrace = 2.5;
    this.challenges.start(this.mode.id);
    this.ui.showPlaying(this.mode);
    this.ui.updateChallenge(this.challenges.banner);
    this.snapCamera();
    this.audio.click();
    this.ui.toast("复活成功，继续！", 1.4);
  }

  updatePlayer(dt) {
    let target = this.player.targetAngle;
    let keyboardX = 0;
    let keyboardZ = 0;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) keyboardZ -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) keyboardZ += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) keyboardX -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) keyboardX += 1;

    if (keyboardX !== 0 || keyboardZ !== 0) {
      target = Math.atan2(keyboardX, keyboardZ);
    } else if (this.pointerActive) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.groundPoint)) {
        const dx = this.groundPoint.x - this.player.headPos.x;
        const dz = this.groundPoint.z - this.player.headPos.z;
        if (dx * dx + dz * dz > 6.25) target = Math.atan2(dx, dz);
      }
    }

    this.player.targetAngle = target;
    this.player.update(dt, this.time, this);
    this.roundTime += dt;
    this.comboTimer = Math.max(0, this.comboTimer - dt);
  }

  updateAI(dt) {
    for (const ai of this.ai) {
      if (!ai.alive) {
        if (this.state === "playing" && this.mode.id === "infinity" && this.time >= ai.respawnAt) {
          const spawn = this.randomAISpawn(26, 80, 22);
          ai.reset(spawn.x, spawn.z, rand(-Math.PI, Math.PI), rand(12, 20));
          ai.thinkTimer = rand(0.1, 0.5);
          ai.targetAngle = rand(-Math.PI, Math.PI);
          ai.respawnAt = 0;
        }
        continue;
      }
      ai.updateAI(dt, this.time, this);
    }
  }

  checkCollisions() {
    if (this.state !== "playing" || !this.player.alive) return;
    if (this.roundTime < this.spawnGrace) return;
    const player = this.player;

    for (const ai of this.ai) {
      if (!ai.alive) continue;
      const headDx = ai.headPos.x - player.headPos.x;
      const headDz = ai.headPos.z - player.headPos.z;
      const headDistance = Math.hypot(headDx, headDz);

      if (headDistance < 1.45) {
        this.killAI(ai, player);
        this.playerDie("撞头");
        return;
      }

      for (let i = 1; i < ai.bodyPointCount; i += 2) {
        const point = ai.bodyPoints[i];
        const dx = point.x - player.headPos.x;
        const dz = point.z - player.headPos.z;
        const reach = player.headRadius * 0.68 + point.r * 0.82;
        if (dx * dx + dz * dz < reach * reach) {
          this.playerDie("撞到蛇身");
          return;
        }
      }

      for (let i = 1; i < player.bodyPointCount; i += 2) {
        const point = player.bodyPoints[i];
        const dx = point.x - ai.headPos.x;
        const dz = point.z - ai.headPos.z;
        const reach = ai.headRadius * 0.68 + point.r * 0.82;
        if (dx * dx + dz * dz < reach * reach) {
          this.killAI(ai, player);
          break;
        }
      }
    }

    if (this.mode.id === "arena" || this.mode.id === "battle") {
      this.aiCollisionTimer -= 1 / 60;
      if (this.aiCollisionTimer <= 0) {
        this.aiCollisionTimer = 0.12;
        for (let i = 0; i < this.ai.length; i += 1) {
          const a = this.ai[i];
          if (!a.alive) continue;
          for (let j = i + 1; j < this.ai.length; j += 1) {
            const b = this.ai[j];
            if (!b.alive) continue;
            const dx = a.headPos.x - b.headPos.x;
            const dz = a.headPos.z - b.headPos.z;
            if (dx * dx + dz * dz < 1.3 * 1.3) {
              this.killAI(a, null);
              this.killAI(b, null);
              continue;
            }
            for (let k = 1; k < b.bodyPointCount; k += 4) {
              const p = b.bodyPoints[k];
              const ddx = p.x - a.headPos.x;
              const ddz = p.z - a.headPos.z;
              const reach = a.headRadius * 0.6 + p.r * 0.7;
              if (ddx * ddx + ddz * ddz < reach * reach) {
                this.killAI(a, null);
                break;
              }
            }
          }
        }
      }
    }
  }

  updateCamera(dt) {
    if (this.state === "playing") {
      const portrait = this.camera.aspect < 0.85;
      const small = this.playRadius < 60;
      const distance = (portrait ? 10.5 : small ? 9 : 11) + Math.min(5, this.player.mass * 0.04);
      const height = (small ? 18 : 23) + Math.min(8, this.player.mass * 0.05);
      this._desired.set(
        this.player.headPos.x,
        height,
        this.player.headPos.z + distance
      );
      this._target.set(
        this.player.headPos.x,
        0.9,
        this.player.headPos.z - 2.5
      );
      this.camera.position.lerp(this._desired, 1 - Math.exp(-5.2 * dt));
      this.cameraLook.lerp(this._target, 1 - Math.exp(-6.2 * dt));
      this.camera.position.y = Math.max(2.2, this.camera.position.y);
    } else if (this.state === "menu") {
      const angle = this.time * 0.075;
      this._desired.set(Math.sin(angle) * 39, 20, Math.cos(angle) * 39);
      this._target.set(0, 2, 0);
      this.camera.position.lerp(this._desired, 1 - Math.exp(-2.4 * dt));
      this.cameraLook.lerp(this._target, 1 - Math.exp(-3.2 * dt));
    } else if (this.state === "gameover") {
      const angle = this.time * 0.22;
      this._desired.set(this.deathPos.x + Math.sin(angle) * 18, 10.5, this.deathPos.z + Math.cos(angle) * 18);
      this._target.set(this.deathPos.x, 0.6, this.deathPos.z);
      this.camera.position.lerp(this._desired, 1 - Math.exp(-2.2 * dt));
      this.cameraLook.lerp(this._target, 1 - Math.exp(-3.2 * dt));
    }

    if (this.shake > 0.001) {
      this._shakeOffset.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(this.shake * 0.5);
      this.camera.position.add(this._shakeOffset);
      this.shake *= Math.exp(-6 * dt);
    }
    this.camera.lookAt(this.cameraLook);
  }

  snapCamera() {
    const portrait = this.camera.aspect < 0.85;
    const small = this.playRadius < 60;
    const distance = (portrait ? 10.5 : small ? 9 : 11) + Math.min(5, this.player.mass * 0.04);
    const height = (small ? 18 : 23) + Math.min(8, this.player.mass * 0.05);
    this.camera.position.set(this.player.headPos.x, height, this.player.headPos.z + distance);
    this.cameraLook.set(this.player.headPos.x, 0.9, this.player.headPos.z - 2.5);
    this.camera.lookAt(this.cameraLook);
  }

  snapMenuCamera() {
    this.camera.position.set(0, 20, 39);
    this.cameraLook.set(0, 2, 0);
    this.camera.lookAt(this.cameraLook);
  }

  onResize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.fov = this.camera.aspect < 0.85 ? 60 : 55;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 1.25 : 1.8));
    this.renderer.setSize(width, height);
  }

  bindInput() {
    this.onPointerMove = (event) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerActive = true;
    };
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerdown", (event) => {
      this.audio.unlock();
      this.onPointerMove(event);
      if (this.state === "playing" && event.pointerType === "mouse" && event.button === 0) {
        this.setBoost(true);
      }
    });
    window.addEventListener("pointerup", () => this.setBoost(false));
    window.addEventListener("pointercancel", () => this.setBoost(false));
    this.renderer.domElement.addEventListener("pointerleave", () => this.setBoost(false));
    this.renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

    window.addEventListener("keydown", (event) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
        event.preventDefault();
      }
      this.keys.add(event.code);
      if (event.code === "Space" && this.state === "playing") this.setBoost(true);
      if ((event.code === "Escape" || event.code === "KeyP") && (this.state === "playing" || this.state === "paused")) {
        this.togglePause();
      }
      if (event.code === "KeyR" && this.state === "gameover") this.restart();
      if (event.code === "Enter" && this.state === "menu") this.ui.openModes();
    });
    window.addEventListener("keyup", (event) => {
      this.keys.delete(event.code);
      if (event.code === "Space") this.setBoost(false);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.setBoost(false);
      if (this.state === "playing") this.pauseGame();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pauseGame();
    });
    window.addEventListener("resize", () => this.onResize());
  }

  update(dt) {
    this.time += dt;
    if (this.state !== "paused") {
      this.world.update(dt, this.time);
      this.effects.update(dt);
    }

    if (this.state === "playing") {
      this.updatePlayer(dt);
      this.updateAI(dt);
      this.food.update(dt, this.time, this.snakes);
      this.challenges.update(dt, this);
      this.updateBattle(dt);
      this.updateArena(dt);
      this.checkCollisions();
      this.checkBoundary();
      if (this.state === "playing") {
        const distance = Math.hypot(this.player.headPos.x, this.player.headPos.z);
        const edgeIntensity = clamp((distance - (this.playRadius - 11)) / 9, 0, 1);
        this.ui.tick(dt, {
          player: this.player,
          snakes: this.snakes,
          ghosts: this.ghosts,
          food: this.food,
          mode: this.mode,
          challenge: this.challenges.banner,
          battleAlive: this.getBattleAlive(),
          matchTime: this.roundTime,
          rank: this.getPlayerRank(),
          totalPlayers: this.getTotalPlayers(),
          arenaRadius: this.playRadius,
          edgeIntensity
        });
      }
    } else if (this.state === "menu") {
      this.updateAI(dt);
      this.food.update(dt, this.time, this.ai);
    } else if (this.state === "gameover") {
      this.updateAI(dt);
      this.food.update(dt, this.time, this.ai);
      if (this.gameoverPending) {
        this.gameoverDelay -= dt;
        if (this.gameoverDelay <= 0) {
          this.gameoverPending = false;
          this.ui.showGameOver(this.result);
        }
      }
    }

    this.updateCamera(dt);
  }

  animate() {
    requestAnimationFrame(this.animate);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }
}
