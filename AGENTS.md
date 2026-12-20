# AGENTS.md — 炸弹猫 (`bomb-cat-table`) 多 Agent 协作与工程铁律

本仓库采用 **「本地主控提 Issue / 审 PR / 本地复测 + 云端 Codex 后台实现并开 PR（不合并）」** 的异步协作模式。所有云端与本地 Agent 必须严格遵守以下规则。

---

## 1. 源码地图与单一真相源

| 位置 | 责任与依赖 |
| --- | --- |
| `dist/engine.js`、`dist/ai-personas.js`、`dist/session.js` | 所有端共用的纯 JS 规则、AI 合法动作和存档。保持 UMD/CommonJS 与零 DOM 依赖，禁止复制第二份规则。 |
| `shared/card-meta.js`、`shared/ice.mjs` | 共享卡牌元数据与 ICE 配置处理。共享层保持平台无关。 |
| `dist/art/`、`dist/sfx/`、`dist/pwa/` | 原创卡面、头像、表情、背景、语音与应用图标。 |
| `web/index.html`、`web/src/main.tsx`、`web/src/app/` | React 19 入口、Zustand 状态、页面装配和生命周期。 |
| `web/src/game/` | 核心类型与适配、存档、选择、合法提交和显示数据。引擎变更后生成 React 快照。 |
| `web/src/features/{lobby,table,panels}/` | 大厅、牌桌、弹窗。局部组件、手势和布局与所属功能放在一起。 |
| `web/src/ui/`、`web/src/styles/` | 跨场景组件、设计变量、Tailwind 入口与共享材质。 |
| `web/src/services/` | 房间连接、AI、音频、WebRTC 和玩家工具。组件经服务交互。 |
| `server/local-server.mjs`、`server/api.mjs`、`server/websocket.mjs` | 服务装配、Express 5、ws。浏览器与微信沿用 `/api/rooms` 和 `/ws`。 |
| `server/room-core.cjs`、`server/room/` | 房间入口与成员、回合、操作、视图、语音、托管等模块。Cloudflare Worker 也使用这一入口。 |
| `server/ai-decide.cjs`、`server/ai/` | AI 服务、HTTP 入口、Zod 投影、上游请求与复盘。 |
| `minigame/` | 独立微信客户端。同步的核心副本只经工具更新。 |
| `tests/e2e/`、`tests/*.test.cjs` | 真实浏览器回归及 Node、兼容性、场景测试。 |

开发用 `npm run dev`。Vite 按白名单生成 `build/web/`，禁止手改产物。旧 `dist/index.html`、`table.js`、`style.css`、`motion.js`、`hand.js` 与 `online.js` 仅供历史测试使用。所有新 Web 工作进入 `web/`。

---

## 2. 架构与反硬编码铁律

1. **禁止硬编码卡牌列表**：任何卡牌分类、底色纸张类型（`bomb` / `defuse` / `action` / `cat`）、牌库张数、图鉴清单、图标与资源路径，必须从 `dist/engine.js`（`C`, `keys`, `cats`, `singles`, `count`）或 `shared/card-meta.js` 动态推导；新增一张牌时不得需要手工修改多处 CSS/JS 枚举。
2. **组件强制复用**：卡牌渲染（`card-view`）、按钮、弹窗面板、头像/气泡、手势识别必须抽成通用组件，大厅扇形牌、21 张全量图鉴、牌桌手牌、出牌区、结算弹窗全部复用同一套组件，禁止复制粘贴渲染代码。
3. **不破坏线上 Web 版**：除非当前 Issue 的「允许修改范围」明确点名，否则**禁止修改 `dist/` 与 `server/`**。任何 PR 合并前必须保证原有 254+ 单测与 1,400 局模拟全绿。
4. **安全与密钥红线**：
   - 禁止在代码、测试、配置文件或提交日志中写入任何明文 API Key、AppSecret、Token 或 `.env`。
   - 云端自测必须能在**无真实外部 API Key、无外网**的沙箱环境中全绿运行（使用 Mock / Fixture）；需要真 Key 或真机微信验证的项目列入 PR 的「待本地复测项」。
5. **分支与合并红线**：
   - 永远在独立分支开发，仅提 **Pull Request**，**严禁直接推送或合并到 `main`**。
   - 严格只完成当前 Issue 声明的范围，禁止顺手重构无关文件，避免与其他并行 Issue 冲突。

### 2.1 模块与样式

- 组件和模块按变更原因划分。组件用 PascalCase，Hook 用 `useXxx`，服务与纯函数用描述用途的名称。同一场景内先就近复用，有第二个使用场景时提取公共接口。禁止为了压行数拼接代码或建空转发层。
- 先找现成的 `CardView`、`CardOption`、`CardGrid`、`Artwork`、`Avatar`、`Roster`、`Seats`、`Button`、`Sheet`、`Popup` 和 `VoiceMenu`。选择逻辑放在 `game/selection.ts`，触摸和鼠标共用 `useCardGesture`。跨页面状态用精确选择器，瞬时拖动值留在 Motion。
- **Tailwind CSS 优先**。尺寸、间距、布局、文字、断点和状态用静态工具类，条件组合用 `clsx`。公共颜色和断点在 `styles/theme.css` 维护。纸张渐变、复杂阴影、容器几何和安全区可进共享材质或所属功能的 CSS。运行时数值用 CSS 变量或 Motion。禁止按牌名写选择器，禁止拼接 Tailwind 类名。
- Web 以 React 组件渲染，交互原语用 Radix，动画用 Motion，手势用 use-gesture。尊重减弱动态效果，动画暂停或中断后可继续操作。禁止堆 HTML 字符串、另写 Canvas 渲染器或驱动通用动画循环。React Grab 仅限开发环境。
- HTTP 交给 Express，WebSocket 交给 ws 与浏览器标准 API，重连交给 reconnecting-websocket，媒体协商交给 WebRTC 与 sdp。仓库只维护业务消息、成员权限、隐私投影及状态迁移。禁止手写帧解析、握手、SDP 解析器和网络传输栈。
- 新增消息要验证微信旧客户端，禁止重连时自动重放玩家动作。AI 只接收当前行动方可见数据，输入用 Zod 显式筛选。提交前核对生产资源白名单、隐私和异常退出时的资源清理。

### 2.2 AI 文件拆分审查

完成改动后，AI 必须运行 `npm run review:files`。默认比较当前工作树和 HEAD，包含已暂存、未暂存和未跟踪源码。已提交的分支用 `npm run review:files -- --base main --json`，按实际基线替换 main。全库用 `npm run check:files -- --all`。统计物理行，含空行、注释和未换行的末行，排除构建目录、依赖以及微信自动同步副本和生成清单。

| 物理行数 | 权重 | AI 的审查动作 |
| --- | ---: | --- |
| ≤ 300 | 0 | 常规审查，遇到重复代码依然提取。 |
| 301–500 | 1 | 核对单一职责、复用机会和依赖方向，保留需说明原因。 |
| 501–800 | 3 | 对比拆分与保留，指出可独立测试的边界和验证方式。 |
| ≥ 801 | 8 | 优先拆分，确需保留须写清当下无法安全拆分的原因与复查时机。 |

每个文件取最高命中的一档，按权重和行数从大到小处理。权重用于审查顺序，决定由 AI 结合职责、变更耦合和可测试性作出。工具不调用外部模型。拆分后重新检查所有新文件并跑对应测试。

保留超长文件时，在 `docs/file-reviews.json` 以仓库相对路径为键，填写 `decision` 为 `keep`、报告中的 `hash` 和 `reason`。权重至少 3 时加 `boundary`、`verification`，权重 8 再加 `revisit`。内容变更使旧记录失效，禁止只更新摘要跳过复审。文件移除或降到 300 行以内时删除对应记录。未审查项目会使 `check:files` 失败。

---

## 3. 必跑验收命令

每次提 PR 前必须在仓库根目录运行并确保全部通过：

```bash
node --test engine.test.js tests/*.test.cjs
node tests/full-games.cjs
```

安装前端依赖与浏览器后执行 `npm run check`，它包含上面两条命令、全库行数审查、同步校验、格式、Lint、类型、构建和双浏览器回归。Web 视觉变更还要在改前留存基准，改后核对桌面与手机相同场景。不得以旧 VM 的测试代替 React 实测。

如当前 Issue 指定了额外的专项验收命令（如资源体积检查、同步漂移校验、小游戏场景测试），一并运行并将结果贴入 PR 描述。

---

## 4. PR 交付模板（必填）

每个 PR 描述必须包含以下四段，方便本地主控快速审查与复测：

1. **关联 Issue**：`Closes #<编号>`（或 `Refs #<编号>`）
2. **改动清单**：按文件列出本次新增/修改及复用的公共模块。
3. **云端自测与验收结果**：粘贴实跑命令、通过数量与关键断言输出。
4. **待本地复测与风险说明**：列出需在本地微信开发者工具 / 真机 / 真后端环境下复测的条目与潜在边界风险。

---

## 5. 前端视觉对照与微信小游戏真机门禁

1. **无基准图不改前端，无并排对照不交验收**：任何 `minigame/` 界面改版或与 `dist/` 对齐的任务，必须先以 Web 手机版（`390×844 @2x`）实拍图为基准，改完后截取同分辨率 5 屏（大厅、图鉴、牌桌、表情浮层、牌桌菜单）并拼成 **`Web 原版 | 改造前 | 改造后`** 同屏对照图肉眼核对；单测全绿或孤立单图不等于视觉过关，未达标严禁交给用户验收。
2. **微信小游戏运行时硬限制（已入防回归单测）**：
   - 严禁在 `minigame/` 运行时 JS 中使用 `require('*.json')`（微信小游戏不支持 JSON require，真机首帧会直接黑屏）；资源清单统一走 `minigame/assets/manifest.js`。
   - `project.config.json` 必须保留 `"es6": true` 与 `"enhance": true`，并在 `game.js` 保留旧机型 polyfill 与启动异常可视兜底。
3. **音频真实可听门禁**：
   - 离线合成音频必须做峰值归一化并用 `ffmpeg volumedetect` 验证真实响度与时长（短音效 `>= 0.16s` 防止 iOS 吞帧）；
   - 必须调用 `wx.setInnerAudioOption({ obeyMuteSwitch: false, mixWithOther: true })` 绕过 iPhone 侧边静音键，并在唯一全局首触路由解锁 BGM。
