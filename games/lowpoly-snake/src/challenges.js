import { clamp } from "./utils.js";

const DIFFICULTIES = ["easy", "medium", "hard"];

const DEFINITIONS = {
  crawl: {
    icon: "↔",
    targets: { easy: 300, medium: 650, hard: 1200 },
    label: (target) => `爬行 ${target} 米`,
    progress: (game) => game.player.distance,
    unit: "米"
  },
  weight: {
    icon: "⚖",
    targets: { easy: 50, medium: 100, hard: 200 },
    label: (target) => `达到重量 ${target}`,
    progress: (game) => game.player.mass,
    unit: ""
  },
  survive: {
    icon: "⏱",
    targets: { easy: 60, medium: 120, hard: 240 },
    label: (target) => `存活 ${target} 秒`,
    progress: (game) => game.roundTime,
    unit: "秒"
  },
  eat: {
    icon: "●",
    targets: { easy: 15, medium: 30, hard: 50 },
    label: (target) => `吃掉 ${target} 个食物`,
    progress: (game) => game.player.foodEaten,
    unit: "个"
  },
  kill: {
    icon: "✦",
    targets: { easy: 2, medium: 4, hard: 7 },
    label: (target) => `击倒 ${target} 条蛇`,
    progress: (game) => game.player.knockouts,
    unit: "条"
  },
  coin: {
    icon: "◉",
    targets: { easy: 10, medium: 20, hard: 35 },
    label: (target) => `收集 ${target} 枚金币`,
    progress: (game) => game.player.runCoins,
    unit: "枚"
  },
  bonus: {
    icon: "★",
    targets: { easy: 5, medium: 10, hard: 15 },
    label: (target) => `收集 ${target} 个加成`,
    progress: (game) => game.player.bonuses,
    unit: "个"
  },
  top: {
    icon: "♛",
    targets: { easy: 100, medium: 50, hard: 10 },
    label: (target) => `进入前 ${target} 名`,
    progress: (game) => {
      const rank = game.getPlayerRank();
      return rank > 0 && rank <= game.challenges.current.target ? 1 : 0;
    },
    unit: "名"
  }
};

const TYPE_KEYS = Object.keys(DEFINITIONS);

const TIME_LIMITS = { easy: 300, medium: 480, hard: 0 };
const REWARDS = {
  easy: { coins: 80, xp: 30, gems: 0 },
  medium: { coins: 150, xp: 60, gems: 0 },
  hard: { coins: 250, xp: 100, gems: 1 }
};

export class ChallengeManager {
  constructor(profile) {
    this.profile = profile;
    this.mode = null;
    this.current = null;
    this.nextIn = 0;
    this.step = 0;
    this.completed = 0;
    this.lastType = null;
  }

  start(mode) {
    this.mode = mode;
    this.current = null;
    this.nextIn = 0;
    this.step = 0;
    this.completed = 0;
    this.lastType = null;
    if (mode === "arena") return;
    this.spawn("easy");
  }

  stop() {
    this.current = null;
    this.nextIn = 0;
  }

  pickType() {
    let options = TYPE_KEYS.filter((key) => key !== this.lastType);
    if (this.mode !== "infinity") options = options.filter((key) => key !== "top");
    if (options.length === 0) options = TYPE_KEYS.filter((key) => key !== "top");
    return options[Math.floor(Math.random() * options.length)];
  }

  spawn(difficulty = "easy") {
    const type = this.pickType();
    this.lastType = type;
    const definition = DEFINITIONS[type];
    const target = definition.targets[difficulty];
    const timeLimit = TIME_LIMITS[difficulty];
    const reward = REWARDS[difficulty];
    this.current = {
      type,
      difficulty,
      target,
      icon: definition.icon,
      label: definition.label(target),
      timeLimit,
      timeLeft: timeLimit,
      reward,
      progress: 0,
      progressText: "",
      progressUnit: definition.unit,
      getProgress: definition.progress
    };
  }

  complete(game) {
    const challenge = this.current;
    if (!challenge) return;
    this.profile.addCoins(challenge.reward.coins);
    const levels = this.profile.addXP(challenge.reward.xp);
    if (challenge.reward.gems) this.profile.addGems(challenge.reward.gems);
    game.audio.challenge();
    if (levels.length) game.audio.levelUp();
    game.effects.burst(
      { x: game.player.headPos.x, y: 1.2, z: game.player.headPos.z },
      "#ffd34d",
      22,
      { size: 0.2, speed: 6 }
    );
    game.ui.toast(
      `挑战完成！+${challenge.reward.coins} 金币 · +${challenge.reward.xp} 经验${challenge.reward.gems ? ` · +${challenge.reward.gems} 宝石` : ""}`,
      2.4
    );
    game.ui.flashChallengeComplete();
    game.ui.refreshProfile();
    this.completed += 1;
    this.step += 1;
    this.current = null;
    this.nextIn = 2.6;
  }

  fail(game) {
    if (!this.current) return;
    game.ui.toast("挑战超时，换一个继续", 1.8);
    this.current = null;
    this.nextIn = 2;
    this.step += 1;
  }

  update(dt, game) {
    if (this.mode === "arena") return;
    if (!this.current) {
      if (this.nextIn > 0) {
        this.nextIn -= dt;
        if (this.nextIn <= 0) {
          const nextDifficulty = DIFFICULTIES[Math.min(2, Math.floor(this.step / 2))];
          this.spawn(nextDifficulty);
        }
      }
      return;
    }

    const challenge = this.current;
    if (challenge.timeLimit > 0) {
      challenge.timeLeft -= dt;
      if (challenge.timeLeft <= 0) {
        challenge.timeLeft = 0;
        this.fail(game);
        return;
      }
    }

    const progress = challenge.getProgress(game);
    if (challenge.type === "top") {
      const rank = game.getPlayerRank();
      challenge.progressText = rank > 0 ? `当前第 ${rank} 名` : "计算中";
      challenge.progress = rank > 0 && rank <= challenge.target ? challenge.target : 0;
    } else {
      challenge.progress = clamp(progress, 0, challenge.target);
      challenge.progressText = `${Math.floor(challenge.progress)} / ${challenge.target}${challenge.progressUnit}`;
    }

    if (challenge.progress >= challenge.target) {
      this.complete(game);
    }
  }

  get banner() {
    if (!this.current) return null;
    return {
      icon: this.current.icon,
      label: this.current.label,
      progress: this.current.progress,
      target: this.current.target,
      progressText: this.current.progressText,
      timeLeft: this.current.timeLeft,
      timeLimit: this.current.timeLimit,
      difficulty: this.current.difficulty
    };
  }
}
