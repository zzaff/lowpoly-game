export const RARITIES = {
  common: { name: "普通", color: "#8fd3c7" },
  rare: { name: "稀有", color: "#59c98d" },
  epic: { name: "史诗", color: "#b07cff" },
  legendary: { name: "传说", color: "#ffb23d" }
};

export const SKINS = [
  { id: "coral", name: "珊瑚", rarity: "common", color: "#ff7563" },
  { id: "mint", name: "薄荷", rarity: "common", color: "#59c98d" },
  { id: "lavender", name: "薰衣草", rarity: "common", color: "#9b8cff" },
  { id: "marigold", name: "金盏", rarity: "common", color: "#f2b33d" },
  { id: "sky", name: "天空", rarity: "common", color: "#5cb8d8" },
  { id: "rose", name: "玫瑰", rarity: "rare", color: "#df7b9f" },
  { id: "lime", name: "青柠", rarity: "rare", color: "#a7d94f" },
  { id: "sunset", name: "落日", rarity: "rare", color: "#ff9f5a" },
  { id: "snow", name: "雪白", rarity: "rare", color: "#e8f1f2" },
  { id: "caramel", name: "焦糖", rarity: "rare", color: "#c98a4b" },
  { id: "cherry", name: "樱桃", rarity: "epic", color: "#e63946" },
  { id: "sea", name: "海盐", rarity: "epic", color: "#4fb3bf" },
  { id: "grape", name: "葡萄", rarity: "epic", color: "#8e5bd9" },
  { id: "lemon", name: "柠檬", rarity: "epic", color: "#f6d743" },
  { id: "forest", name: "森林", rarity: "epic", color: "#3e7d4f" },
  { id: "peach", name: "蜜桃", rarity: "epic", color: "#ffb4a2" },
  { id: "blueberry", name: "蓝莓", rarity: "legendary", color: "#4b6cff" },
  { id: "ink", name: "墨黑", rarity: "legendary", color: "#2b2b35" },
  { id: "rainbow", name: "彩虹", rarity: "legendary", color: "#ff5fa2" },
  { id: "stardust", name: "星尘", rarity: "legendary", color: "#b8a1ff" },
  { id: "aurora", name: "极光", rarity: "legendary", color: "#4ff0c1" },
  { id: "magma", name: "岩浆", rarity: "legendary", color: "#ff4d2e" }
];

export const SKIN_PRICES = {
  common: 20,
  rare: 50,
  epic: 100,
  legendary: 200
};

export const BACKGROUNDS = [
  {
    id: "garden",
    name: "花园",
    sky: "#a9d7dd",
    fog: "#a9d7dd",
    ground: "#78b36b",
    arena: "#e8d6a3",
    patches: ["#f2e3b7", "#e3d09b", "#d7c28d", "#cfe0a4", "#bcdb9b", "#f0dba9"],
    boundary: "#c9ad73",
    glow: "#62d6c3",
    tuft: "#5c9d54",
    hemiSky: "#e4f8ff",
    hemiGround: "#6c8b5c",
    sun: "#fff1cf",
    fill: "#a6dcff"
  },
  {
    id: "dusk",
    name: "黄昏",
    sky: "#f2b08a",
    fog: "#e79b7d",
    ground: "#7f8f5a",
    arena: "#e7c08d",
    patches: ["#f6d6a8", "#eac08e", "#d8a97c", "#e2c39a", "#c9b07d", "#f0d1a2"],
    boundary: "#b77a4e",
    glow: "#ffb347",
    tuft: "#6e7d45",
    hemiSky: "#ffd9b0",
    hemiGround: "#4b4a3a",
    sun: "#ffd2a1",
    fill: "#ffc49a"
  },
  {
    id: "night",
    name: "夜晚",
    sky: "#182447",
    fog: "#182447",
    ground: "#2c3a5c",
    arena: "#3d4f74",
    patches: ["#43597f", "#3a4d70", "#334566", "#4a618a", "#2f4160", "#405678"],
    boundary: "#54648a",
    glow: "#7aa7ff",
    tuft: "#2f5a52",
    hemiSky: "#6f8dff",
    hemiGround: "#1b2238",
    sun: "#bcd3ff",
    fill: "#7a9cff"
  },
  {
    id: "violet",
    name: "紫晶",
    sky: "#5b4b8a",
    fog: "#5b4b8a",
    ground: "#4a3b6b",
    arena: "#6a4f8c",
    patches: ["#7a5d9e", "#6c518e", "#5d467c", "#8466a8", "#543e72", "#745798"],
    boundary: "#8d6bb5",
    glow: "#c06bff",
    tuft: "#5c4a7a",
    hemiSky: "#c9b6ff",
    hemiGround: "#2b2140",
    sun: "#e2d4ff",
    fill: "#b28cff"
  },
  {
    id: "battle",
    name: "战场",
    sky: "#6f86b8",
    fog: "#6f86b8",
    ground: "#52648a",
    arena: "#6b7da3",
    patches: ["#7b8fb8", "#6f82a8", "#64789c", "#8296bf", "#5b6f92", "#778ab0"],
    boundary: "#8496b8",
    glow: "#8fd3ff",
    tuft: "#4a6b6a",
    hemiSky: "#cfe2ff",
    hemiGround: "#2f3a52",
    sun: "#dbe8ff",
    fill: "#9ec5ff"
  },
  {
    id: "mint",
    name: "薄荷",
    sky: "#bfe9df",
    fog: "#bfe9df",
    ground: "#69b58d",
    arena: "#d8efcf",
    patches: ["#e6f6d8", "#d2ecc2", "#c2e4b1", "#eef9df", "#b9dda6", "#d9efc7"],
    boundary: "#8cc6a4",
    glow: "#46e0b0",
    tuft: "#4f9b70",
    hemiSky: "#e9fff8",
    hemiGround: "#477a60",
    sun: "#f2fff4",
    fill: "#a8ffe8"
  },
  {
    id: "desert",
    name: "沙漠",
    sky: "#f6d49a",
    fog: "#f6d49a",
    ground: "#c9a36b",
    arena: "#e7c78e",
    patches: ["#f1d8a6", "#e6c48c", "#d9b47a", "#f6dfb2", "#cfaa70", "#e2bf85"],
    boundary: "#b98d55",
    glow: "#ffc857",
    tuft: "#9d8a4f",
    hemiSky: "#fff0cf",
    hemiGround: "#7a5d3d",
    sun: "#ffe6b3",
    fill: "#ffd08a"
  },
  {
    id: "aurora",
    name: "极光",
    sky: "#0f1d3a",
    fog: "#0f1d3a",
    ground: "#244b5e",
    arena: "#2f5d6b",
    patches: ["#386b78", "#2d5a67", "#25505d", "#407a86", "#1f4652", "#346672"],
    boundary: "#4d7f8e",
    glow: "#7dffd4",
    tuft: "#2f6b5b",
    hemiSky: "#7dffd4",
    hemiGround: "#122337",
    sun: "#b6ffe8",
    fill: "#8f8dff"
  }
];

const STORAGE_KEY = "lowpoly-snake-profile-v3";
const DEFAULT_SKINS = ["coral", "mint", "lavender", "marigold"];

function defaultData() {
  return {
    coins: 0,
    gems: 0,
    level: 1,
    xp: 0,
    skin: "coral",
    skins: [...DEFAULT_SKINS],
    customColor: "#ff7563",
    background: "garden",
    giftAt: 0,
    freeAt: 0,
    wheelAt: 0,
    best: 0,
    runs: 0,
    totalKills: 0,
    totalWeight: 0
  };
}

export function xpNeeded(level) {
  return 170 + (level - 1) * 80;
}

export function getSkin(id) {
  return SKINS.find((skin) => skin.id === id) || SKINS[0];
}

export function getBackground(id) {
  return BACKGROUNDS.find((background) => background.id === id) || BACKGROUNDS[0];
}

export class Profile {
  constructor() {
    this.data = defaultData();
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && typeof saved === "object") {
        this.data = { ...this.data, ...saved };
      }
    } catch (error) {
      console.warn("Profile load failed", error);
    }
    if (!Array.isArray(this.data.skins)) this.data.skins = [...DEFAULT_SKINS];
    for (const id of DEFAULT_SKINS) {
      if (!this.data.skins.includes(id)) this.data.skins.push(id);
    }
    if (!SKINS.some((skin) => skin.id === this.data.skin)) this.data.skin = "coral";
    if (!BACKGROUNDS.some((background) => background.id === this.data.background)) this.data.background = "garden";
    this.save();
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      localStorage.setItem("lowpoly-snake-best", String(this.data.best));
    } catch (error) {
      console.warn("Profile save failed", error);
    }
  }

  addCoins(amount) {
    this.data.coins = Math.max(0, this.data.coins + Math.floor(amount));
    this.save();
  }

  spendCoins(amount) {
    if (this.data.coins < amount) return false;
    this.data.coins -= amount;
    this.save();
    return true;
  }

  addGems(amount) {
    this.data.gems = Math.max(0, this.data.gems + Math.floor(amount));
    this.save();
  }

  spendGems(amount) {
    if (this.data.gems < amount) return false;
    this.data.gems -= amount;
    this.save();
    return true;
  }

  addXP(amount) {
    const levels = [];
    this.data.xp += Math.max(0, Math.floor(amount));
    let need = xpNeeded(this.data.level);
    while (this.data.xp >= need) {
      this.data.xp -= need;
      this.data.level += 1;
      this.data.coins += 100;
      this.data.gems += 5;
      levels.push(this.data.level);
      need = xpNeeded(this.data.level);
    }
    this.save();
    return levels;
  }

  get xpToNext() {
    return xpNeeded(this.data.level);
  }

  get skin() {
    if (this.data.skin === "custom") {
      return { id: "custom", name: "自定义", color: this.customColor, rarity: "common" };
    }
    return getSkin(this.data.skin);
  }

  get background() {
    return getBackground(this.data.background);
  }

  get customColor() {
    return this.data.customColor || "#ff7563";
  }

  isUnlocked(id) {
    if (id === "custom") return true;
    return this.data.skins.includes(id);
  }

  skinPrice(id) {
    if (id === "custom") return 0;
    const skin = getSkin(id);
    return SKIN_PRICES[skin.rarity] ?? 0;
  }

  buyOrEquipSkin(id) {
    if (id === "custom") {
      this.data.skin = "custom";
      this.save();
      return { ok: true, equipped: true, bought: false };
    }
    if (this.isUnlocked(id)) {
      this.data.skin = id;
      this.save();
      return { ok: true, equipped: true, bought: false };
    }
    const price = this.skinPrice(id);
    if (!this.spendGems(price)) {
      return { ok: false, reason: "gems", price };
    }
    this.data.skins.push(id);
    this.data.skin = id;
    this.save();
    return { ok: true, equipped: true, bought: true, price };
  }

  setCustomColor(color) {
    this.data.customColor = color;
    this.data.skin = "custom";
    this.save();
  }

  setBackground(id) {
    if (!BACKGROUNDS.some((background) => background.id === id)) return;
    this.data.background = id;
    this.save();
  }

  giftRemaining(now = Date.now()) {
    const day = 24 * 60 * 60 * 1000;
    return Math.max(0, day - (now - (this.data.giftAt || 0)));
  }

  claimGift(now = Date.now()) {
    const remaining = this.giftRemaining(now);
    if (remaining > 0) return { ok: false, remaining, amount: 0 };
    this.data.giftAt = now;
    this.addCoins(300);
    return { ok: true, amount: 300, remaining: 24 * 60 * 60 * 1000 };
  }

  freeCoinsRemaining(now = Date.now()) {
    return Math.max(0, 5 * 60 * 1000 - (now - (this.data.freeAt || 0)));
  }

  claimFreeCoins(now = Date.now()) {
    const remaining = this.freeCoinsRemaining(now);
    if (remaining > 0) return { ok: false, remaining, amount: 0 };
    this.data.freeAt = now;
    this.addCoins(400);
    return { ok: true, amount: 400, remaining: 5 * 60 * 1000 };
  }

  wheelRemaining(now = Date.now()) {
    return Math.max(0, 5 * 60 * 1000 - (now - (this.data.wheelAt || 0)));
  }

  spinWheel(now = Date.now()) {
    const remaining = this.wheelRemaining(now);
    if (remaining > 0) return { ok: false, remaining, amount: 0 };
    const rewards = [400, 500, 10, 200, 1000, 200, 600, 5000];
    const weights = [22, 16, 18, 18, 6, 12, 6, 2];
    let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
    let amount = rewards[0];
    for (let i = 0; i < rewards.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) {
        amount = rewards[i];
        break;
      }
    }
    this.data.wheelAt = now;
    this.addCoins(amount);
    return { ok: true, amount, remaining: 5 * 60 * 1000 };
  }

  recordRun({ coins = 0, gems = 0, xp = 0, weight = 0, knockouts = 0 }) {
    this.data.runs += 1;
    this.data.totalKills += knockouts;
    this.data.totalWeight += weight;
    const levels = this.addXP(xp);
    this.addCoins(coins);
    this.addGems(gems);
    if (weight > this.data.best) this.data.best = weight;
    this.save();
    return levels;
  }
}
