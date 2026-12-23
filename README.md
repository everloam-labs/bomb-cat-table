# 喵局 · 炸弹夜市

一款使用原创插画的中文卡牌游戏。2–8 人入座，可单机和电脑对局，也可在好友房中联机。每人起手 4 张，其中 1 张是泻火。活到最后的玩家获胜，具体牌效和组合见游戏内「玩法规则」。

## 启动

使用 Node.js 22.13 以上的 22.x 或 Node.js 24 及以上版本。首次在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 [本机牌桌](http://127.0.0.1:8765/)。一个进程提供 Vite 热更新、React Grab、HTTP API 与房间 WebSocket。修改 Node 服务代码后重启进程。可通过 `HOST` 和 `PORT` 调整监听地址，默认仅监听本机。

```sh
npm run build
npm start
```

生产网页输出到 `build/web/`，每次更新前重新构建。Node 服务在缺少入口时会尝试首次构建，需要开发依赖。Cloudflare 静态资源目录也指向此处。好友房、语音信令和 AI 依赖对应后端。直接打开旧 `dist/index.html` 无法体验 React 版本。

## 手机上怎样操作

- 大厅可直接点人数，也能在人数栏横滑，松手后才生效。牌局中点顶部的回合数可以查看牌桌工具。
- 点牌堆或向下拖牌堆摸牌。点手牌选中，上滑出牌。指定对手时，可以点亮起的头像预选，再确认，也可以把牌直接拖到对方头像上打出。
- 手牌多时左右滑动。点自己的头像展开手牌，下拉收起并保留选择。微信小游戏在手牌列表顶端下拉收起。长按手牌查看用法。
- 对手索取一张手牌时，点牌后确认，或把它直接拖到索牌人的头像上。盲抽时横滑换选，松手后再下拉抬起的牌抽走。也可点「确认抽走」。
- 牌顶重排可以直接拖动，也可以点两张牌交换，最后确认顺序。藏炸弹时在牌扇上滑动选位置，横滑数字逐张微调。左边是牌底，右边是牌顶。
- 点弃牌堆可左右滑动翻看记录。回收弃牌时可以换选，确认后才取回。表情、图鉴和规则由玩家主动打开，联机时对手仍能行动。

## 架构

| 层 | 技术和入口 |
| --- | --- |
| Web | `web/src/main.tsx` 装配 React 19、TypeScript 和 Vite。Zustand 管理视图状态。 |
| 组件 | `web/src/ui/` 提供卡面、名单、按钮、弹层等。`features/` 按大厅、牌桌、面板组织。 |
| 样式和交互 | Tailwind CSS 4 优先，Radix 负责弹层和焦点，Motion 负责动效，use-gesture 负责手势。 |
| 规则 | `dist/engine.js`、`dist/ai-personas.js`、`dist/session.js` 与 `shared/card-meta.js` 是公共来源。卡面和牌组由元数据推导。 |
| 联机 | `server/local-server.mjs` 装配 Express、ws。房间服务按席位生成视图。浏览器使用 reconnecting-websocket、WebRTC 和 sdp。 |
| AI | `server/ai/` 使用 Zod 过滤决策上下文，按模型和额度校验请求。缺少密钥或请求失败时使用本地规则。 |
| 兼容 | 微信继续使用现有 `minigame/` 客户端。历史页面和脚本在 `dist/` 保留供原版回归，Vite 只复制白名单中的核心、媒体和资源。 |

AI 环境变量只在服务器进程中设置。可选项包括 `OPENAI_PLATFORM_API_KEY`、`OPENAI_API_KEY`、`OPENAI_BASE_URL`、`OPENAI_AI_MODEL` 与 `OPENAI_RELAY_SHARED_SECRET`。默认复盘日志写入 `data/ai-traces.jsonl`，可将 `AI_TRACE_LOG_PATH` 设为空字符串禁用。请勿提交密钥和日志。语音需要本机或 HTTPS 和麦克风授权，`RTC_ICE_SERVERS` 的公开配置仅转发 STUN 地址。

## 验证与维护

首次准备 Playwright 浏览器可运行 `npx playwright install chromium webkit`。依赖与浏览器就绪后，测试使用本机房间、模拟 AI 与虚拟音频源，无需外部密钥。完整检查运行 `npm run check`。

| 命令 | 用途 |
| --- | --- |
| `npm run review:files` | 按 1、3、8 三档权重检查本地改动，严格超过 300、500、800 行才进入对应档。 |
| `npm run review:files -- --base main --json` | 对比分支并列出超长文件与内容摘要。 |
| `npm run check:files -- --all` | 检查全库，未复审的超长文件会报错。 |
| `npm run check:core` | 只读校验微信共享模块同步情况。 |
| `npm run format:check`、`npm run lint`、`npm run typecheck` | 分别检查格式、ESLint 与 TypeScript。 |
| `node --test engine.test.js tests/*.test.cjs` | 规则、服务、微信客户端兼容和回归。 |
| `node tests/full-games.cjs` | 1,400 局完整模拟。 |
| `npm run build && npm run test:web` | Chromium 和 WebKit 在本机生产构建上验证实际操作。默认测试端口 18765，可设 `PLAYWRIGHT_PORT`。 |
| `npm run build && npm run bench:mobile` | 用 Chromium 离线测量手机 Web、PC 和微信小游戏模拟场景。参见[手机手势和性能对照](docs/touch-performance.md)。 |
| `npm run bench:frames` | 在 Chromium 和 WebKit 中逐帧核对小游戏的局部绘制与完整绘制。 |

模块边界、CSS 规范、AI 拆分审查、测试与提交流程见 [AGENTS.md](AGENTS.md)。历史文件逐项说明见 [文件审查记录](docs/file-reviews.json)。

该项目是非官方独立作品。玩法参考 [Exploding Kittens Party Pack 规则](https://www.explodingkittens.com/pages/rules-kittens)，不包含官方卡面。
