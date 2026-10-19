# 桌面 F1 赛车

## 2026-10-19：介绍版面与顶部入口

用户后续要求：移除首页图片下方的「首页快照」说明与日期；介绍正文超过 30 字的已启用模块都提供顶部按钮。因此新增「围场助手」「游戏」入口，复用现有面板并保留物体入口。「咖啡与茶」正文为 15 个非空白字符。用户随后明确要求移除顶部「吃喝」按钮，拉面与可乐的物体入口继续保留。导航换行时，通过测量工具栏为面板留出空间。五主题新增按钮与返回焦点检查通过；320px、390px、960px 下全部 11 个模块入口的 33 项布局检查通过，见 `work/qa/f1-navigation-update/checks.json`。

### 产品介绍版面

按用户要求，赛车入口改为与「理想之家」共用的居中项目介绍版式：标题与简介、首页快照、三段功能介绍、固定底部「进入围场助手」按钮。使用 `dream-home-dialog` 共享版式和现有面板生命周期，五主题同步，打开时隐藏桌面背景。`desk-f1.css` 仅补充该模块的图文布局和响应式样式。

配图是从 `https://f1.youkai-ou.com/zh/home` 截取的真实「围场智析」首页，保存在 `dist/assets/f1-project/paddock-home.jpg`，来源与哈希见 `docs/f1-home-snapshot.json`。图片保持原始全页快照，界面以 4:3 显示首页上部；按用户后续要求，不展示图片说明栏或截取日期；不再使用桌面赛车裁图，也不随主题更换产品截图。介绍内容依据该页面已呈现的车队、赛历、积分榜、赛果、新闻、赛车升级与 AI 助手入口。

本次为本地界面调整。静态资源检查通过；现有交互与主题相关 19 项 Node 测试通过。浏览器检查覆盖五主题的桌面、390px 与 320px 布局，以及返回/焦点恢复、Escape、键盘开启、重新打开滚动归零和原理想之家模块。报告与截图位于 `work/qa/f1-project-layout/`。以下模型与早期实现记录保留作历史参考。

## 当前状态

模型、独立场景、投影布局、F1 内容和共享产品面板已实现。五主题图片仍待完成：首张原生图片工具输出被用户指出赛车过于写实，未采用；其余四张以及 Comic 风格修正均返回 `output moderation_blocked`。当前公共主题图保留原版，不代表图片验收已完成。

## 模型与摆放

- 原始场景：`art/desk-study/desk-unified.blend`，保留原文件。
- 新场景：`art/desk-study/desk-unified-f1.blend`。
- 位置：`(-0.426, -0.300, 0.797)` 米，Z 轴旋转 16°，位于桌垫的笔记本与拉面之间。
- 车身局部尺寸约 17.75 × 6.7 × 4.34 cm；旋转后的世界包围盒约 18.62 × 10.43 × 4.34 cm。
- 87 个新增对象、18,996 个三角面；银、石墨黑、青绿，包含四个开放式车轮、前后翼和 Halo，无车队文字、Logo 或赞助商。
- 对象前缀 `F1 car | `，`desk_prop="f1-car"`，根对象 `F1 car | tabletop placement`。
- 六种程序材质，沿用场景 PBR 范围，无新增图片贴图；保留原场景相机、六盏灯和 Cycles 渲染设置。
- 浏览器使用完整桌面图片与投影热点，原项目没有运行时 GLB/GLTF 场景链路。

## 复现

在项目根目录，以 Blender 4.5 LTS 执行（将 `blender` 换为本机可执行文件路径）：

```sh
blender -b --python-exit-code 1 --python art/desk-study/build_f1_car.py
blender -b --python-exit-code 1 --python art/desk-study/export_web_preview.py -- \
  --model art/desk-study/desk-unified-f1.blend \
  --source-layout art/desk-study/unified-layout-f1.json \
  --output dist/assets/desk-current-f1 \
  --reports work/qa/f1-integration/model-export \
  --current-source-only --samples 64 --parts scene layout
blender -b --python-exit-code 1 --python art/desk-study/validate_f1_scene.py
```

`--current-source-only` 验证选定源文件；不读取未修改的历史大文件归档。默认导出仍保留原有完整归档检查。建模脚本拒绝用同一路径覆盖输入场景。Blender 文件和作者布局 JSON 沿用项目现有 `.gitignore` 规则，仅作为本地生成资产；Python 脚本可跟踪。

## 网页交互

`desk-f1.js` 使用 `desk-product.js`，后者从现有理想之家模块抽取。两个产品模块继续复用 `createDeskInteractions` 的 hover、镜头、返回、Escape、单面板互斥与焦点恢复；CSS 沿用原产品面板和五主题 token。

物体按钮 `#f1-car` 注册于 `desk-universes.html/js`，坐标读取 Blender 导出的 `desk-layout.js`。标题「F1 赛车模型」，CTA「进入 F1 页面」，以 `target="_blank" rel="noopener noreferrer"` 打开 `https://f1.youkai-ou.com`。没有增加新的顶部快捷入口。

## 验证与证据

- 模型检查：`work/qa/f1-integration/model-check.json`。四轮接触桌垫；无其他物体包围盒交叉、无现有物体热点重叠；采样可见性、原对象/使用中材质/贴图/灯光/相机保持检查通过。
- 导出：`work/qa/f1-integration/model-export/manifest.json`，含源文件、完整画面和布局的散列。
- Node 22：`node --test --test-concurrency=1 tests/*.test.mjs`，153 项通过。较早 Node 24 并发运行发生一个定时相关测试失败；项目要求 Node 22，未修改测试放宽条件。
- 静态资源：`node scripts/check.mjs` 通过。
- 浏览器：`scripts/check-desk-f1.mjs`；报告与截图位于 `work/qa/f1-integration/browser/`。需先对 `dist/` 启动本地静态服务，默认端口 4193；可用 `DESK_PREVIEW_URL`、`DESK_PREVIEW_ENTRY` 指向其他本地预览。
- 浏览器脚本使用 Playwright，可用 `PLAYWRIGHT_MODULE` 与 `CHROMIUM_EXECUTABLE` 指向已有运行时。API、音乐封面和外链目标页面使用隔离测试数据；此检查验证交互，不证明第三方线上服务健康。
- 原生图片工具提示词：`docs/f1-theme-prompts.json`、`docs/f1-comic-style-correction.txt`；结果与拒绝记录：`work/qa/f1-integration/imagegen/results.json`。未采用的 Comic 候选保存在同目录。

## 文件清单（实现阶段）

新增：

- `art/desk-study/build_f1_car.py`
- `art/desk-study/validate_f1_scene.py`
- `art/desk-study/desk-unified-f1.blend`（生成资产）
- `art/desk-study/unified-layout-f1.json`（生成资产）
- `dist/assets/desk-current-f1/scene.png`
- `dist/assets/desk-current-f1/layout.json`
- `dist/desk-product.js`
- `dist/desk-f1.js`
- `scripts/check-desk-f1.mjs`
- `docs/F1-CAR.md`
- `docs/f1-theme-prompts.json`
- `docs/f1-comic-style-correction.txt`
- `work/qa/f1-integration/` 下的验证报告、日志与截图（不发布）

修改：

- `art/desk-study/build_unified_scene.py`
- `art/desk-study/export_web_preview.py`
- `dist/desk-dream-home.js`
- `dist/desk-dream-home.css`
- `dist/desk-layout.js`
- `dist/desk-universes.html`
- `dist/desk-universes.js`

任务开始前已有的 `dist/data/desk-news.json` 与 `dist/data/desk-weather.json` 修改不属于本次工作，予以保留。当前未推送、部署或修改线上网站。
