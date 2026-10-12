# KAI WANG — Multiverse UI Design System

> 更新于 2026-10-12 · 同一模型布局、五套完整场景美术与对应 UI、一份共享内容。用户否定首版粗描边和突兀贴图后，本轮只修订场景美术，现有 UI/UX 完全冻结。当前修订见 MODULE_STATUS.md 第11节；第7–10节为前序实施证据。原十套界面保持退役，未推送或部署。

## 1. 范围与现状

现有网站只保留五种完整美术主题：Comic、Cyberpunk、Pixel、Blueprint、Retro Computer。用户最新明确要求所有室内物件、家具、墙面与窗外城市一起变换风格。固定的是模型几何、摆放、相机投影与交互位置；场景材质和窗景画风不再固定。同一份内容和业务状态由各主题共用。不新增未经确认的个人经历、项目页面或服务接口，不替换技术栈，不部署。

原十套资源已从 `dist/assets/desk-universes/` 迁到 `archive/legacy-desk-universes/`，原样式源码及装饰素材存于 `archive/legacy-desk-ui/`。原水彩图和修补图保存在 `dist/assets/desk-current/`；新的五套室内与窗景分别位于 `dist/assets/desk-themes/scenes/`、`windows/`。五张 BOOM 装饰纹理位于 `dist/assets/ui-boom/`。构建会拒绝旧目录和旧资源引用，禁止它们悄悄重新进入发布包。

实际技术栈是原生 HTML、CSS、JavaScript ES Modules；`dist/` 是可编辑源，不能当作构建产物删除。没有 React、Vue、TypeScript 或外部动画库。桌面是 Blender 完整场景预渲染图与 DOM 投影热点，`desk-camera.js` 控制网页视口；不是实时 Three.js 房间。保留的旧人物验收页才使用本地 three.js r180。

现有可复用基础：

- `desk-interactions.js`：物件入口、同级面板、返回、Esc、焦点恢复、移动端聚焦。
- `desk-materials.css` / `desk-lettering.css`：已清除旧十风格分支，保留共享表面与排版；外观来自根节点 UI tokens。
- 聊天、新闻、天气、相册的独立 JS：各自管理数据、请求、缓存、上传和关闭生命周期。
- `app.js` / `content.js`：人物页九个内容项、三语、分组、联系和阅读状态。
- 原生 `<dialog>`、现有 CSS 动画、Web Audio 和减少动态支持。

## 2. 历史基线问题（改造前，非当前待办）

| 当前实现 | 对新需求的影响 | 建议处理 |
| --- | --- | --- |
| `desk-universes.js` 的十项 registry 同时包含场景图片和 UI 信息；`select()` 替换场景节点，`updateInterface()` 改弹窗样式 | 不能直接用它实现纯 UI 切换 | 新 UI Provider 不引用场景加载器 |
| 以 URL hash 选画风，默认 watercolor；没有 `selectedUniverse` | 缺少五主题记忆和首屏恢复 | 独立 UI 存储、有效值校验、Comic 默认值 |
| `desk-interactions.css` 在 `data-panel-open` 时隐藏整个 `.controls` | 打开面板后无法操作底部主题选择器 | 新选择器在面板打开时仍有可操作位置 |
| 帮助、照片大图、人物页是固定风格 | 主题覆盖不完整 | 根节点 tokens + 分批组件适配 |
| `desk-materials.css`、`desk-lettering.css`、业务 CSS 存在十画风高优先级覆盖 | 仅更换颜色不能去除旧边框、字体和装饰 | 有范围的适配层，逐步移除 UI 对旧 `data-style` 的依赖 |
| 主题按钮为 29×32 px，手机为 29×36 px；各模块按钮状态各自实现 | 触屏目标及六态反馈不一致 | 统一交互契约与至少 44×44 px 的可操作区域 |

以上为代码审查结论。手机软键盘、短视口和真实浏览器焦点表现需后续实测，不能由代码审查宣布通过。

## 3. 五主题视觉规范

注册表是颜色和语义 tokens 的唯一来源。正文、辅助文字与主色在两种表面上的对比度已加入至少 4.5:1 的自动检查；Comic 主操作使用深红 #BD2636，选择器红色仍为 #D93A42。视觉与响应式验收见 MODULE_STATUS.md 第8节。选中状态同时通过双环、底部标记和 aria-pressed 表示。

| ID / 存储值 | 主题 / 选择器色 | 建议基础色 | 形状、层次和装饰 |
| --- | --- | --- | --- |
| EARTH-001 / `comic` | Comic World / 红 | 纸张 `#FFF4D6`，墨色 `#17171C`，黄 `#FFD43B`，红 `#D93A42`，蓝 `#355FD1` | 3 px 黑边、4–6 px 硬阴影、分镜卡片、少量半色调贴纸、实体按压 |
| EARTH-002 / `cyberpunk` | Cyberpunk World / 蓝 | 背景 `#0D1026`，面板 `#191731`，文字 `#EAFBFF`，青 `#50E8F3`，粉 `#FF69C8` | HUD 角标、切角面板、细霓虹边、局部微光与扫描线；正文不发光 |
| EARTH-003 / `pixel` | Pixel World / 绿 | 背景 `#152B28`，面板 `#F6EACB`，墨色 `#18382F`，绿 `#64C78D` | 阶梯边缘、像素硬阴影、RPG 标题栏、离散按压；正文保持正常字形 |
| EARTH-004 / `blueprint` | Blueprint World / 黄 | 背景 `#102D51`，面板 `#153C67`，文字 `#F1F8FF`，辅线 `#79D2ED`，黄 `#F4D44D` | 细线双框、图签栏、低对比网格、抽象节点；不编造尺寸或结构计算值 |
| EARTH-005 / `retro` | Retro Computer World / 紫 | 背景 `#334C50`，窗口 `#D7D8CF`，文字 `#20262B`，标题栏 `#58498F` | 旧系统标题栏、凸起/凹陷机械边、菜单分隔、局部 CRT 纹理 |

### 字体与阅读

- 正文复用本地系统中文/日文/拉丁字体栈，常规阅读字号目标 16 px、行高约 1.6；辅助文字需在实际设备验证，不把长文像素化。
- Comic 标题可复用 `Impact` / `Arial Black` 及中文粗体回退；Cyberpunk、Blueprint、Retro 用可读的系统等宽标题，主题之间通过结构和字距进一步区分。
- Pixel 的像素感先由边框、图标和短标签实现；如后续引入字体，单独确认许可与体积，本阶段不下载字体。
- 三语内容保持原值。标题换字体导致换行时调整容器，不全局缩小正文迁就布局。

## 4. 架构与状态边界

```text
Theme Registry（唯一主题 ID、元信息、tokens 与变体配置）
        ↓
首屏 Bootstrap（读取 selectedUniverse → 校验 → 安全回退）
        ↓
Theme Provider（单例 getTheme / setTheme / subscribe）
        ├── html[data-ui-theme] + 全局 CSS variables
        ├── 共享五按钮 Switcher / 当前 EARTH ID
        ├── 可取消的 UI Transition
        └── 场景订阅器 → 同主题室内 render + 窗景，成对解码后显示
                    ↓
         共享组件 + 各模块视觉适配层

现有业务状态 / API / 照片存储 / 模型几何与相机：独立保留
```

这里的 Provider 是原生 JavaScript 单例服务，不引入 React。

建议 registry 配置概念：`themeId`、`universeId`、`themeName`、`displayName`、`swatch`、`colors`、`typography`、`borders`、`shadows`、`spacing`、`radii`、`buttonStyle`、`cardStyle`、`modalStyle`、`inputStyle`、`navigationStyle`、`animationStyle`。主题值只维护一份；CSS 组件消费语义变量，不为业务模块复制注册表。

### 持久化与首次绘制

- 唯一新存储键为 `selectedUniverse`，值为 `comic | cyberpunk | pixel | blueprint | retro`，默认 `comic`。
- 保留 `yaohai-locale`、`yaohai-motion`、`desk-boom-muted` 和相册数据库。
- 在主题样式绘制前执行小型同步 bootstrap，注册表与 bootstrap 共用有效 ID 来源；不得先启动旧场景切换来恢复 UI。
- 第一阶段可将轻量注册表作为 head 的普通脚本先执行，后续 Provider 仍用 ESM；避免维护另一份 bootstrap 白名单。实现时限制只暴露冻结的 registry，业务代码统一通过 Provider 修改状态。
- 缺少存储、损坏值、禁用存储或写入失败均安全回退/保持当前页可用；不把存储异常变成阻断页面的错误。
- 同页切换不导航、不刷新、不写业务路由 hash。旧场景 hash 的兼容策略单独留在场景初始化边界。

### Provider 必须遵守的约束

`setTheme()` 更新根属性、tokens、主题标签、偏好，并通知订阅器。UI 过渡与场景资源加载是独立订阅器，Provider 本身不访问场景 DOM。不得调用：

- 旧十画风 `select()` / `load()` 或克隆/替换场景节点；新场景订阅器只在固定的两个图片节点上更新成对资源。
- 业务模块的 `open()`、`close()`、`render()` 或初始化函数。
- `camera.focus()`、`restore()`、`reset()`，以及模型/视口布局修改。
- 新闻天气刷新、聊天请求、上传或任何网络数据操作。

这样可以保留已打开面板、草稿、聊天流、新闻分类、滚动、照片选择和网页缩放。主题影响字体尺寸时，应检查布局变化对滚动位置的影响，不通过重建 DOM 来恢复状态。

### 五种整体美术的联动（最新确认）

用户可选主题只有五种。蜘蛛侠保留物件热点、点击和静音/音效交互，每点击一次进入下一整体风格；底部五按钮可直接选择。所有入口共用 Provider，同时驱动 UI、整间室内与窗外画面。旧十套场景和窗景仍保存在发布目录外的 archive 中，不重启旧十画风系统。

`desk-scene-themes.js` 明确映射五组室内与窗景 URL。切换时隐藏旧画面，待新的一组图片都解码完成再显示；缓存资源、后台预加载、递增请求版本防止快速点击导致旧主题覆盖新主题。失败显示重试入口，并允许选择其他主题，不显示混搭的半组资源。两个图片节点、窗口 alpha 遮罩、投影热点与相机不重建。旧 hash 保留为无副作用书签，主题通过 selectedUniverse 恢复，不改 URL。

这项整体美术范围来自用户最新澄清，覆盖此前“固定水彩窗景、只切 UI”的外观约束。

## 5. Tokens 与组件契约

统一前缀 `--ui-*`，场景坐标、相机变换不得成为主题变量。

| 类别 | 建议变量 |
| --- | --- |
| 语义颜色 | `--ui-bg`、`--ui-surface`、`--ui-surface-raised`、`--ui-text`、`--ui-muted`、`--ui-primary`、`--ui-secondary`、`--ui-accent`、`--ui-border-color`、`--ui-focus`、`--ui-danger` |
| 字体 | `--ui-font-body`、`--ui-font-title`、`--ui-font-label`、`--ui-text-sm`、`--ui-text-base`、`--ui-title-size`、`--ui-line-height` |
| 边框与层次 | `--ui-border-width`、`--ui-radius-control`、`--ui-radius-panel`、`--ui-shadow-control`、`--ui-shadow-panel` |
| 间距与触屏 | `--ui-space-1` 至 `--ui-space-6`、`--ui-control-min-size`、`--ui-panel-padding` |
| 层级 | `--ui-z-nav`、`--ui-z-panel`、`--ui-z-popover`、`--ui-z-feedback`；真正 modal 仍遵守浏览器 top layer |
| 动态 | `--ui-duration-fast`、`--ui-duration-normal`、`--ui-duration-universe`、`--ui-ease` |

旧 `--dm-*`、`--dn-*`、`--dw-*`、`--dc-*` 通过局部 adapter 映射到新变量，再分批清理旧风格覆盖。不要对所有 `button` 无差别加实体背景，避免污染透明物件热点和场景内入口。

### 当前值得统一的组件

| 共享视觉组件 | 复用对象 |
| --- | --- |
| Button / IconButton | 顶部入口、返回、刷新、发送/停止、关闭、照片增删、静音、语言与联系操作 |
| Tabs / Navigation / Tooltip | 新闻分类、人物分组、三语导航、物件提示、主题选择器 |
| Panel / Card / ContentSection | 四个桌面面板、新闻条目、相册卡片、人物资料及项目内容 |
| Dialog | 帮助、照片大图、人物详情；区别非模态桌面面板 |
| Input / Textarea / Upload control | 聊天编辑器、照片添加入口；保留原生输入与校验 |
| Loading / Empty / Error / Alert / Toast | 流式状态、数据刷新、缓存提示、空相册、上传错误、删除撤销、联系复制反馈 |
| ChatWindow / MessageBubble | 原有聊天视图和消息状态，不复制请求逻辑 |

当前没有业务需要的 Breadcrumb、Pagination、Checkbox、Radio、Slider 等不为凑清单而创建；静音是现有 toggle button，不必强换成新的 Switch 控件。

### 六种按钮状态

- Default：实际 `<button>` 或导航 `<a>`，名称、操作及角色明确。
- Hover：有对应主题边框/阴影反馈，同时提供 focus；触屏不依赖悬停信息。
- Active：Comic/Pixel/Retro 的压下层次、Cyberpunk/Blueprint 的边线反馈，避免位移影响布局。
- Focus：清晰 `:focus-visible`，不只改变颜色，不清除 outline 后不补替代物。
- Disabled：真实 `disabled` 或有明确行为的 `aria-disabled`，视觉减弱但文字可辨。
- Loading：`aria-busy` + 稳定宽度和操作说明，由原业务 busy 状态驱动；保留现有停止生成能力。

按钮样式是共享契约，事件与请求继续由原模块负责。UI 装饰使用 CSS / 原生 SVG，不能把文字和按钮烘焙成整张图片。

### 面板与模态

四个桌面内容窗当前是 `dialog.show()` 的同级非模态面板，继续允许访问桌面和其他入口，不误加全局焦点锁。帮助/照片大图使用 `showModal()`，保留原生 Esc 与焦点行为；人物详情继续保留现有 modal/inert 管理。

UI 换主题不关闭任意一层窗口，不调用关闭回调（聊天关闭会中断请求）。根 tokens 覆盖 body 下附加的窗口。真正 modal 打开时，页面外部切换器会因原生 inert 不可操作：如要求当场选主题，在该 modal 内复用同一个 Switcher 组件/Provider，不绕开焦点约束、不复制主题逻辑。

### 五按钮 Switcher

2026-10-12 用户已选择底部常驻方案：五个彩色圆形实体按钮固定在屏幕底部横排，有当前 EARTH ID、名称、非颜色选中标志和焦点轮廓。聊天、新闻、天气和相册面板打开时为其预留空间，不隐藏选择器、不移入面板顶部。鼠标悬停与键盘焦点显示名称，触屏可直接选择。移动端保留五项并考虑 safe area 和面板；可见圆形不小于合理尺寸，实际点按区至少 44×44 px。

复用原生按钮的 Enter/Space；方向键与 Home/End 仅在选择器内处理，不再劫持输入框或整个页面的方向键。是否保留数字快捷键可兼容为 1–5，帮助文案同步更新，不能保留“1–9/0 十主题”的说明。

## 6. 过渡与性能

2026-10-12 用户已选择 A：漫画感明显的 Glitch，总时长约 600 ms，使用 RGB 错位、短暂断层和少量色块，接近参考的故障语言。主题状态同步提交，UI 装饰在约 600 ms 内失真并恢复；没有延迟提交或旧状态回写。使用少量 UI 装饰层的 transform/opacity 与静态 scanline；不复制业务 DOM，不对整页/场景持续应用 blur/filter，不闪白。

快速重复选择采用最后一次选择生效，清理前次定时器和动画，防止旧主题回写。过渡层 `pointer-events:none`、`aria-hidden=true`，不挡住输入。`prefers-reduced-motion` 或人物页已有减少动态偏好生效时直接切换或短淡入，不播放错位闪烁。

不增加大型依赖或生成 UI 位图。复用现有音效管理器，避免一次点击叠加两次音效；Glitch 不以声音作为唯一反馈。

## 7. 第一阶段文件与后续接入

以下第一阶段文件已落地；后续阶段另外新增 components.css、theme-switcher.js/.css、theme-transition.js/.css、profile-theme.js 和 theme-studies.css，统一接入既有界面。

| 操作 | 路径 | 第一阶段责任 |
| --- | --- | --- |
| 新增 | `dist/ui/theme-registry.js` | 五主题唯一配置与有效 ID |
| 新增 | `dist/ui/theme-bootstrap.js` | 首屏恢复、校验与安全回退 |
| 新增 | `dist/ui/theme-provider.js` | 统一主题状态 API 与订阅；不导入场景/API模块 |
| 新增 | `dist/ui/theme-tokens.css` | 语义变量、基础排版和主题变体入口 |
| 小范围接线 | `dist/desk-universes.html`、`dist/index.html` | 挂载基础资源，保留所有原 DOM ID 和事件入口 |
| 新增 | `tests/ui-theme.test.mjs` | 五主题、存储恢复/失败、无副作用、快速切换等契约测试 |
| 更新 | 本文、`MODULE_STATUS.md` | 如实记录实际接入程度与验证 |

第一阶段不开发整站五套最终视觉，不重写 `app.js` / 聊天与数据业务，不接入新产品。Comic 组件实装进入 Phase 2；全局选择器与旧入口切换进入 Phase 4。

实际后续阶段触点包括 `dist/ui/components.css`、`theme-switcher.js`、`theme-transition.js/.css` 和局部 adapters，以及 `desk-universes.js/.css`、`desk-interactions.css`、`desk-materials.css`、`desk-lettering.css`、现有各模块 CSS、人物页 UI 样式。业务 JS 仅在添加必要语义/组件标记时作小改，不变更数据路径。

## 8. 实施顺序与验收

| 阶段 | 交付与验收边界 |
| --- | --- |
| Phase 0 | 检查、保护基线、本文与模块状态；完成后等确认 |
| Phase 1 | 主题基础、持久化、测试；场景/业务无副作用 |
| Phase 2 | Comic 的按钮、面板、导航、输入、反馈组件样例与实际模块接入 |
| Phase 3 | Cyberpunk 独立结构/边框/装饰变体，内容与状态一致 |
| Phase 4 | 五按钮共享控制器；先完成 Comic/Cyberpunk 完整切换；未完成主题不伪装成已验收 |
| Phase 5 | 600 ms Glitch、重复点击、动态减少与性能检查 |
| Phase 6 | Pixel、Blueprint、Retro 的完整变体 |
| Phase 7 | 桌面、帮助、大图、人物页和保留入口的 UI 覆盖审计，清理旧主题控制耦合 |
| Phase 8 | 功能、状态、键盘、桌面/平板/手机、构建与资产保护验证 |
| Phase 9 | 更新文档及完成/待办清单；等待用户另行批准发布 |

主题验收除截图外，必须核对实际按钮事件、存储失败回退、首次绘制、开放面板中的切换、输入/选区/滚动、连续 SSE、照片查看/撤销、API 调用次数、快捷键与减少动态。320/390/768/1280 px 等视口检查不能代替真实软键盘验证。长文检查对比度和可读性。

场景保护验收：主题切换必须同时改变 `scene-image` 与窗景 URL/像素，且与 UI 的 themeId 一致。DOM 节点、热点坐标、视口 transform、布局数据和原模型文件不因主题改变。用户主动操作场景的原有缩放/聚焦继续正常。不能沿用上一阶段“场景像素/URL恒定”的断言。

最新模型已经导出为 1600×1000 的完整场景图，并同步 desk-layout.js 的相机、蜘蛛侠、屏幕与小闹钟投影。导出仅在内存设定分辨率/采样，模型文件不保存、不改几何/材质/灯光/相机。独立 window-alpha.png 使用同一相机的遮挡投影，旧 mask 和十套资源保持原字节。

历史阶段曾按用户授权保留水彩窗景并局部修补旧电脑。最新授权将其扩展为五套窗景：新图只含城市和天空，避免把旧室内物件烘焙进窗外；通过原有精确相机 mask 显示。原水彩图及局部修补文件继续保留，不覆盖原件。

## 9. 未来扩展

新增第六主题时增加 registry 配置和对应视觉 variant，复用 Provider、Switcher、持久化和全部业务组件，并加入主题完整性/可访问性检查。当前只注册五项，不预建第六主题，不复制整个网站。

## 10. 用户提供的 UI 参考（已收到）

四张原始参考已保存在 `docs/references/multiverse-ui/`，不进入 `dist/` 或发布资源。只作为视觉依据，不把完整截图当网站背景/组件贴图，也不采用截图中的人物资料、品牌、Logo 和项目内容。截图上的“10个宇宙”属于参考页面内容，当前需求仍是五个 UI 主题。

| 参考 | 可复用的视觉原则 | 本项目落点 |
| --- | --- | --- |
| [图1：桌面与音乐面板](docs/references/multiverse-ui/01-comic-desk-player.jpg) | 场景与纸张窗口共存；矩形实体导航、错位阴影；底部色球置于有边框的浅色底座，选中项双环放大 | Comic 整体布局、顶部工具栏、五主题选择器；面板打开时保留选择器可见 |
| [图2：控件近景](docs/references/multiverse-ui/02-player-controls-detail.jpg) | 米白/淡紫面板、深紫近黑边线、硬阴影、粉色圆形主按钮、方形辅助按钮；图形与文字有明显层级 | Button/IconButton、主次操作、面板分区；播放器进度/音量控件只作将来音乐模块参考，当前不新增播放器或滑条 |
| [图3：介绍信息窗](docs/references/multiverse-ui/03-information-panel.jpg) | 大标题、短副标题、易读正文、水平分隔线；窄黑框纸张窗与独立返回标签；画面有重点但边框不过度堆叠 | 现有人物信息、项目正文、新闻和聊天面板；复用当前真实内容，不新增参考人物的经历 |
| [图4：故障效果](docs/references/multiverse-ui/04-glitch-reference.jpg) | RGB边缘分离、水平断层、红色色块与细纹理构成短暂失真语言 | 少量 UI 装饰层和标签过渡；不对保留的场景图加全屏滤镜或改变模型材质 |

补充到 Comic 的具体方向：奶油白正文面板、近黑轮廓、紫黑侧边硬阴影、彩色操作焦点。主体文字保留清晰排版，倾斜/描边用于短标题和标签，避免整段正文失真。五按钮的红/蓝/绿/黄/紫顺序遵循用户文字要求，不照搬参考中的十个色球。

这些截图主要证明漫画信息窗口与切换器的视觉方向，并未提供其余四主题的完整样例；Cyberpunk、Pixel、Blueprint、Retro 继续以第3节文字规范设计。静态 Glitch 图不能证明动画时长和运行性能；600ms与减少动态策略来自用户需求，实施后需实际验证。


## 11. 实现入口与扩展约束

- head 同步加载 `theme-registry.js → theme-bootstrap.js`；之后是 tokens/组件 CSS 和页面 ESM。
- ESM 从 `theme-provider.js` 使用 `getTheme()`、`setTheme(id)`、`cycle(step)`、`subscribe(listener)`，不要建立第二个主题状态。
- `theme-switcher.js` 同时提供页面底部和原生 modal 内的镜像视图。镜像位于相同屏幕位置，解决 top layer 导致外部控件 inert 的问题；不搬进标题栏。
- `components.css` 只适配真实 UI；`theme-studies.css` 仅为保留的检查工具控件提供 tokens，原画/canvas/动画模块不变。
- 各业务模块继续拥有状态和生命周期；新增页面只挂载共享 Provider/选择器与相应组件，不重新初始化聊天、天气、新闻或相册。
- UI 主题值为 Comic、Cyberpunk、Pixel、Blueprint、Retro，旧 data-style 属性、模块 setStyle 接口和十画风高优先级选择器已移除；只有根 data-ui-theme 控制主题。


## 12. 完整模块视觉与旧系统退役（2026-10-12）

五套视觉共用同一业务 DOM，不复制五套聊天/新闻/天气/相册逻辑。CSS 将面板标题、工具区、正文卡片、输入区、照片框、加载/错误/空状态和帮助窗口一起覆盖。内容尺寸尽量一致，减少切换后的阅读位置跳动；主题差异通过分区、表面纹理、标题形态、消息气泡、卡片与控件表现。

| 主题 | 模块内的表现 |
| --- | --- |
| Comic | 奶油纸、网点标题、红色动作、漫画气泡、硬阴影卡片、纸质照片框 |
| Cyberpunk | 深色 HUD、青/粉分区线、切角输入与内容框、终端式信息层级 |
| Pixel | RPG 日志式绿色标题栏、阶梯边框、方格状态卡、物品栏照片格 |
| Blueprint | 蓝图网格、线框正文、索引式分区、图纸相框与标注层级 |
| Retro Computer | 灰色系统窗口、紫色标题栏、立体按钮、凹槽输入与列表框 |

`desk-boom.js` 只含五主题轮廓，通过 setTheme 接收 ThemeProvider 结果；其五张 SVG 装饰保留原像素/向量内容，仅迁移并按现主题命名。`desk-chat.js` 和 `desk-interactions.js` 已移除旧外观 setter/复制属性，业务状态和生命周期不变。

共享基础仍在 desk-materials.css / desk-lettering.css 和各模块 CSS；它们不再定义旧主题，也不再引用旧纹理。theme-registry / provider / tokens / components 是唯一主题体系。页面名称 desk-universes.html 和旧书签保持兼容，人物/动画检查入口未删除。

旧资源恢复清单见 `archive/LEGACY-DESK-UNIVERSES.md`、`archive/legacy-desk-ui/README.md`。历史渲染脚本只将新输出写到单独 archive/legacy-desk-universes-generated 目录，避免覆盖归档原件或让旧资产重新进入 dist。

## 13. 全场景插画规范（以用户提供的视频为准）

用户明确选择更扁平的漫画色块、简化体积和清楚的细墨线，并进一步提供旧版视频，认可其中的家具、房间和窗景设计。视频对应 `archive/legacy-desk-universes/kai-backgrounds/` 整景插画家族。美术目标是按材质绘制的木纹、排线、分色和局部印刷纹理；手机、显示器、新闻、看板、书皮也属于同一画面媒介。PBR 调光稿及程序化粗线/网格稿保留为诊断记录，不作为最终画风。

当前原始模型 `art/desk-study/desk-unified.blend` 与中性整景 `dist/assets/desk-current/scene.png` 是构图和道具的唯一输入。旧视频只提供画法，不恢复旧笔记本、银色设备、托盘、上层翻页钟或十主题。保持目前的看板、手机、建筑玩具、耳机、半收进架下的键盘、拉面、可乐、相机和 Switch 排列。

### 美术与 UI 的边界

67个 UI/UX、业务、内容与投影文件全部冻结，基线为 `work/qa/full-scene-refinement/uiux-frozen.json`。五个主题 ID、配色 tokens、按钮、文字、版式、布局、点击区域、业务状态和切换方式均不修改。插画色板匹配这些既有主题：

| 主题 | 整景画法与窗外 |
| --- | --- |
| Comic | 采用旧视频的红橙墨线木纹、浓蓝城市、深靛阴影与红墙；少量细网点，避免粗荧光描边 |
| Cyberpunk | 深靛青粉的未来城市和完整室内插画；清楚的平涂明暗、局部色光与绘画笔触 |
| Pixel | 森林绿、奶油、焦糖木色的像素插画；家具、屏幕、窗外均用一致的色块与点阵 |
| Blueprint | 深蓝建筑蓝晒插画，淡青细线、排线和少量暖黄；实体有完整色块，不满铺线框网格 |
| Retro Computer | 米灰、紫色、灰青的复古电脑杂志插画，克制的抖动纹理和细墨线；室外同一印刷媒介 |

### 制作与精度说明

Comic 已由当前中性模型整景生成，并得到用户明确认可。后续四主题使用原生 `image_gen`，各自独立以这张已认可 Comic 为构图输入，避免链式衍生导致构图漂移。Comic 成品字节保持原样。原模型和原贴图保留字节不变；原始材质程序与历次诊断稿可恢复。完整提示词、参考图角色、生成来源、输出哈希及受阻状态保存在 `art/desk-study/PROMPTS-five-illustrated.json`。

这是以模型为构图依据的整景插画。输入模型哈希不等于生成图的几何证明：图像可能有细小轮廓、笔触或微小字形差异，不能声称每个像素或全部小字严格相同。验收分别检查源文件完整性、可见物件与构图、冻结热点覆盖和实际点击行为。界面文本/业务内容未改；物件画面保留原主题、布局和身份，原始高精度内容文件仍完整保留。

### 接入既有页面

每个主题的同一张完整 PNG 分别放入既有 scene/window 资源槽。两份内容字节相同，原遮罩叠加的是相同像素，因此窗外与室内笔触连续，且无需修改当前 DOM、CSS、JS 或点击布局。五主题的完整画幅是1600×1000逻辑坐标；文件真实尺寸以资源清单为准。Pixel 已由用户要求重做后成功生成完整像素插画；当前文件为1586×992，使用原有 pixelated 显示规则。旧版400×250 Blender 室内图和独立窗景已备份，不再用于当前页面。

原有加载器继续原子切换两份图片、缓存/预载资源、处理解码失败和重试，保留同一套 Provider、五按钮、蜘蛛切换、主题持久化与 UI 过渡。新图只在整景、局部、各主题面板、热点、快速切换以及本地构建核验后采纳。发布前资产记录位于 `dist/assets/desk-themes/scenes/manifest.json` 和 `work/qa/full-scene-refinement/windows/final-window-manifest.json`。

**当前交付状态：** 用户明确要求重做 Pixel、Retro 后，两版已成功生成并接入，五主题现均为1586×992完整整景插画。Comic、Cyberpunk、Blueprint 保持上一轮字节不变；Pixel 采用绿金色像素环境，Retro 采用米灰、紫青印刷插画。早前拦截记录保留作历史，已不构成当前阻塞。当前 Pages 本地构建109文件 / 80.0 MiB；没有上线。
