# 低模游戏馆 · Lowpoly Arcade

在线游玩：<https://zzaff.github.io/lowpoly-game/>

一个可以持续加入新游戏的静态 low-poly 小游戏门户。

![门户首页](docs/site-home.png)
![游戏详情页](docs/site-game.png)
![弓箭骑士详情页](docs/site-archero.png)

当前包含 **2 款游戏**：

- **低模贪吃蛇** — 无尽 / 大逃杀 / 竞技场，22 款皮肤，8 种背景。
- **弓箭骑士 Archero** — 日式动漫赛璐璐渲染的和风神社庭院，站定射箭、逐房间清关、升级三选一、每章 Boss，四季主题轮换。

仓库：<https://github.com/zzaff/lowpoly-game>

## 本地预览

双击 **`start.bat`**，会自动在 `8060–8069` 里选一个空闲端口并打开浏览器。

也可以手动：

```bash
python serve.py
```

> 直接双击 `index.html` 会因为 `file://` 下无法读取 `data/games.json` 而显示错误，请用本地 HTTP 服务。

## 页面

- `index.html` — 首页：精选游戏、全部游戏、搜索、分类、最近玩过、收藏
- `game.html?id=<游戏 id>` — 游戏详情 + iframe 内嵌游玩
- `about.html` — 站点说明、技术栈、如何加入下一款游戏
- `404.html` — 404

手机端首页与游戏页：

![手机首页](docs/site-mobile.png)
![关于页面](docs/site-about.png)

## 目录

```
index.html
game.html
about.html
404.html
style.css
app.js
serve.py
start.bat
data/
  games.json          游戏清单（新增游戏只改这里 + 加目录）
assets/
  covers/             封面和截图
games/
  lowpoly-snake/      第一款游戏，完整自包含
  archero/            第二款游戏，完整自包含
docs/
  ADDING_A_GAME.md    详细接入说明
  site-*.png          站点截图
.nojekyll
```

## 新增游戏

1. 把游戏放进 `games/<id>/`，入口是 `index.html`，所有资源用相对路径。
2. 在 `data/games.json` 的 `games` 数组里加一条记录。
3. 把封面放进 `assets/covers/`，填写 `cover` / `hero` / `screenshots`。

首页、详情页、分类、搜索、最近玩过、收藏和相关推荐都会自动更新。详细字段见 [`docs/ADDING_A_GAME.md`](docs/ADDING_A_GAME.md)。

## 部署到 GitHub Pages

仓库已经是静态网站，不需要构建。

```bash
git remote add origin https://github.com/zzaff/lowpoly-game.git
git push -u origin main
```

然后在 GitHub 仓库 **Settings → Pages** 中选择：

- Source: **Deploy from a branch**
- Branch: **main**
- Folder: **/ (root)**

网站地址：

```
https://zzaff.github.io/lowpoly-game/
```

`.nojekyll` 已包含在仓库里。所有路径都是相对的，放在 `/lowpoly-game/` 子路径下也能正常工作。

## 说明

- 所有游戏、模型和 UI 为原创实现；不使用 Poki / Snake vs Worms 等商业游戏的原版素材或代码。
- 当前游戏使用 three.js：贪吃蛇模型由 Sculpta 生成；弓箭骑士的角色、场景与贴图全部由 three.js 与 Canvas 程序化生成。
- 没有后端、没有数据库、没有构建步骤；游戏进度保存在浏览器 localStorage。
