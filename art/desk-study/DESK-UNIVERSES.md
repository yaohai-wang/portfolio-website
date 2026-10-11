# 桌面平行宇宙

## 当前制作方式：同一个完整三维场景

主入口是 `dist/desk-universes.html`，英文署名 **Kai**。本轮将原有“绘画背景 + 分别渲染的透明物件”迁移为完整场景渲染。`desk-unified.blend` 包含原房间、桌子、电脑与同一空间中的蜘蛛头、尼康相机、圆角天气闹钟、用户封面的杂志，所有物件共用唯一的透视镜头和原场景灯光。`unified_materials.py` 将同一套绘画材质施加到整个场景；`render_unified.py` 输出十种完整场景图。网页不再叠加独立物件产品图。

**2026-10-11 窗景恢复：** 用户确认满意的是上一版十种画风的窗外景色，要求这部分不再修改。整景迁移误将其换成简化城市和大块天空，现重新使用原始 `dist/assets/desk-universes/kai-backgrounds/01-watercolor.png` 至 `10-offset.png`，文件内容不变，也不重新生成或调色。`render_window_mask.py` 从同一 `desk-unified.blend` 镜头生成 `approved-window-alpha-v2.png`：窗外不透明，房间、窗框、桌子和所有物件透明。网页使用带 WebKit 前缀兼容的 alpha 遮罩只显示原窗景，同时保留统一室内渲染及所有点击功能；原窗景和室内图在同一个待加载图层里解码完成后一起切换。当前实现准确说法为“统一室内 Blender 预渲染 + 保留的原窗景画稿 + 投影实时界面”。遮罩生成不保存或修改源模型，几何指纹与十种整景一致。更改镜头或物件遮挡后应重新生成遮罩，不能重新生成原窗景。恢复前网页备份和检查记录位于 `work/qa/window-restoration/`。

**2026-10-11 蜘蛛与显示器方向一致：** 用户要求小蜘蛛的倾斜程度与电脑相同。`SPIDER_YAW` 从额外朝观看者偏转的 −27° 调整为 0°，使头雕的前向、上向和右向与主显示器外壳一致。变化围绕原夹具接触点完成，其他物件、镜头、屏幕投影和已确认窗景均保持不变。十种整景已使用同一更新后的模型以 1920×1200、64 采样重新渲染，窗景遮罩和蜘蛛点击区域已同步更新。23 项结构／方向／投影检查通过，十种画风逐一浏览器检查均成功加载，蜘蛛点击可切换画风，原窗景十张文件的 SHA-256 校验全部不变。`validate_unified_scene.py` 增加三轴方向检查；源模型、画面和投影备份，以及此次检查记录位于 `work/qa/spider-monitor-alignment/`。

新增物件必须进入统一场景，遵守项目 [AGENTS.md](../../AGENTS.md)。十种画风保持相同几何、物件位置和镜头；差别来自真实的程序笔触、网点、排线、纸纹、明暗与颜色处理。不能只换灯光颜色。所有原模型及历史画稿仍保留，以便回溯。

交互采用整景 Blender 预渲染图、透明点击热点与透视投影的实时 HTML 显示屏，**不是浏览器运行时 WebGL 模型**。屏幕四角和热点由 `unified-layout.json` 中的真实镜头投影生成，网页使用 `desk-layout.js`。

主页新闻小屏只显示一幅新闻图形和“世界AI、中国AI、建筑、微博、日本”五个短标签。点击直接打开对应分类的完整新闻；正文和每六小时更新继续保留。少字仅限主页新闻小屏。尼康相机仍打开本地照片相册；圆角小闹钟显示实时东京时间与当天天气，点击展开细节，天气每三十分钟更新。

点击电脑上的蜘蛛头会显示风格化粗体 `BOOM-BOOM` 与两拍本地合成音效；有持久静音开关和减少动态效果支持。画风切换预先加载及解码完整场景和界面材质，在同一帧提交，保留现有新闻/天气实例。

### 制作与验证

- 组装：`build_unified_scene.py --build-only`（通过 Blender 后台 Python 调用）。
- 整景渲染：`render_unified.py -- --width 1920 --samples 64 --fast --resume`。
- 模型检查：`validate_unified_scene.py -- --require-all-styles`。
- 源模型：`desk-unified.blend`；共享材质：`unified_materials.py`；投影：`unified-layout.json`。
- `unified_materials_fast.py` 保留同一绘画公式，将普通材质的颜色和语义权重改由物件属性传入，让 1808 个对象共用一个真实材质；木纹、屏幕与封面贴图保留独立输入，整景仅需 8 个渲染材质。
- `desk-lettering.css` 为十种画风提供各自的手写、粗斜体、剪贴、描边及错版字形；短标签和标题更醒目，新闻正文保持易读。
- 浏览器预览：http://127.0.0.1:4173/desk-universes.html#future
- 新闻及相册：[NEWS-PHOTOS.md](NEWS-PHOTOS.md)；天气：[WEATHER-SERVICE.md](WEATHER-SERVICE.md)。

### 本轮验收（2026-10-11）

- 十张 1920×1200 整景已生成并接入网页，所有画风共用 1847 个对象和同一几何指纹。23 项模型、投影、接触点及资源检查全部通过，报告为 `work/qa/unified-scene/model-check.json`。
- 十种画风逐一浏览器点击检查：整景图、实时屏幕、新闻／天气／相册弹窗在同一画风状态下显示，未残留独立物件图层。结果见 `work/qa/unified-scene/style-sync.json`。
- 新闻主屏只保留图形与五个标签；建筑标签可直接打开十条建筑新闻。物理相机打开相册，闹钟显示东京时间并打开天气详情。
- 蜘蛛头点击切换并播放风格化 BOOM-BOOM；60 项 Node 测试通过，包括音效及数据模块；最终脚本语法及 58 个本地资源检查通过。
- 390×844 手机视口无页面横向溢出；粗体时间调整字距、减去重影，仍保持各自字形。浏览器控制台无警告或错误。
- 最终截图：`work/qa/unified-scene/final-comic.jpg`、`boom-comic.jpg`、`mobile-comic.jpg`；整景与屏幕采用统一风格的美术演绎，而非电影画面的逐帧复刻。

下方均为历史版本的制作记录，不代表当前渲染架构。

## 历史：V2 头雕与杂志版本的浏览器验收

- 十种画风逐一点击检查：背景、统一V2头雕、杂志全部加载，选择状态正确；头雕和杂志的浏览器边界坐标在十种画风之间完全一致。
- 点击显示器上的头雕可循环切换；放大后切换画风保持原缩放和平移。
- 390×844 手机视口没有页面横向溢出；可横向拖动查看右侧杂志。测试后已恢复默认视口和未来风格全景。
- 逐张目视检查十种全景及右侧放大图：没有托盘/手机残留，杂志贴合桌面，头雕接触显示器上沿，没有明显矩形图层边界。
- 浏览器控制台无错误；`node --check dist/desk-universes.js`、`node scripts/check.mjs` 通过。

截图保存在 `../../work/qa/desk-universes/unified-magazine-{style}.jpg`；放大截图为 `unified-magazine-detail.jpg`、`unified-head-detail.jpg`，手机截图为 `unified-magazine-mobile.jpg` 和 `unified-magazine-mobile-detail.jpg`。运行检查数据：`unified-magazine-check.json`；模型资产检查数据：`magazine-asset-check.json`、`sculpture-v2-asset-check.json`。

本地预览：http://127.0.0.1:4173/desk-universes.html#future

根据用户的桌面照片、Blender 桌面和十张艺术风格参考制作。十种画风共用同一桌面布局和物件：主显示器上沿放置同一只蜘蛛侠头雕，右侧桌面放置用户提供封面的《新建築》2024 年 10 月号。切换只改变整体画风及与环境匹配的材质、配光，不改变物件的形状、位置或朝向。原先右侧的托盘、手机、充电宝和耳机盒均已从背景中清理。

## 使用方式

- 点击电脑上的蜘蛛侠摆件：循环十种画风。
- 底部十个小色点：直接选择画风。
- 拖动、滚轮或双指缩放：探索桌面，缩放范围为初始视图的 1–5 倍。
- 空格或左右箭头：前后切换；数字 1–9 和 0：直接选择。
- R、Esc 或“回到全景”：恢复初始视角。
- “?”：打开操作说明，Esc 关闭。

切换画风保留缩放和平移位置。拖动超过 6px 不触发物件点击。手机视口采用铺满屏幕的构图，可左右拖动查看其余桌面。URL 哈希保留当前画风。切换为淡入转场，支持系统减少动态效果偏好。

## 页面与资源

在 `portfolio-web` 运行 `npm run dev`；本地服务使用 `dist` 目录。

| 内容 | 文件 |
| --- | --- |
| 页面 | `../../dist/desk-universes.html` |
| 画风与摆件交互 | `../../dist/desk-universes.js` |
| 拖动及缩放 | `../../dist/desk-camera.js` |
| 样式 | `../../dist/desk-universes.css` |
| 当前桌面背景 | `../../dist/assets/desk-universes/magazine-backgrounds/` |
| 当前头雕的十套绘画材质渲染 | `../../dist/assets/desk-universes/sculpture-3d-v3/` |
| 同一本杂志的十套配光渲染 | `../../dist/assets/desk-universes/magazine-3d/` |
| 头雕三维模型 | `spider-sculpture-v2.blend` |
| 头雕构建和配光脚本 | `sculpt_spider_v2.py` |
| 杂志三维模型 | `shinkenchiku-magazine.blend` |
| 杂志构建和配光脚本 | `build_magazine.py` |
| 用户提供的杂志封面原图 | `references/shinkenchiku-2024-10-cover.png` |

网页使用 Blender **预渲染的透明 PNG 三维物件资源**，并非浏览器内实时 WebGL 三维模型。背景、头雕、杂志及透明点击热点共用同一场景坐标系，随同一相机一起平移和缩放。

## 统一物件与环境融合

先前 V2 版本使用 `sculpture-3d-v2/{id}.png`，不再混用画在背景内的头雕，也不使用 `bakedProp` 分支。头部曲面、凸起眼片、网纹、视角与低矮夹具由同一模型确定；表面改为哑光，减少高光和眼片亮度，以柔和的环境反光和显示器上沿的接触阴影帮助摆件融入环境。头雕统一锚点为场景宽度的 **50.5%**、高度的 **29.3%**，所有风格使用相同定位。

杂志使用 `magazine-3d/{id}.png`。同一三维模型包含薄纸页、书脊、轻微弯曲的封面和真实接触投影。封面直接引用用户原图作为同一套 UV 纹理，保留“新建築”、`SHINKENCHIKU:2024`、`10` 和木构架建筑图像；没有重新生成或改写封面文字。十种画风只调整环境配光，黑白画风采用无彩色印刷表现。杂志在所有画风中保持相同几何、位置和朝向。

杂志透明图层的 CSS 区域统一为 `left:67%; top:63%; width:27.5%; height:21%`。该区域是包含真实阴影的 Blender 原生裁切渲染边界，并非封面自身的矩形边界。杂志制作要求见 [MAGAZINE-BRIEF.md](MAGAZINE-BRIEF.md)。

## 画稿及提示词

所有背景生成与静物清理均使用内置 imagegen，一图一编辑。三维物件由 Blender 建模和渲染。当前背景统一来自 `magazine-backgrounds/`，不含头雕或杂志；这两件物品分别叠加统一三维渲染图层。

| 画风 | 当前背景文件 | 三维渲染文件 ID | 原始提示词 |
| --- | --- | --- | --- |
| 印象派水彩 | `magazine-backgrounds/01-watercolor.png` | `watercolor` | [PROMPTS-painterly.md](PROMPTS-painterly.md) |
| 美式漫画 | `magazine-backgrounds/02-comic.png` | `comic` | [PROMPTS-print.md](PROMPTS-print.md) |
| 朋克拼贴 | `magazine-backgrounds/03-punk.png` | `punk` | [PROMPTS-urban.md](PROMPTS-urban.md) |
| 曼陀罗 | `magazine-backgrounds/04-mandala.png` | `mandala` | [PROMPTS-painterly.md](PROMPTS-painterly.md) |
| 波普艺术 | `magazine-backgrounds/05-pop.png` | `pop` | [PROMPTS-print.md](PROMPTS-print.md) |
| 新未来主义 | `magazine-backgrounds/06-future.png` | `future` | [PROMPTS-urban.md](PROMPTS-urban.md) |
| 文艺复兴手稿 | `magazine-backgrounds/07-renaissance.png` | `renaissance` | [PROMPTS-painterly.md](PROMPTS-painterly.md) |
| 黑白装饰画 | `magazine-backgrounds/08-ink.png` | `ink` | [PROMPTS-urban.md](PROMPTS-urban.md) |
| 街头涂鸦 | `magazine-backgrounds/09-graffiti.png` | `graffiti` | [PROMPTS-urban.md](PROMPTS-urban.md) |
| 胶版印刷 | `magazine-backgrounds/10-offset.png` | `offset` | [PROMPTS-print.md](PROMPTS-print.md) |

托盘及手机清理的完整提示词、来源和输出记录：[01–03](PROMPTS-magazine-clear-a.md)、[04–06](PROMPTS-magazine-clear-b.md)、[07–10](PROMPTS-magazine-clear-c.md)。原始统一构图要求见 [STYLE-BRIEF.md](STYLE-BRIEF.md)。

## 参考实现及许可

交互参考 [EdwinjJ1/personal-website](https://github.com/EdwinjJ1/personal-website) 的 `002/site`，核对版本为 `1e5334ac2efdb7b0bf5b2e10f3e0f465064f900d`。参考全屏场景、物件热点、色点切换、拖动缩放和键盘操作；没有复制原作者的个人内容或图片。源项目使用 WebGL 转场，当前桌面预先解码下一幅场景，在同一帧切换图层与实时显示界面。

相机的覆盖布局、定点缩放和边界约束改编自该仓库；版权及 MIT 许可保存在 `../../dist/licenses/evan-personal-website-MIT.txt`。交互核对记录见 [REFERENCE-INTERACTIONS.md](REFERENCE-INTERACTIONS.md)。

## 验证与版本范围

小蜘蛛现在带有 `BOOM-BOOM` 点击反馈：`desk-boom.js/.css` 提供 900ms 双冲击爆开字、按画风变化的轮廓、字形纹理与碎屑；`desk-boom-audio.js` 本地合成间隔 180ms 的两拍音效。只有激活蜘蛛按钮才播放，画风圆点切换保持安静；底栏喇叭可静音并保存偏好。爆开图层不拦截输入，不等待动画结束才换场景，材质在场景提交帧一起更新。减少动态效果设置下短暂静态显示。浏览器已验证漫画/拼贴、黑白、手机曼陀罗效果、快速双击和静音刷新记忆；共 60 项测试通过。截图见 `../../work/qa/news-photos/boom-punk.jpg`、`boom-ink-live.jpg`、`boom-mobile.jpg`。

2026-10-11：修复画风切换时显示页面滞后。移除原先场景渐变后的 540ms 等待；背景、实体物件、新闻屏、钟面及两个详情页在同一个绘制帧更新。每次请求独立准备离屏图层，过期请求不提交，加载失败保留旧场景。SVG 界面纹理与图片一起预加载、解码；实时新闻/天气组件保持原实例。浏览器对十种画风共 207 次采样未发现材质错配，连续快捷键切换最终停在最后选中的未来画风。记录见 `../../work/qa/news-photos/style-sync-check.json`。项目检查及 54 项既有测试通过。

本次统一头雕与杂志版本已完成实际浏览器验证，结果及对应截图见本文开头的验收记录。

此前的 `sculpture-future.jpg`、`sculpture-detail.jpg`、`sculpture-mobile.jpg`、`sculpture-check.json`、`current-check.json` 和 `clean-desk/manifest.json` 均属于历史版本。它们保留作制作记录，不表示本次版本已完成验证。

当前交付为本地交互桌面。原始 Blender 桌面、基础渲染、旧版模型和此前背景保留为源资料。

## 历史制作记录

- 最早的充电宝及耳机盒清理：[01–05](PROMPTS-clean-a.md)、[06–10](PROMPTS-clean-b.md)。
- 早期实体摆件图像编辑：[painterly](PROMPTS-monitor-painterly.md)、[print](PROMPTS-monitor-print.md)、[urban](PROMPTS-monitor-urban.md)、[future](PROMPTS-monitor-future.md)；要求见 [MONITOR-PROP-BRIEF.md](MONITOR-PROP-BRIEF.md)。
- 早期三维外观融合尝试：[soft](PROMPTS-sculpted-soft.md)、[print](PROMPTS-sculpted-print.md)、[ink](PROMPTS-sculpted-ink.md)、[future](PROMPTS-sculpted-future.md)。
- 为统一物件清除旧头雕：[背景清理](PROMPTS-sculpture-backgrounds.md)、[曼陀罗补充清理](PROMPTS-background-mandala-v2.md)。

旧版 `clean-desk/`、`sculpted-prop/`、`sculpture-backgrounds/`、`sculpture-3d/` 资源及其提示词继续保留；当前展示以统一背景和两套三维物件图层为准。
