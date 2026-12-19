# AGENTS.md — 炸弹猫 (`bomb-cat-table`) 多 Agent 协作与工程铁律

本仓库采用 **「本地主控提 Issue / 审 PR / 本地复测 + 云端 Codex 后台实现并开 PR（不合并）」** 的异步协作模式。所有云端与本地 Agent 必须严格遵守以下规则。

---

## 1. 仓库地图与单一真相源（Single Source of Truth）

- `dist/engine.js`：纯规则与状态机（UMD/CommonJS，零 DOM 依赖）。**所有端（Web 与微信小游戏）必须复用此文件，禁止另写第二套规则。**
- `dist/ai-personas.js`：AI 人设、合法动作生成、公域线索与趋势计算（UMD/CommonJS，零 DOM 依赖）。**必须复用。**
- `dist/session.js`：存档序列化与恢复（UMD/CommonJS）。
- `dist/index.html`、`dist/table.js`、`dist/style.css`：线上生产 Web 版（`https://cat.xiaoliang.tech`）。
- `dist/art/`、`dist/sfx/`：全部 21 张原创手绘牌面、8 张猫头像、表情包、背景图与语音/音效资产。
- `server/local-server.mjs`、`server/room-core.cjs`、`server/ai-decide.cjs`：线上联机房间（WebSocket `/ws`）与 AI 决策后端（`/api/ai-status`、`/api/ai-decide`、`/api/ai-trace`、`/api/rooms`）。
- `minigame/`：微信小游戏手机竖屏客户端（独立目录，不污染 `dist/`）。
- `shared/`：Web 与微信小游戏共享的纯 JS 元数据与协议辅助（零 DOM / 零 `wx` 强依赖）。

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

---

## 3. 必跑验收命令

每次提 PR 前必须在仓库根目录运行并确保全部通过：

```bash
node --test engine.test.js tests/*.test.cjs
node tests/full-games.cjs
```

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
