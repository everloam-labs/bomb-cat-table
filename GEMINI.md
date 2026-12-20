# 炸弹猫开发指引

先读 [AGENTS.md](AGENTS.md) 的修改范围与模块规范，再按 [README.md](README.md) 安装依赖和启动。开发命令为 `npm run dev`。

- 新界面使用 `web/src` 中的 React 组件和 Tailwind。共用卡面、名单、按钮、弹层和手势。历史 `dist/` 页面仅供兼容测试。
- 保留原创插画、牌名、存档和微信协议。所有端共用规则和 AI 人设，房间由 Node 服务管理。禁止写入密钥或自行发布。
- 修改动效时验证电脑速度 0.5×、1×、2×、4× 与减弱动态效果，核对触摸、鼠标操作和断线恢复。
- 运行 `npm run review:files`，按 AGENTS 中的 1、3、8 权重完成拆分审查。交付前运行 `npm run check`。
