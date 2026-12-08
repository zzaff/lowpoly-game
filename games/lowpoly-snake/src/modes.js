export const MODES = {
  infinity: {
    id: "infinity",
    name: "无尽模式",
    short: "无尽",
    desc: "把蛇的重量养到最大",
    detail: "自由生长，连续完成挑战",
    aiHigh: 8,
    aiLow: 6,
    totalPlayers: null,
    boundary: 95,
    challenge: true,
    accent: "#b07cff"
  },
  battle: {
    id: "battle",
    name: "大逃杀",
    short: "大逃杀",
    desc: "100 条蛇，只有 1 条能活下来",
    detail: "活到最后，或者尽量拿到更高的名次",
    aiHigh: 18,
    aiLow: 10,
    totalPlayers: 100,
    boundary: 95,
    challenge: true,
    accent: "#ff6fa5"
  },
  arena: {
    id: "arena",
    name: "竞技场",
    short: "竞技场",
    desc: "与另外 5 条蛇在竞技场战斗",
    detail: "6 条蛇，红色边界，按名次结算",
    aiHigh: 5,
    aiLow: 5,
    totalPlayers: 6,
    boundary: 50,
    challenge: false,
    accent: "#5cb8ff"
  }
};

export const AI_DEFS = [
  { name: "三叶草", color: "#5bc98d" },
  { name: "鹅卵石", color: "#98a6bb" },
  { name: "苔藓", color: "#79bf57" },
  { name: "蕨叶", color: "#3eab93" },
  { name: "皮皮", color: "#f0b23c" },
  { name: "杜松", color: "#8f76d6" },
  { name: "罗勒", color: "#5cb8d8" },
  { name: "玫瑰", color: "#df7b9f" },
  { name: "青柠", color: "#a7d94f" },
  { name: "焦糖", color: "#c98a4b" },
  { name: "海盐", color: "#4fb3bf" },
  { name: "葡萄", color: "#8e5bd9" },
  { name: "柠檬", color: "#e8c63a" },
  { name: "森林", color: "#3e7d4f" },
  { name: "蜜桃", color: "#ffb4a2" },
  { name: "蓝莓", color: "#4b6cff" },
  { name: "星尘", color: "#b8a1ff" },
  { name: "极光", color: "#4ff0c1" }
];

export function getMode(id) {
  return MODES[id] || MODES.infinity;
}

export function activeAICount(mode, quality) {
  const def = getMode(mode);
  return quality === "low" ? def.aiLow : def.aiHigh;
}
