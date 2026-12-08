import { loadAssets } from "./assets.js";
import { Game } from "./game.js";

const MODEL_LABELS = {
  head: "蛇头",
  apple: "苹果",
  berry: "蓝莓",
  mushroom: "蘑菇",
  donut: "甜甜圈",
  crystal: "水晶",
  coin: "金币",
  star: "加成",
  rock: "岩石",
  pine: "松树",
  pineTeal: "松树",
  bush: "灌木",
  flower: "花"
};

const fill = document.getElementById("loading-fill");
const status = document.getElementById("loading-status");

function setLoading(progress, label = "") {
  const pct = Math.round(progress * 100);
  fill.style.width = `${pct}%`;
  status.textContent = label ? `${pct}% · ${label}` : `${pct}%`;
}

function showError(error) {
  console.error(error);
  document.getElementById("error-message").textContent =
    "花园加载失败。请确认通过本地 HTTP 服务访问（运行 start.bat），并检查 assets/models 是否完整。";
  document.getElementById("error").classList.remove("hidden");
  document.getElementById("loading").classList.add("hidden");
}

try {
  const assets = await loadAssets((progress, key) => setLoading(progress, MODEL_LABELS[key] || key));
  setLoading(1, "完成");

  const quality =
    window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 760 ? "low" : "high";
  const game = new Game({ assets, quality });
  window.game = game;

  game.ui.hideLoading();
  game.ui.showMenu();
} catch (error) {
  showError(error);
}
