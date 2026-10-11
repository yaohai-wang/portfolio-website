# 传统角色头像：实际制作与验收记录

> **历史资产，已被用户否定（2026-10-11）。** 用户现已允许完全不用三维建模，当前转向精细人物插画与网页合成首页，依据 [PRD 第16节](../../PRD.md)。本页与 `/character-study.html` 保留制作和许可记录，不再作为当前美术方向、正式入口或下一步任务；以下“本轮”“当前”“下一项”均为当时状态。

日期：2026-10-11，Asia/Tokyo。执行依据：[开发计划 v1.3](../../DEVELOPMENT_PLAN.md#15-v13传统人物制作执行计划2026年10月11日)。

**本轮完成了制作工具、可编辑头像工程、表情导出与实际网页核对通路。人物仍未通过本人辨识度和最终美术验收，不是完成的电影角色。** 首页保留原有可运行人物及九项内容；没有把技术检查通过当成更换首页的依据。

## 1. 本轮实际工作

- 从 Blender 官方下载安装 Apple Silicon 版 Blender 4.5.14 LTS，校验官方 SHA-256，实际保存、重开、渲染和输出 GLB。程序位于 `/Users/youkaiou/Applications/Blender-4.5-LTS.app`。
- 首轮自建连续头部与配件小样在实际渲染后被否决：发型、眼睛和口周质量不足。其工程与图像保留在 `art/head-study/`，没有用于替换首页。
- 第二轮采用 Blender Studio **传统制作的 Snow 拓扑**作为明确署名的基础，提取可编辑面部、UV、眼部和原绑定的受控变形，再进行本地比例与材质修改。这不是从照片自动生成三维，也不是从零完成的本人手工雕刻。
- 调整局部鼻翼、下颌和眼型；将下颈与衣领衔接区域分开处理，避免缩颈同时挤压下巴。修复清空材质槽造成的唇色丢失、使用未变形坐标着色，以及网页顶点色与唇色重复相乘的问题。
- 建立左右眨眼、左右微笑、左右注视六个形态键，配合轻转头，输出同一时间线。表情可以暂停、归零并重新播放。
- 头发、镜框、镜片、大衣领口和格纹围巾保留可编辑几何或曲线。修正顶部大拱发束、后脑覆盖缺口及眼部透明层蒙白。网页使用经过合批的网格；离线细发保留在源工程内。
- 新建独立 Three.js 核对页，具有自由旋转、缩放、正面／斜侧／侧面、两套照明、摘镜、播放／暂停及中性复位。默认静止便于比对五官。

## 2. 文件与复现

| 文件 | 实际用途 |
| --- | --- |
| `art/head-study/yaohai-head-study-v2.blend` | 可编辑源工程，含灯光、相机、形态键、动画和来源记录 |
| `dist/assets/character/head-study.glb` | 从同一小样导出的网页三维文件，不是旧程序人物或 Meshy 下载 |
| `dist/character-study.html` | 独立网页核对入口 |
| `art/head-study/front-v2.png`、`three-quarter-v2.png`、`side-v2.png`、`back-v2.png` | 实际网格的多视角 Cycles 渲染 |
| `art/head-study/no-glasses-v2.png`、`blink-v2.png` | 摘镜和眼睑闭合检查 |
| `art/head-study/expression-study-v2.mp4` | 实际网格渲染的 6 秒表情／注视小样，480 × 480，30 fps；技术核对用途，不是电影片头 |
| `art/character/build_snow_study.py` | 实际修形、材质、动画与网页导出脚本 |
| `art/character/export_head_study.py` | 从已编辑的 `.blend` 直接导出，不重新生成五官，不写回源工程 |
| `art/character/snow_head_source.py` | 传统来源拓扑与受控表情提取；不运行源文件嵌入 Python |
| `art/character/head_accessories.py` | 可编辑附件与离线／网页头发几何 |
| `art/character/render_head_views.py`、`render_head_motion.py` | 从已保存工程生成核对静帧和动画的可重复脚本 |
| `scripts/check-head-study.mjs` | 对实际 GLB、动画和构图的独立校验 |

从 `portfolio-web/` 的上一级目录运行：

```sh
/Users/youkaiou/Applications/Blender-4.5-LTS.app/Contents/MacOS/Blender --disable-autoexec -b --python portfolio-web/art/character/build_snow_study.py -- --render front --size 900 --samples 40
```

已有 `portfolio-web/scripts/serve.mjs` 只服务 `dist/`。核对页为 `http://127.0.0.1:4173/character-study.html`，参考照片、源工程和内部文档不会由该服务暴露。

构建脚本会从基础拓扑重新生成小样；后续在 Blender 中精细修形后应另存源工程，并使用 `export_head_study.py --output /绝对路径/新版本.glb` 导出，避免用重建脚本覆盖手工修改。该导出脚本只优化内存中的场景，不保存或改写输入 `.blend`。

当前网页 GLB 为 **13.75 MiB**，首屏全部本地资源合计约 **15.88 MiB**；这仍是制作小样预算，未满足任何已测定的手机加载／GPU 性能门槛。六项形变与中性后归零、继续播放已做实际数据检查，具体 SHA-256 和每项结果在校验报告中记录。

已实际从保存的源工程执行独立导出，产物为 `../../work/qa/head-study-reexport.glb`，并通过同一结构／动画验证（`head-study-reexport-check.json`）。这一验证说明后续可以导出已编辑源工程，而无需重新生成五官。

实际浏览器中操作了正／斜／侧面、摘镜／戴镜、播放／中性复位、两套照明、方向键旋转与 Home 复位。桌面视口为 1280 × 720；手机尺寸为 390 × 844，实际 `scrollWidth=390`，没有横向溢出。截图见 [桌面正面](../../work/qa/head-study-desktop.png)、[桌面侧面](../../work/qa/head-study-desktop-side.png)和[手机尺寸斜侧](../../work/qa/head-study-mobile-390.png)。这不包含真机、触摸手势、帧率、温升或加载时延验收。

## 3. 验收边界

| 维度 | 判定 |
| --- | --- |
| 制作工具／源文件／导出链 | 已实际运行；不是仅编写命令 |
| 传统来源与许可 | Snow 来源与 CC BY 4.0 署名已写入源工程、网页与来源文档 |
| 左右眨眼与微笑 | 已从源绑定烘焙为实际几何变化；不是只创建空形态键 |
| 闭眼 | 已渲染观察到眼睑完整覆盖眼球；多角度组合仍应继续检查 |
| 个人辨识度 | **未通过**。源角色的部分鼻唇、下巴及眼眶关系仍影响观感，需继续精细塑形 |
| 动画电影画风 | **未通过**。发束仍有块状和规律卷束感，眉形、眼神、面部软组织及布料缺少最终精细处理 |
| 网页资源与控制逻辑 | 以最终文件的 [实际检查报告](../../work/qa/head-study-web-check.md) 和 SHA-256 为准；不能代替美术验收 |
| 真实移动设备 GPU、温升与加载性能 | 未测试；手机尺寸的桌面浏览器检查不等同于真机 |
| 全身、九处精细刺绣、最终撕裂跃出表演 | 尚未制作新正式资产；按计划等待头像美术与网页门槛通过 |

这里采用参数控制的局部修形、成熟来源拓扑和附件曲线制作，不能写成已经完成专业角色美术师级的本人雕刻。增加顶点、头发根数或渲染采样均不能替代造型判断。下一项关键工作仍是本人化面部与发型塑形，不是继续增加页面装饰。

## 4. 许可与个人材料

Snow Rig (CC) Blender Foundation | studio.blender.org，CC BY 4.0。来源、原包校验值和修改范围见 [SOURCE.md](../art/vendor/snow/SOURCE.md)。未修改原包或原始 `.blend`，衍生模型保留署名；Three.js MIT 许可独立保留。

本轮未使用 Meshy、未消耗其免费额度、未付费，也未上传真人照片到任何建模服务。内部照片仅用于可见五官比例核对，网页贴图不含真人照片。三语、项目事实、九个内容 ID、邮箱和微信没有被本轮改写。
