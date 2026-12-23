# 如何加入下一款游戏

低模游戏馆是纯静态、清单驱动的。新增游戏不需要改首页结构，只要加一个游戏目录和一条 JSON 记录。

## 1. 放进 `games/`

推荐结构：

```
games/
  your-game/
    index.html          ← 入口，必须存在
    style.css
    src/
    vendor/
    assets/
```

要求：

- **自包含**：游戏需要的 JS、模型、图片、音频都放在自己的目录里。
- **授权说明**：原创游戏直接接入即可；若接入第三方或授权游戏，请在 `games/<id>/README.md` 写明来源、版权归属与授权情况，并同步更新 `about.html` 与根目录 `README.md` 中的原创/授权说明，不要把它标成原创。
- **相对路径**：例如 `./assets/models/a.glb`，不要用 `/assets/...` 或本地绝对路径。
- **能在 iframe 里跑**：不要在顶层窗口做强制跳转；如果需要全屏，用 `requestFullscreen`。
- **响应式**：门户会在桌面和手机里内嵌游戏。
- **无构建步骤**：静态文件直接能被浏览器加载最好。如果有构建，提交构建产物。

## 2. 在 `data/games.json` 里加记录

`games` 数组里追加：

```json
{
  "id": "your-game",
  "title": "你的游戏",
  "subtitle": "一句话副标题",
  "description": "卡片上的短介绍",
  "longDescription": "详情页的完整介绍。",
  "category": "益智",
  "tags": ["低模", "3D", "单人"],
  "cover": "assets/covers/your-game.png",
  "hero": "assets/covers/your-game-hero.png",
  "url": "games/your-game/index.html",
  "featured": false,
  "status": "playable",
  "statusLabel": "已上线",
  "accent": "#1fb3a3",
  "highlight": "一句话亮点",
  "players": "单人",
  "engine": "three.js",
  "models": "Sculpta",
  "added": "2026-01-01",
  "version": "1.0",
  "controls": [
    { "label": "移动", "desktop": "WASD", "mobile": "拖动屏幕" },
    { "label": "暂停", "desktop": "Esc", "mobile": "右上角按钮" }
  ],
  "features": ["特点一", "特点二"],
  "screenshots": [
    "assets/covers/your-game-1.png",
    "assets/covers/your-game-2.png"
  ]
}
```

字段说明：

| 字段 | 说明 |
|---|---|
| `id` | 唯一 id，用于 `game.html?id=...` |
| `title` / `subtitle` / `description` | 卡片和详情页文案 |
| `longDescription` | 详情页“关于这款游戏” |
| `category` | 首页筛选分类，例如“竞技 / 街机” |
| `tags` | 搜索和卡片标签 |
| `cover` | 卡片封面，建议 16:10 |
| `hero` | 首页精选大图，建议 16:9 / 16:10 |
| `url` | 游戏入口，相对网站根目录 |
| `featured` | 是否作为首页精选；只设一个 |
| `status` | `playable` 或 `coming` |
| `statusLabel` | 卡片右上角状态文字 |
| `accent` | 保留字段，可用于未来主题色 |
| `highlight` | 首页精选卡片上的一句话 |
| `players` / `engine` / `models` | 游戏信息栏 |
| `controls` | 详情页操作表 |
| `features` | 详情页特点列表 |
| `screenshots` | 详情页截图，建议 16:10 |
| `added` / `version` | 信息栏 |

## 3. 图片

把封面放到 `assets/covers/`，在 JSON 里用相对路径引用。

建议：

- 卡片封面 16:10，至少 960×600
- 首页大图 16:9 或 16:10
- 截图 16:10，保持同一风格
- 文件名只使用小写字母、数字和短横线

## 4. 检查清单

- [ ] 游戏入口 `games/<id>/index.html` 能通过 HTTP 打开
- [ ] 所有资源路径是相对的
- [ ] 内嵌 iframe 时能加载、能操作、能退出
- [ ] 手机尺寸下能玩
- [ ] `data/games.json` 是合法 JSON
- [ ] 封面和截图路径存在
- [ ] 首页搜索、分类、详情页、最近玩过、收藏都正常
- [ ] 没有控制台报错

## 5. 发布

```bash
git add .
git commit -m "Add your-game"
git push
```

GitHub Pages 会自动更新。不需要构建命令。

### 更新已有游戏时避开缓存

GitHub Pages 对静态文件有约 10 分钟的浏览器 / CDN 缓存。只改游戏内容而不改文件名时，用户可能看到旧版本（封面等图片常被重新请求，游戏 iframe 却仍是缓存里的旧 HTML / JS）。

门户详情页会读取 `data/games.json` 里的 `version`，自动给 iframe 与「新窗口打开」链接加上 `?v=<version>`。所以**每次更新游戏内容时，请同时**：

1. 递增 `data/games.json` 对应游戏的 `version`（如 `2.0` → `2.1`）；
2. 把该游戏 `index.html` 里入口资源也带上同一版本号，例如 `style.css?v=2.1`、`src/main.js?v=2.1`（新版本引入的新模块文件名是新的，不会被旧缓存命中）。

这样用户下次打开详情页就会直接加载新版游戏。

## 当前示例

`lowpoly-snake` 是第一款游戏，可以直接参考：

- 入口：`games/lowpoly-snake/index.html`
- 清单：`data/games.json`
- 封面：`assets/covers/lowpoly-snake-*.png`
