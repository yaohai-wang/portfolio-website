# Kai 主显示器对话

2026-10-11：Kai 主显示器的真实 AI 对话已接通 Cloudflare Workers AI。Wrangler 已通过官方 device flow 登录成功，聊天 Worker 已部署，前端 `CHAT_API_BASE` 已指向该服务。真实中文问答、携带上下文的追问、未知个人事实约束三例均返回 HTTP 200、流式 `delta` 和最终 `done`；浏览器中的真实项目问答也已成功。

用户明确要求：**暂时只用 Cloudflare Workers AI 免费版**。本次已在 Cloudflare Dashboard 的 Workers plans 页面确认 **Free / $0 / Current plan**。保持 Workers Free，不升级付费、不购买 AI Gateway credits、不添加付款方式。此前本地 OAuth 回调超时已通过 `wrangler login --device --browser=false` 恢复，完成依据是 CLI 登录成功及真实模型请求，并非仅凭网页登录状态。

聊天 Worker 与 Sites 私有网站均已发布成功。网站已更新：[网站首页](https://yaohai-personal-world.peaceful-wor-8088.chatgpt.site)，[桌面对话入口](https://yaohai-personal-world.peaceful-wor-8088.chatgpt.site/desk-universes.html)。访问范围仍为仅本人，在线访问需 ChatGPT 登录；本机入口可直接使用。最新 Sites 部署 ID：`appgdep_6acb7f4a41708191afc22dacdec6ff65`，源码提交：`3c738c27ffb665f34b28959eab481ac0c2edee0d`，发布状态 `succeeded`。

## 已实现

- 主屏的透明热点来自同一 Blender 相机和原有屏幕网格的四角投影。保留完整场景与原先窗景像素。
- 点击主屏或顶部“聊聊”，镜头聚焦电脑并展开纸张式对话窗；关闭恢复进入前视图。十种画风与弹窗同步，支持手机布局和减少动态。
- 自由输入、快捷问题、流式显示、停止、清空；当前页内会话在关闭后保留，刷新清空，不落本地存储。
- 服务失败或尚未配置时，回答逐条标注“预设回答”；预设答案不混入下一轮真实模型上下文。
- 当前 UI 与预设是中文；模型提示词支持按访客要求使用中文、英文、日文。没有宣称完整三语聊天界面。
- 后端只发送网站已确认公开资料和最近对话，不读原始简历、照片、文件或私人笔记。用户/模型文本作为纯文字呈现。

## 文件

`dist/desk-chat.js` / `.css` 为界面，`desk-chat-content.js` 为预设，`desk-chat-config.js` 只含公开 API origin。`scripts/chat-profile.mjs` 基于 `dist/content.js` 的公开白名单生成个人提示词；联系方式与 `dist/app.js` 一致。`scripts/chat-service.mjs` 为跨 Node/Worker 的流服务；`workers/desk-chat/` 为 Cloudflare 包装及部署配置。`scripts/serve.mjs` 提供本地同源接口。

## 当前服务与再次部署

- Worker：[kai-desk-chat.yaohai-personal-world.workers.dev](https://kai-desk-chat.yaohai-personal-world.workers.dev)。聊天接口为 `/api/desk-chat`，状态接口为 `/api/desk-chat/status`。
- 当前 Worker 版本：`85b74cca-cfca-4f13-89e0-4d63ab76718f`，保留聊天配置与 Sites origin 白名单，并加入不调用 AI 的新闻、天气 GET 接口。
- 前端：`dist/desk-chat-config.js` 的 `CHAT_API_BASE` 已配置为上述 Worker origin。

后续更新在项目目录使用 Wrangler；已有登录可直接部署，只有认证失效时才重新执行登录。不要在聊天中发送密码、验证码或 API token。

```sh
pnpm dlx wrangler login --device --browser=false --scopes account:read user:read workers_scripts:write ai:write
pnpm dlx wrangler deploy --config workers/desk-chat/wrangler.jsonc
```

配置默认用 `@cf/meta/llama-3.3-70b-instruct-fp8-fast` 与原生 `AI` binding，凭据由 Wrangler 管理，浏览器不含密钥。必要时以 Cloudflare 实际返回的权限或账户要求为准；不要开启未授权的付费计划。

当前前端地址已配置。只有更换 Worker origin 时才需要重新运行：

```sh
node scripts/configure-chat-endpoint.mjs https://kai-desk-chat.yaohai-personal-world.workers.dev
```

此脚本拒绝路径、查询、用户名密码等，只写公开服务 origin。然后刷新本地页面。当前 `ALLOWED_ORIGINS` 精确允许本机 4173/4174 两个预览端口和 `https://yaohai-personal-world.peaceful-wor-8088.chatgpt.site`，已重新部署 Worker，并确认该在线 origin 的 CORS 预检返回 204。

后续更新仍需验证状态接口、真实中文问答、连续追问及失败处理。发布时保留现有 Sites 项目及访问范围，不把私人网站自动改成公开。本次已经通过的真实与模拟验证范围分别记录在下方。

## 本地预览

```sh
node scripts/serve.mjs
```

打开 http://127.0.0.1:4173/desk-universes.html ，当前会调用已配置的 Cloudflare Worker。免费额度耗尽、服务报错或未配置模型时，界面保留明确标注的预设降级。另一种兼容服务可配置根目录 `.env.local`，字段见 `.env.example`；它位于 `dist/` 外并已忽略，不能提交或发布。Cloudflare 默认路线无需填写这种模型 API 密钥。

## 额度与数据边界

- 按 2026-10-11 核对的 Cloudflare 官方定价，Workers Free 含每天 10,000 Neurons；超限请求失败，需要升级付费后才能使用超出部分。当前 Llama 3.3 模型未列入必须付费的模型清单。免费额度耗尽或服务报错时，网页会转为明确标注的预设回答。[官方定价](https://developers.cloudflare.com/workers-ai/platform/pricing/)。本次 Dashboard 已确认 Free / $0 / Current plan；后续仍以账户实际状态为准，不通过升级解决额度问题。
- 单次 JSON 最大32 KiB，最多12条上下文，每条2000字符，总历史12000字符；输出最多512 tokens，默认45秒超时。
- Cloudflare 配置的速率绑定为每客户端每分钟6次，计数按 Cloudflare 所在位置生效，不是全球精确的费用上限。
- 当前配置另有每实例并发3、每分钟12次、每天100次请求尝试。内存限额在进程重启或新 isolate 中重置，不能称为账户级每日硬限额。正式使用须结合 Cloudflare 账户的实际额度/计费设置核对。
- 用户消息会发送到所配置的模型服务；应用不持久保存会话，不记录问题或密钥。客户端取消会中止读取和请求；不保证已发出的模型计算不会计入服务用量。

## 验证

- **真实模型验证**：[`live-model-result.json`](../work/qa/kai-chat/live-model-result.json) 记录 2026-10-11 的三例真实请求：理想之家中文介绍、携带前轮问答的建筑背景追问、询问公开资料未提供的团队人数/预算/增长数据。三例均为 HTTP 200，分别收到51、41、37个 `delta`，均以 `done` 结束且无流错误；第三例明确未提供这些数字，没有编造。状态接口同时确认 `provider: cloudflare` 与配置模型。
- **真实浏览器验证**：浏览器内完成真实项目问答，截图为 [`live-chat-browser.png`](../work/qa/kai-chat/live-chat-browser.png)。这与下述拦截数据测试分开记录，不将单次问答成功扩大为所有浏览器场景均已实测。
- 内容检查、90 项单元测试和 Chromium 桌面/手机尺寸交互检查通过。
- `work/qa/kai-chat/browser-check.mjs` 的真实 UI 检查包括：投影热点、聚焦/恢复、未配置的预设披露、关闭重开、清空、主题、移动端可见性。
- 原有 UI 自动化中的 SSE成功、上下文与迟到响应使用测试拦截数据验证，**不是模型生成结果**；测试不会改正式配置。其验证范围与上述新增真实请求互补。
- 浏览器截图和详细结果位于 `work/qa/kai-chat/`。手机检查是390×844和320×640视口，不等于实机软键盘测试。
- Wrangler `deploy --dry-run` 已通过，验证可打包及 AI/限流绑定配置；此后已实际部署上述 Worker 版本。Sites 返回版本 1 发布 `succeeded`，当前访问者仅 owner。以在线站点 Origin 发出的最终真实 POST 返回 HTTP 200、匹配的 CORS 响应头和 `done`，模型准确说明自己是 AI 导览员。在线浏览器停在正常的 ChatGPT 登录门槛，因此在线页面登录后的完整 UI 未另行验证；本机 UI 与真实后端已验证。
- Sites 上传副本在 `../work/sites-chat-source`：为满足 256 MiB 展开大小限制，仅排除9张代码未引用的 `unified-scene/* 2.png` 备份，另排除无需运行且含本机路径的11份制作记录。主项目原文件、全部在用图片和旧页面均保留。

## 参考

借鉴 https://github.com/EdwinjJ1/personal-website 提交 `1e5334ac2efdb7b0bf5b2e10f3e0f465064f900d` 的电脑入口、云端问答与诚实降级逻辑；本实现独立编写，沿用项目已保留的相机 MIT 署名。

## 2026-10-11 后续：统一物件交互

用户明确要求主界面不再显示实时时间、新闻与电脑 AI 小标记。`desk-interactions.js/.css` 现在管理电脑、时钟、新闻屏和相机：透明热点、统一提示/按压反馈、镜头聚焦、同级非模态面板、返回和 Esc。桌面为右侧面板，手机为底部54dvh面板和上方独立可见场景；顶部入口可直接切换。关闭停止客户端更新与请求，照片大图仍是下一层。

真实浏览器检查覆盖1280×720、390×844、320×640；没有横向溢出，真实AI回复完成，返回焦点与界面恢复正确。21份原场景/窗景/窗口遮罩与上一版上传源逐字节一致。证据位于 `work/qa/desk-interactions/`，包括 `ui-check.json`、`quiet-desk.jpg`、`desktop-chat.jpg`。响应式检查不代表实机软键盘测试；在线站点登录后的完整UI未另测。

在线新闻与天气通过现有 Worker 固定GET接口更新，新闻正常缓存6小时，天气30分钟；刷新失败按60秒请求间隔重试，手动刷新一分钟冷却，均不调用模型。缓存按Cloudflare区域尽力保留，并非全球精确限额或永久存储。每个新闻源最多1MiB、8秒、前60项RSS；只请求固定已配置来源。首轮无数据时以现有公开快照作明确stale回退，保留原更新时间，超过七天清空。

线上冷缓存验证：新闻和天气HTTP200，天气live/19°C/24小时；建筑与日本新闻live各10条；世界AI、中国AI、微博源此次不可用，明确stale各10条，保留原时间。第二次新闻请求命中缓存，约39ms。详见 `live-data-result.json` 与 `live-news-final.json`。这些是具体一次验证结果，不保证上游服务永远可用。

本轮私有Sites更新发布成功（2026-10-11 12:22 UTC），源提交 `3c738c27ffb665f34b28959eab481ac0c2edee0d`。原105项全套测试通过后追加快照兜底2项；最终相关12项Worker数据测试全部通过，合计107项已验证。未升级账户套餐。
