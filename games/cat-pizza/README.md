# 猫咪披萨 Cat Pizza（授权接入 · 离线版）

- 原版工程：`Cat Pizza - Poki Global Release v1.2.3`
- 开发：Cosmonautic Games（原版游戏内“设置”面板署名）
- 引擎：GDevelop 5.5.226 HTML5 导出
- 来源页面：<https://pokiig.com/zh/play/cat-pizza> → 实际游戏 <https://pkgames.org/cat-pizza/index.html>
- 接入说明：经游戏馆维护者确认已获得公开托管授权后接入；游戏本体、美术、音频与代码版权归原作者 / 发行方所有。
- 本地大小：1066 个文件，约 16.26 MB。

## 目录

- `index.html` — 入口
- `data.js` — GDevelop 工程数据，声明 939 个资源（927 PNG / 11 MP3 / 1 TTF）
- `code0.js` ~ `code2.js` 与 `gdjs-*.js` — 游戏事件逻辑与引擎脚本（`index.html` 共引用 124 个 JS）
- `*.png` / `*.mp3` / `*.ttf` — 全部美术、音频、字体
- `sdk/pk-sdk-offline.js` — 离线 Poki SDK 桩
- `manifest.webmanifest` — 原站缺失（404），补齐的最小 manifest

## 为离线运行做的最小改动

1. `gdjs-evtsext__pokigamessdkhtml__loadsdk-func.js`：把 `https://pkgames.org/sdk/pk-sdk.js` 改为加载本地 `sdk/pk-sdk-offline.js`，去掉第三方广告与统计 SDK；`rewardedBreak` 直接返回成功，因此离线也能正常领取游戏内奖励。
2. `code0.js`、`code1.js`：移除 `navigator.sendBeacon('https://leveldata.poki.io/cat-pizza', ...)` 统计上报。
3. 新增 `sdk/pk-sdk-offline.js` 与 `manifest.webmanifest`。
4. `pixi-renderers/runtimegame-pixi-renderer.js`：给 4 处 `canvas.focus()` 加上 `{ preventScroll: true }`，避免游戏启动或点击画面时让外层游戏馆页面跳到 iframe 位置；键盘操作（WASD / 方向键）仍然正常。

除以上改动外，其余文件与原站一致，未作修改。
