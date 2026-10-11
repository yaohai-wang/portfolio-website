# 右侧托盘改为《新建築》2024年10月号

用户明确：删除右侧托盘及手机，只放所提供封面的杂志；十种画风布局与物件统一，只切换画风。蜘蛛头正在统一为 sculpture-3d-v2，同一模型，不应改动其他物件。

采用两个资源层：先用内置 imagegen 仅清理桌面右侧托盘和手机，补回所在位置的桌面纹理/光照；再用真实 Blender 杂志模型及用户提供的封面纹理制作统一物件，每种画风匹配配光。所有背景都不含头雕（头雕是前端统一模型渲染层），也不要自行在清理背景里绘制杂志。

源图列表，相对 dist/assets/desk-universes/：
01 clean-desk/01-watercolor.png
02 clean-desk/02-comic.png
03 sculpture-backgrounds/03-punk.png
04 sculpture-backgrounds/04-mandala.png
05 clean-desk/05-pop.png
06 clean-desk/06-future.png
07 clean-desk/07-renaissance.png
08 sculpture-backgrounds/08-ink.png
09 clean-desk/09-graffiti.png
10 clean-desk/10-offset.png

清理输出：magazine-backgrounds/ 下同名PNG。严格只删右下区域的木托盘及上面的手机，并自然补全光影/材质。不动键盘鼠标、咖啡杯、左侧笔记本、桌架设备、屏幕内容、灯、窗景等。不重新加入充电宝/耳机盒或任何其他物件。

图像编辑用 builtin image_gen，一图一请求，先 view_image；保存完整提示词与来源到 PROMPTS-magazine-clear-{group}.md。失败报告，不循环重试，不用Python编辑图像。

杂志封面原文件：art/desk-study/references/shinkenchiku-2024-10-cover.png。保持封面标题“新建築”、SHINKENCHIKU:2024、10以及木构架建筑图像。用作3D封面UV纹理，不重写字、不替换图。
