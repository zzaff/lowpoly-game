# 低模游戏馆 · Lowpoly Arcade

在线游玩：<https://zzaff.github.io/lowpoly-game/>

一个可以持续加入新游戏的小游戏馆：既有原创 low-poly 小游戏，也有第三方接入的佳作。

![门户首页](docs/site-home.png)
![游戏详情页](docs/site-game.png)
![弓箭骑士详情页](docs/site-archero.png)
![猫咪披萨详情页](docs/site-cat-pizza.png)
![深圳麻将详情页](docs/site-shenzhen-mahjong.png)
![Paper.io 2 中文版详情页](docs/site-paperio2.png)
![砍下一百万根竹子详情页](docs/site-chop-a-million-bamboo.png)

当前包含 **6 款游戏**：

- **低模贪吃蛇** — 原创 low-poly 无尽 / 大逃杀 / 竞技场，22 款皮肤，8 种背景。
- **弓箭骑士 Archero** — 原创日式动漫赛璐璐渲染的和风神社庭院，站定射箭、逐房间清关、升级三选一、每章 Boss，四季主题轮换。
- **猫咪披萨 Cat Pizza** — 经授权接入的原版 Poki 发行版本（Cosmonautic Games 开发，v1.2.3）：手绘 2D 模拟经营，扮演猫咪店长接单、烤披萨、赚金币升级餐厅；已做去广告、去统计的离线适配。
- **深圳麻将 Shenzhen Mahjong** — 第三方接入的原版 Poki 发行版本（Adgard 开发）简体中文离线版：40 关动物滑块消除，点击配对、拖动凑对，三种道具与倒计时；已做去广告、去统计的离线适配，并修复第 40 关终局流程。
- **Paper.io 2 中文版（原版离线接入）** — Voodoo 开发、Poki 发行的原版 Paper.io 2 完整离线镜像（非仿写版）：原版 Three.js 3D 场景与物理碰撞、全部 21 款皮肤 3D 模型与贴图、专用轨迹与音效完整保留；游戏馆完成简体中文界面本地化与去广告离线适配（复活与开局增益点击直接生效，0 外部网络请求）。
- **砍下一百万根竹子 Chop a Million Bamboo!（原版离线接入）** — Platonov Developer 开发、Poki 发行的原版 3D 砍竹经营游戏完整离线镜像（非仿写版）：挥刀收割竹子、背回卖点换金币，买工具升级、解锁 12 片竹林，雇佣帮手、点亮天赋，目标砍下 100 万根竹子；原版竹林场景、工具与背包系统、帮手 AI、任务、离线收益与 57 个音效完整保留，自带简体中文界面并完成去广告离线适配（联机合作已关，单人全玩法不受影响）。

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
  lowpoly-snake/      第一款原创游戏，完整自包含
  archero/            第二款原创游戏，完整自包含
  cat-pizza/          第三款：经授权接入的原版 Cat Pizza（离线适配）
  shenzhen-mahjong/   第四款：原版深圳麻将简体中文离线版（Phaser 3）
  paperio2/           第五款：Voodoo / Poki 原版 Paper.io 2 中文版离线接入版（Three.js，去广告+本地化）
  chop-a-million-bamboo/ 第六款：Platonov Developer / Poki 原版砍竹经营游戏中文离线版（Three.js，去广告，联机已关）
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

- 原创游戏：`低模贪吃蛇` 与 `弓箭骑士 Archero` 的代码、模型和 UI 为原创实现，不使用 Poki / Snake vs Worms / Voodoo 等商业游戏的原版素材或代码。
  - 贪吃蛇模型由 Sculpta 生成；弓箭骑士的角色、场景与贴图全部由 three.js 与 Canvas 程序化生成。
- 授权接入：`猫咪披萨 Cat Pizza` 是原版 Poki 发行版本（Cosmonautic Games 开发，v1.2.3），经授权在本站公开托管，游戏本体、美术、音频与代码版权归原作者 / 发行方所有。
  - 接入时仅做离线适配与嵌入微调：把广告 SDK 换成本地无广告桩、移除统计上报、补齐缺失的 manifest、聚焦画布时避免外层页面滚动；改动清单见 [`games/cat-pizza/README.md`](games/cat-pizza/README.md)。
- 第三方接入：`深圳麻将 Shenzhen Mahjong` 是原版 Poki 发行版本（Adgard 开发，美术 Volik，音效 Freesound）的简体中文离线版，应馆主要求接入；公开托管授权由馆主确认，游戏本体、美术、音频与代码版权归原作者 / 发行方所有。
  - 接入时完成了简体中文化（站酷快乐体 OFL 子集字体）、离线 SDK 桩（移除广告与统计，胶片奖励直接发放）、第 40 关终局面板修复与入口版本参数；改动清单见 [`games/shenzhen-mahjong/README.md`](games/shenzhen-mahjong/README.md)。
- 第三方原版接入（Paper.io 2）：`Paper.io 2 中文版` 是 Voodoo 开发、Poki 发行的原版构建完整离线镜像（构建时间戳 2026-07-09），应馆主要求接入，公开托管授权由馆主确认，游戏本体、3D 模型、贴图、音效与代码版权归原作者 / 发行方所有。
  - 接入时替换了此前的原创仿写版本，仅做离线适配（用本地 SDK 桩替代在线 Poki SDK，广告奖励直接发放、0 外部请求）与简体中文界面本地化、中文头顶文字支持，并补充了独立游戏 README；完整改动清单见 [`games/paperio2/README.md`](games/paperio2/README.md)。
- 第三方原版接入（砍下一百万根竹子）：`砍下一百万根竹子 Chop a Million Bamboo!` 是 Platonov Developer 开发、Poki 发行的原版构建完整离线镜像（构建版本 ID `24ecea0d-cd68-403c-9102-aebad266ffa6`），应馆主要求接入，公开托管授权由馆主确认，游戏本体、美术、音乐音效与代码版权归原作者 / 发行方所有。
  - 接入时仅做离线适配（本地 SDK 桩替代在线 Poki SDK，广告奖励直接发放、0 外部请求；关闭需联网的联机合作，单人全部玩法不受影响），界面默认以原版自带简体中文运行；完整改动清单见 [`games/chop-a-million-bamboo/README.md`](games/chop-a-million-bamboo/README.md)。
- 引擎：原创游戏使用 three.js；`Paper.io 2 中文版` 与 `砍下一百万根竹子` 同为基于 Three.js 的原版构建；`猫咪披萨` 为 GDevelop 5.5 导出的 HTML5 游戏；`深圳麻将` 为 Phaser 3.80.1 游戏。
- 没有后端、没有数据库、没有构建步骤；游戏进度保存在浏览器本地存储（localStorage / IndexedDB）。
