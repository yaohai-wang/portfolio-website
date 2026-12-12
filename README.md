# 王耀海 · 互动个人主页

> 本项目的自有源代码采用 [MIT 许可证](./LICENSE)，允许修改、分发和商用，请保留版权声明和许可文本。个人介绍、研究资料、新闻数据、照片、PDF、插画、音视频和 3D 模型不在本许可范围内。保留 [three.js](dist/vendor/three-LICENSE.txt)、[Evan](dist/licenses/evan-personal-website-MIT.txt) 和 [Snow](art/vendor/snow/SOURCE.md) 的原许可。第三方代码和素材沿用各自的许可，另有声明的内容以原声明为准。

**2026-10-13 新闻刷新与来源修复：** 进入网站就立即请求最新资讯，无需点击新闻面板；打开面板复用正在获取的数据或最近一分钟内已取得的内容。关闭面板继续完成预取和冷却重试；切换到后台或离开网页时暂停，返回网站再次检查。一分钟内的重复请求会提示并自动重试，失败保留未过期内容。国际 AI 加入 TechCrunch/The Verge，中文 AI 加入量子位/IT之家并过滤国内主题，日本加入朝日新聞；微博使用 60s 项目文档列出的两个公共实例作备用。Worker 限制并发读取和整次请求时限，接口保留各源错误诊断。微博榜单两小时过期，其他旧内容最多保留七天；页面停留期间检查过期和失败状态并重试，不将旧内容伪装成最新。来源修复的完整流程已在 Cloudflare 远程预览中取得五类各十条资讯，153 项测试通过；来源验证在 `work/qa/news-refresh/`，网站进入时预取的验证在 `work/qa/news-entry-refresh/`。公共新闻源仍可能暂时故障，实时表示本次成功抓取而非保证秒级上游更新。

**已上线（2026-10-11）：** 正式网址 [youkai-ou.com](https://youkai-ou.com)，开发预览 [dev.yaohai-portfolio.pages.dev](https://dev.yaohai-portfolio.pages.dev)。代码仓库 [yaohai-wang/portfolio-website](https://github.com/yaohai-wang/portfolio-website)：在 `dev` 开发和预览，确认后通过 PR 合并到 `main`，Cloudflare 自动检查、构建并更新正式站和对应 AI API。域名随项目持续使用，更新不换地址；`www` 与 HTTP 自动 301 到正式 HTTPS 地址。

正式首页为桌面场景，`/profile` 保留人物主页。`npm run build:pages` 生成 `.cloudflare/site/`，不修改原始 `dist/` 及图片。部署和维护操作见 [Cloudflare 部署记录](docs/CLOUDFLARE_DEPLOYMENT.md)。下方 Sites 地址是之前的独立版本。

**2026-10-11 桌面 UI/UX 已统一并发布：** 主界面保留静态画稿，移除实时钟表、新闻控件及电脑AI入口标记。电脑、新闻屏、时钟与相机统一为透明热点、短提示、镜头聚焦、内容面板和返回；手机上方保留完整物件，下方展开同级面板。真实 Cloudflare Workers AI 继续沿用免费方案；点击后新闻/天气经同一个 Worker 更新，来源不可用时明确标记缓存。新增面板生命周期、响应式相机与Worker数据测试已通过（项目合计107项），桌面/手机UI和真实AI已验证。Sites私有更新已发布成功，访问范围仍为仅本人：[在线桌面](https://yaohai-personal-world.peaceful-wor-8088.chatgpt.site/desk-universes.html)。详见 [聊天及交互说明](docs/KAI_CHAT.md) 与 `work/qa/desk-interactions/`。本地入口 `http://127.0.0.1:4173/desk-universes.html`。

## 当前路线：精细人物插画与网页合成

**2026-10-11 补充确认：只做固定正面人物动画。** 用户接受的是非三维路线，人物美术仍待核对。旧地址 `character-study.html` 现自动进入首页并保留查询参数及锚点；原头像页已原样保存在 `character-study-legacy.html`，仅供手动查阅历史。

本轮已经接入并检查：[实际网页验证记录](work/qa/illustrated-web-check.md)。画稿及提示保存在 [art/illustrated](art/illustrated/PROMPTS.md)，旧三维制作文件继续保留。

2026-10-11，用户明确否定此前三维人物，并允许完全不用三维建模。当前改为高精透明人物插画、克制的分层呼吸／跟随、黑洞遮罩入场，以及衣服刺绣的放大／虚化转场。首页稳定后仅保留人物与姓名；九个介绍模块、中英日、邮箱和微信继续保留。**不再继续修补旧模型，不提供真实360°旋转，也不将平面动画描述为关节表演或物理模拟。**

本轮预览与验收入口为 [首页](http://127.0.0.1:4173/)。`character-study.html` 已改为首页跳转入口；历史头像核对页仅保存在 `character-study-legacy.html`。最新依据为 [PRD 第16节](../PRD.md) 和[开发计划第16节](../DEVELOPMENT_PLAN.md)。人物相似度、插画质量、交互检查和用户接受分别记录，以下路线变更不代表这些验收已经全部完成。

本轮接入范围：

| 文件 | 作用 |
| --- | --- |
| `dist/illustrated-scene.js`、`illustrated-scene.css` | 插画场景、入场和聚焦过渡 |
| `dist/illustrated-layout.js` | 人物图案位置、触控范围与放大坐标 |
| `dist/assets/character-illustrated-v1.png` | 1024×1536 透明人物插画；九处刺绣按实际像素对齐 |
| `dist/app.js`、`content.js`、`experience-copy.js` | 复用内容、三语、姓名索引和联系操作 |

本地运行仍使用 `node scripts/serve.mjs`，内容检查使用 `node scripts/check.mjs` 和 `node --test tests/*.test.mjs`。具体命令及服务器范围见下方“本地运行”；旧 `check-head-study.mjs` 仅检查历史三维资产，不属于新插画首页的完成依据。最新实际状态见 [进度记录](docs/SESSION_STATUS_2026-10-11.md)。

---

## 以下为上一轮 README 的保留记录

以下“当前”“最新版”“下一步”均属于三维路线时期；与顶部最新路线冲突的内容不再执行。历史文件、来源署名、验证记录和运行说明保留。

这是当前开发中的三维个人主页。最新版方向是：人物从黑洞撕裂处跃出，落地后首页仅保留人物与姓名；黑大衣上的九处刺绣作为介绍入口，点击后镜头靠近并过渡到玻璃介绍界面。中文、英文、日文内容与邮箱、微信入口保留。

**当前人物是可旋转、有局部骨骼蒙皮的程序化迭代模型，精细造型仍未达到用户要求。** 二维大衣设定图用于美术对照和故障降级，不代表三维模型完成。高精基础资产、刺绣与衣料近景、完整动作和真实手机表现仍须继续制作和验收；不能用“页面能运行”替代完成。

**2026-10-11 最新进度：**用户已要求停止 Meshy／AI 图生三维路线，不再等待其 GLB 下载。已安装并实跑 Blender 4.5.14 LTS／Cycles，建立传统角色头像的可编辑工程与独立网页小样。新头像基于 Blender Studio 的 Snow 传统拓扑进行本地修形，遵循 CC BY 4.0；**目前仍未通过本人辨识度与最终美术验收，未替换首页原型**。制作依据是[传统角色制作与头像验收方案](docs/TRADITIONAL_CHARACTER_PIPELINE.md)，实测范围见[头像制作记录](docs/HEAD_STUDY_V2.md)。

独立核对页：http://127.0.0.1:4173/character-study.html 。可真实旋转、切换角度与照明、摘镜，以及播放／暂停眨眼、注视和微笑。它是开发验收页，不是新增的正式首页。三语、九个介绍模块及联系内容保持原有版本。

## 本地运行

静态 ES Modules + 项目内 three.js r180，不需要安装前端框架或构建依赖。建议 Node 20+：

```sh
cd /Users/youkaiou/Desktop/个人介绍/portfolio-web
node scripts/serve.mjs
```

打开 `http://127.0.0.1:4173/`；按 `Ctrl+C` 停止。端口占用时可用 `PORT=4174 node scripts/serve.mjs`。服务器只提供 `dist/`，不会提供简历原件、参考照片、内部文档或 `models/`。

```sh
node scripts/check.mjs
node --test tests/*.test.mjs
node scripts/check-head-study.mjs --json
```

如果终端没有 Node，当前 Codex 环境可将 `node` 替换为 `/Users/youkaiou/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`。

## 文件职责

| 文件或目录 | 作用 |
| --- | --- |
| `dist/index.html`、`style.css`、`cinematic.css` | 页面骨架、玻璃界面及极简首页布局 |
| `dist/app.js` | 索引、语言、内容、联系与场景之间的交互协调 |
| `dist/content.js`、`experience-copy.js` | 九个介绍模块和三语界面文案 |
| `dist/scene.js`、`portal.js` | 相机、选中聚焦、黑洞入场、动作时序、弹簧跟随与释放资源 |
| `dist/character.js` | 当前人物网格、局部绑定、布料材质、刺绣及入口映射 |
| `dist/character-study.html`、`character-study.js`、`character-study.css` | 新头像独立验收页；与主页隔离 |
| `art/character/`、`art/head-study/` | 可复现制作脚本、可编辑 Blender 小样与多视角／表情检查产物 |
| `art/vendor/snow/SOURCE.md` | 传统角色源资产、许可、改动及校验值 |
| `dist/assets/` | 已生成的人物二维设定参考与降级资源 |
| `dist/vendor/` | three.js r180 及 MIT 许可 |
| `models/` | 未进入网页加载包的 GLB 迭代资产及验证报告 |
| `scripts/`、`tests/` | 本地服务器、内容检查、导出和验证工具 |
| `docs/` | 资产说明、验收范围及实际验证记录 |

`dist/` 同时是可阅读的网页源代码与静态站点目录，没有单独的编译生成步骤。修改后刷新本地页面。发布位置由 `.openai/hosting.json` 记录；该配置文件存在不代表已经成功上线，实际部署结果需另行确认。

九个模块包括华为 AI 客服、理想之家、饮食与健康 AI 助手、东京科学大学、建筑研究、料理与美食、旅行、F1、INTJ。姓名可打开完整索引、语言和联系，保证极简首页仍能访问全部内容。具体贡献、项目阶段和统计必须以已确认资料为准，暂未提供的试玩链接不伪造。

## 依据与保留

最新要求在上级 [PRD.md](../PRD.md) 与 [DEVELOPMENT_PLAN.md](../DEVELOPMENT_PLAN.md) 的追加修订中记录，最新具体要求优先。人物脸部和画风沿用用户指定的卡通形象；服饰改为本人照片中的黑色大衣、格纹围巾、宽松牛仔裤与深色鞋，图案要贴合衣料作为刺绣。开场动作应表达重量、惯性与落地缓冲，当前受控动画不宣称真实布料物理模拟。

原 `forest-room/`、既有材料与旧版本保留；阶段代码备份位于上级 `work/baselines/`。九个模块及三语内容没有因为首页简化而删除。生成图的完整提示词在 [CHARACTER_ASSETS.md](docs/CHARACTER_ASSETS.md)，验收标准在 [ACCEPTANCE.md](docs/ACCEPTANCE.md)，GLB 状态在 [models/README.md](models/README.md)。
