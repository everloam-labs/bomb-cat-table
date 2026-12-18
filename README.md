# 喵局 · 炸弹夜市

> **v10 公开审查分支，未部署。** 下方在线试玩仍是 v9。

一款手绘风中文网页卡牌游戏。选择 2–8 个席位，和规则驱动的电脑对手玩一桌。每个席位起手 4 张，其中 1 张是泻火。选择卡牌再出牌，或从牌堆摸牌；摸到炸弹时用泻火化解，没有泻火就出局。最后一位存活玩家获胜。具体牌效和组合见游戏内「规则」。

**[在线试玩](https://bomb-cat-table.bmdy51.chatgpt.site/)** · 无须登录，单机人机对局。电脑可调 0.5× / 1× / 2× / 4×；可横屏或竖屏操作。刷新可在同一个浏览器续局。此仓不包含好友房、联机后端或大模型调用。

## 本地运行

项目不需要安装前端依赖、构建或 API 密钥。克隆后，在仓库根目录运行：

```sh
git clone --branch review/v10-mobile-play --single-branch https://github.com/bmdy6/bomb-cat-table.git
cd bomb-cat-table
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

打开 [http://127.0.0.1:8080/](http://127.0.0.1:8080/)。部署到自己的静态网站时，把 `dist/` 设为站点根目录即可。

## 源码与测试

| 路径 | 内容 |
| --- | --- |
| `dist/index.html`、`dist/style.css` | 游戏大厅、牌桌、卡面和响应式布局 |
| `dist/engine.js`、`dist/session.js` | 牌组、规则、电脑动作与本地存档 |
| `dist/table.js`、`dist/experience.js` | 游戏交互、状态和提示 |
| `dist/opening.js`、`dist/motion.js`、`dist/foley.js` | 开场发牌、动作及合成音效 |
| `dist/art/`、`dist/pwa/` | 游戏插画和图标 |
| `engine.test.js`、`tests/` | 规则、模拟整局、交互及动效回归 |

用 Node.js 20 或更高版本运行：

```sh
node --test engine.test.js tests/*.test.cjs
node tests/full-games.cjs
```

## 用 Gemini 接手

用 Gemini CLI 或 Antigravity 打开本地克隆的仓库，给它这段任务：

> 先读 README.md 和 GEMINI.md，启动本地游戏并跑回归测试。检查手机宽度下的选牌、打牌和续局，提出一项可复现的问题、修改方案和验收步骤。不要改已定的插画和基本规则，不要替我发布。

该项目是非官方独立作品。玩法参考 [Exploding Kittens Party Pack 规则](https://www.explodingkittens.com/pages/rules-kittens)，不包含官方卡面。
