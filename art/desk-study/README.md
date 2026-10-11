# 窗边胡桃木桌面 · 第一版场景

根据本轮用户提供的桌面照片建立的独立 Blender 场景。家具尺寸与照片背面不可见的结构为建模估算，不是实测复原。保持照片中的桌面布局、材质和自然光关系，供下一步个人主页场景设计使用。

## 交付

- `yaohai-desk.blend`：可编辑场景，屏幕贴图打包在工程内。
- `renders/desk-wide.png`：1920 × 1200 宽屏构图预览。
- `renders/desk-portrait.png`：1200 × 1600 纵向构图预览。
- `reference.jpg`：用户本轮参考照片，仅用于本地制作。

## 场景结构

1. `01 Furniture`：胡桃木升降桌、桌垫、增高架与支撑。
2. `02 Devices`：主显示器、悬空笔记本、竖屏、屏上长灯、键盘、鼠标和电子钟。
3. `03 Objects`：杯碟、笔记本、托盘、手机及小物件、绿植和椅子。
4. `04 Room and skyline`：落地窗、窗帘、墙面、木地板和远处楼群。
5. `05 Lighting`：窗边冷色日光和局部暖灯。

材质使用程序化木纹与独立金属、布、玻璃等设置；屏幕使用 `make_textures.py` 绘制的原创平面图形。每个组件独立命名，可修改、移动、替换或以后关联网页热点。

## 再生成

已安装的 Blender：`/Users/youkaiou/Applications/Blender-4.5-LTS.app/Contents/MacOS/Blender`。

```sh
python3 make_textures.py
/Users/youkaiou/Applications/Blender-4.5-LTS.app/Contents/MacOS/Blender -b -t 8 --python build_desk.py -- --width 1920 --samples 64
```

纹理脚本需要 Pillow。此电脑的字体路径在 `make_textures.py` 中；跨系统使用时应调整字体路径。Blender 脚本可在 Metal 可用时使用 GPU，否则使用 CPU。

本轮建立场景资产；既有人物主页没有接入此场景，也没有替换内容导航。

## 已检查

工程重新打开检查通过：1471 个对象、1032 个网格、62 个材质，3 张屏幕贴图均已打包，5 个主要分类与活动镜头完整。最终两张预览均由保存的 Blender 工程渲染，已检查主体、遮挡与构图。竖幅检查后补齐了椅子的支柱、五星脚、滚轮和另一侧扶手。具体信息保存于 `scene-info.json`。
