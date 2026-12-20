const MANIFEST_URL = "./data/games.json";
const RECENT_KEY = "lowpoly.recent";
const FAVORITES_KEY = "lowpoly.favorites";

const state = {
  games: [],
  site: {},
  filter: "all",
  query: ""
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function readList(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch (error) {
    return [];
  }
}

function writeList(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    /* localStorage can be disabled; keep the page usable. */
  }
}

function toast(message) {
  const el = $("#toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove("show"), 1900);
}

function gameHref(id) {
  return `./game.html?id=${encodeURIComponent(id)}`;
}

function isPlayable(game) {
  return game && game.status !== "coming" && Boolean(game.url);
}

function playableGames() {
  return state.games.filter(isPlayable);
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
}

async function loadData() {
  const response = await fetch(MANIFEST_URL, { cache: "no-store" });
  if (!response.ok) throw new Error(`游戏清单读取失败 (${response.status})`);
  const data = await response.json();
  state.site = data.site || {};
  state.games = Array.isArray(data.games) ? data.games.filter((game) => game && game.id) : [];
  const count = playableGames().length;
  $$("#stat-games").forEach((el) => { el.textContent = String(count); });
  return data;
}

function tagRow(tags, limit = 4) {
  if (!Array.isArray(tags) || tags.length === 0) return "";
  return `<div class="tag-row">${tags.slice(0, limit).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join("")}</div>`;
}

function gameCard(game) {
  const href = gameHref(game.id);
  const status = game.statusLabel || (isPlayable(game) ? "已上线" : "即将上线");
  const cover = game.cover || game.hero || "";
  return `
    <a class="game-card" href="${href}" aria-label="打开 ${escapeHtml(game.title)}">
      <div class="card-cover">
        ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(game.title)} 封面" loading="lazy" decoding="async">` : ""}
        <span class="card-status ${isPlayable(game) ? "" : "coming"}">${escapeHtml(status)}</span>
        <span class="card-play">▶ 游玩</span>
      </div>
      <div class="card-body">
        <span class="card-kicker">${escapeHtml(game.category || "GAME")}</span>
        <h3 class="card-title">${escapeHtml(game.title)}</h3>
        <p class="card-desc">${escapeHtml(game.description || game.subtitle || "")}</p>
        ${tagRow(game.tags, 3)}
        <div class="card-foot">
          <span>${escapeHtml(game.players || "浏览器游戏")}</span>
          <b>${escapeHtml(game.engine || "HTML5")}</b>
        </div>
      </div>
    </a>
  `;
}

function comingCard() {
  return `
    <div class="game-card game-card--coming">
      <div class="coming-mark">＋</div>
      <h3>下一款游戏</h3>
      <p>这个位置留给下一款低模小游戏。游戏库已经准备好继续长大。</p>
      <a class="text-link" href="./about.html#add-game">查看接入说明 →</a>
    </div>
  `;
}

function renderHeroFeature(game) {
  const mount = $("#hero-feature");
  if (!mount) return;
  if (!game) {
    mount.innerHTML = `<div class="hero-feature-skeleton"><span></span><span></span><span></span></div>`;
    return;
  }
  const cover = game.hero || game.cover || "";
  mount.innerHTML = `
    <a class="hero-feature" href="${gameHref(game.id)}" aria-label="打开 ${escapeHtml(game.title)}">
      <div class="hero-feature-art">
        ${cover ? `<img src="${escapeHtml(cover)}" alt="${escapeHtml(game.title)}" fetchpriority="high">` : ""}
        <span class="hero-feature-badge">本周精选</span>
        <span class="hero-feature-play">▶ 立即游玩</span>
      </div>
      <div class="hero-feature-body">
        <h3>${escapeHtml(game.title)}</h3>
        <p>${escapeHtml(game.description || game.subtitle || "")}</p>
        <div class="hero-feature-foot">
          <span>${escapeHtml(game.highlight || game.subtitle || "")}</span>
          <b>${escapeHtml(game.statusLabel || "已上线")}</b>
        </div>
      </div>
    </a>
  `;
}

function bindChrome() {
  const year = $("#year");
  if (year) year.textContent = String(new Date().getFullYear());

  const toggle = $("#menu-toggle");
  const nav = $("#site-nav");
  if (toggle && nav) {
    const close = () => {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    };
    toggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    $$(".nav a", nav).forEach((link) => link.addEventListener("click", close));
    document.addEventListener("click", (event) => {
      if (!nav.contains(event.target) && !toggle.contains(event.target)) close();
    });
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
  }
}

function filtersForGames() {
  const categories = [];
  for (const game of playableGames()) {
    const category = game.category || "其他";
    if (!categories.includes(category)) categories.push(category);
  }
  return categories;
}

function renderFilters() {
  const mount = $("#filter-chips");
  if (!mount) return;
  const categories = filtersForGames();
  const chips = [`<button class="chip ${state.filter === "all" ? "active" : ""}" data-filter="all" type="button">全部</button>`]
    .concat(categories.map((category) => `<button class="chip ${state.filter === category ? "active" : ""}" data-filter="${escapeHtml(category)}" type="button">${escapeHtml(category)}</button>`));
  mount.innerHTML = chips.join("");
  $$(".chip", mount).forEach((chip) => {
    chip.addEventListener("click", () => {
      state.filter = chip.dataset.filter || "all";
      renderFilters();
      renderHomeGrid();
    });
  });
}

function matchesQuery(game, query) {
  if (!query) return true;
  const haystack = [
    game.title,
    game.subtitle,
    game.description,
    game.category,
    ...(Array.isArray(game.tags) ? game.tags : [])
  ].join(" ").toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function renderHomeGrid() {
  const grid = $("#game-grid");
  if (!grid) return;
  const games = playableGames().filter((game) => {
    const categoryMatch = state.filter === "all" || (game.category || "其他") === state.filter;
    return categoryMatch && matchesQuery(game, state.query);
  });

  const showComing = state.filter === "all" && !state.query;
  grid.innerHTML = games.map(gameCard).join("") + (showComing ? comingCard() : "");
  const empty = $("#empty-state");
  if (empty) empty.hidden = games.length > 0;
  const count = $("#game-count");
  if (count) count.textContent = `${games.length} 款游戏`;
}

function shelfCard(game) {
  return gameCard(game);
}

function renderShelf(listId, sectionId, ids) {
  const section = $(`#${sectionId}`);
  const list = $(`#${listId}`);
  if (!section || !list) return;
  const games = ids
    .map((id) => state.games.find((game) => game.id === id))
    .filter((game) => game && isPlayable(game));
  if (games.length === 0) {
    section.hidden = true;
    list.innerHTML = "";
    return;
  }
  section.hidden = false;
  list.innerHTML = games.map(shelfCard).join("");
}

function renderShelves() {
  renderShelf("recent-row", "recent-section", readList(RECENT_KEY));
  renderShelf("favorites-row", "favorites-section", readList(FAVORITES_KEY));
}

function showHomeError(error) {
  console.error(error);
  const grid = $("#game-grid");
  if (!grid) return;
  const fileHint = location.protocol === "file:" ? "请用本地 HTTP 服务打开这个网站（运行 start.bat）。" : "请检查 data/games.json 是否存在。";
  grid.innerHTML = `
    <div class="empty-state" style="grid-column:1/-1">
      <div class="empty-mark">!</div>
      <h3>游戏库没有加载出来</h3>
      <p>${escapeHtml(fileHint)}</p>
    </div>
  `;
  const empty = $("#empty-state");
  if (empty) empty.hidden = true;
}

async function initHome() {
  try {
    await loadData();
  } catch (error) {
    showHomeError(error);
    return;
  }
  if (state.games.length === 0) {
    showHomeError(new Error("games.json 里还没有游戏"));
    return;
  }
  const featured = playableGames().find((game) => game.featured) || playableGames()[0];
  renderHeroFeature(featured);
  renderFilters();
  renderHomeGrid();
  renderShelves();

  const search = $("#search-input");
  if (search) {
    search.addEventListener("input", () => {
      state.query = search.value.trim();
      renderHomeGrid();
    });
  }

  const reset = $("#reset-search");
  if (reset) {
    reset.addEventListener("click", () => {
      state.query = "";
      state.filter = "all";
      if (search) search.value = "";
      renderFilters();
      renderHomeGrid();
    });
  }

  const clearRecent = $("#clear-recent");
  if (clearRecent) {
    clearRecent.addEventListener("click", () => {
      writeList(RECENT_KEY, []);
      renderShelves();
      toast("已清除最近玩过");
    });
  }
}

function recordRecent(id) {
  const list = readList(RECENT_KEY).filter((item) => item !== id);
  list.unshift(id);
  writeList(RECENT_KEY, list.slice(0, 8));
}

function isFavorite(id) {
  return readList(FAVORITES_KEY).includes(id);
}

function toggleFavorite(id) {
  const list = readList(FAVORITES_KEY);
  const index = list.indexOf(id);
  if (index >= 0) list.splice(index, 1);
  else list.unshift(id);
  writeList(FAVORITES_KEY, list.slice(0, 12));
  return index < 0;
}

function updateFavoriteButton(id) {
  const button = $("#favorite-btn");
  if (!button) return;
  const favorite = isFavorite(id);
  button.textContent = favorite ? "♥ 已收藏" : "♡ 收藏";
  button.classList.toggle("is-favorite", favorite);
  button.setAttribute("aria-pressed", String(favorite));
}

function showMissingGame(message) {
  const content = $("#game-content");
  const missing = $("#game-missing");
  if (content) content.hidden = true;
  if (missing) {
    missing.hidden = false;
    const p = $("p", missing);
    if (p && message) p.textContent = message;
  }
}

function renderGame(game) {
  document.title = `${game.title} — 低模游戏馆`;
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.setAttribute("content", game.description || game.longDescription || game.title);

  $("#crumb-title").textContent = game.title;
  $("#game-status").textContent = (game.statusLabel || "可玩").toUpperCase();
  $("#game-title").textContent = game.title;
  $("#game-subtitle").textContent = game.subtitle || "";
  $("#game-tags").innerHTML = tagRow(game.tags, 8);
  $("#game-description").textContent = game.description || "";
  $("#game-long-description").textContent = game.longDescription || game.description || "";

  const facts = [
    ["玩家", game.players || "浏览器游戏"],
    ["引擎", game.engine || "three.js"],
    ["模型", game.models || "Sculpta"],
    ["版本", game.version || "1.0"]
  ];
  $("#game-facts").innerHTML = facts.map(([label, value]) => `<div class="fact"><span>${escapeHtml(label)}</span><b>${escapeHtml(value)}</b></div>`).join("");

  const controls = Array.isArray(game.controls) ? game.controls : [];
  $("#controls-grid").innerHTML = controls.length
    ? controls.map((control) => `
      <div class="control-item">
        <b>${escapeHtml(control.label)}</b>
        <span>桌面：${escapeHtml(control.desktop || "—")}<br>手机：${escapeHtml(control.mobile || "—")}</span>
      </div>
    `).join("")
    : `<p class="modal-note">这款游戏还没有填写操作说明。</p>`;

  const features = Array.isArray(game.features) ? game.features : [];
  $("#feature-list").innerHTML = features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join("");

  const shots = Array.isArray(game.screenshots) ? game.screenshots : [];
  $("#screenshot-row").innerHTML = shots.map((src) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(game.title)} 截图" loading="lazy">`).join("");
  const shotTitle = $("#screenshot-title");
  if (shotTitle) shotTitle.hidden = shots.length === 0;
  $("#screenshot-row").hidden = shots.length === 0;

  $("#side-status").textContent = game.statusLabel || "已上线";
  $("#side-players").textContent = game.players || "浏览器游戏";
  $("#side-engine").textContent = game.engine || "three.js";
  $("#side-models").textContent = game.models || "Sculpta";
  $("#side-version").textContent = game.version || "1.0";
  $("#side-added").textContent = formatDate(game.added);

  // 版本号作为缓存破坏参数：更新 data/games.json 里的 version 即可让 iframe / 直链立即拿到新版本
  const version = encodeURIComponent(game.version || "1.0");
  const withVersion = (u) => {
    if (!u) return u;
    return u + (u.includes("?") ? "&" : "?") + "v=" + version;
  };
  const standalone = $("#standalone-link");
  if (standalone) standalone.href = withVersion(game.url);

  const frame = $("#game-frame");
  if (frame) {
    frame.title = `${game.title} 游戏画面`;
    frame.src = withVersion(game.url);
    const loading = $("#player-loading");
    const hideLoading = () => {
      if (!loading) return;
      loading.classList.add("hide");
      setTimeout(() => { loading.hidden = true; }, 350);
    };
    frame.addEventListener("load", hideLoading, { once: true });
    setTimeout(hideLoading, 9000);
  }

  const fullscreen = $("#fullscreen-btn");
  if (fullscreen) {
    fullscreen.addEventListener("click", async () => {
      const shell = $("#player-shell");
      try {
        if (shell && shell.requestFullscreen) await shell.requestFullscreen();
        else toast("当前浏览器不支持全屏");
      } catch (error) {
        toast("全屏被浏览器拦住了");
      }
    });
  }

  const share = $("#share-btn");
  if (share) {
    share.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        toast("链接已复制");
      } catch (error) {
        window.prompt("复制这个链接：", location.href);
      }
    });
  }

  const favorite = $("#favorite-btn");
  if (favorite) {
    updateFavoriteButton(game.id);
    favorite.addEventListener("click", () => {
      const added = toggleFavorite(game.id);
      updateFavoriteButton(game.id);
      toast(added ? "已加入收藏" : "已取消收藏");
    });
  }

  const related = playableGames().filter((item) => item.id !== game.id);
  const relatedGrid = $("#related-grid");
  if (relatedGrid) {
    relatedGrid.innerHTML = related.map(gameCard).join("") +
      `<div class="game-card game-card--coming">
        <div class="coming-mark">＋</div>
        <h3>更多游戏正在准备中</h3>
        <p>这个位置会自动出现下一款作品。</p>
        <a class="text-link" href="./about.html#add-game">接入说明 →</a>
      </div>`;
  }

  recordRecent(game.id);
}

async function initGame() {
  const id = new URLSearchParams(location.search).get("id");
  if (!id) {
    showMissingGame("链接里没有游戏 id。");
    return;
  }
  try {
    await loadData();
  } catch (error) {
    console.error(error);
    showMissingGame(location.protocol === "file:" ? "请用本地 HTTP 服务打开这个网站（运行 start.bat）。" : "游戏清单读取失败。");
    return;
  }
  const game = state.games.find((item) => item.id === id);
  if (!game || !isPlayable(game)) {
    showMissingGame("链接可能过期了，或者游戏还没上线。");
    return;
  }
  renderGame(game);
}

function initStaticPage() {
  /* about / 404 need only the shared chrome. */
}

document.addEventListener("DOMContentLoaded", () => {
  bindChrome();
  const page = document.body.dataset.page;
  if (page === "home") initHome();
  else if (page === "game") initGame();
  else initStaticPage();
});
