# 原生 3D 头雕所用场景底图

使用模式：内置 image_gen。两张输入均先 view_image 检查，每张执行一次精确移除编辑，无重试。此底图用途是在前端添加单独原生 3D 头雕；不是角色生成。

目视验收：两张均成功移除旧头雕、短颈和底座，背景窗框及主显示器顶部边框连续。保留右侧托盘和手机，仍无充电宝/耳机盒，其余桌面布局不变。

## 03-punk

输入：`dist/assets/desk-universes/clean-desk/03-punk.png`
内置工具输出：`/Users/youkaiou/.codex/generated_images/01a12924-8184-7f12-8e71-eddfe403c9c4/exec-0afeb321-3120-4d3e-932a-3c2c704bc1e0.png`
项目文件：`dist/assets/desk-universes/sculpture-backgrounds/03-punk.png`

### 精确提示词

```text
Use case: precise-object-edit. Edit target: this complete punk mixed-media desk artwork. Remove only the small existing head-shaped ornament sitting on the top edge of the central monitor, including its short neck, clip and dark base. Reconstruct the existing wall/window artwork behind that small object and make the main monitor's top bezel continuous. This prepares a clean background for a separately rendered 3D object, so do not add or replace it with any other ornament. Keep every other pixel region visually unchanged: same full composition, camera framing, collage style, desk, lamp, computers, screens, clocks, plant, keyboard, mouse, coffee, notebook and right wooden tray with its single black phone. Keep all existing text exactly unchanged, including "yaohai.". There is still no power bank and no earbud charging case. Output the complete wide scene with only this one ornament removed, without crop or additional items.
```

## 08-ink

输入：`dist/assets/desk-universes/clean-desk/08-ink.png`
内置工具输出：`/Users/youkaiou/.codex/generated_images/01a12924-8184-7f12-8e71-eddfe403c9c4/exec-5dcf3d4f-c7c7-4ed5-ba79-1b06ec7ade4a.png`
项目文件：`dist/assets/desk-universes/sculpture-backgrounds/08-ink.png`

### 精确提示词

```text
Use case: precise-object-edit. Edit target: this complete monochrome ink-drawing desk artwork. Remove only the small existing head-shaped ornament sitting on the top edge of the central monitor, including its short neck, clip and dark base. Reconstruct the existing window/city/building and vertical black frame line behind that small object as appropriate, with the same ink hatching, and restore a continuous main-monitor top bezel. This is a clean scene background for a separately rendered 3D object; leave that space empty, do not add a substitute ornament. Preserve the entire rest of the artwork and its strictly black-and-white palette, framing, desk, devices, screens, clocks, plant, coffee and notebook, and all existing typography including "yaohai.". Keep the right wooden tray with only the phone and no power bank or earbud case. No new objects, no crop. Output one complete wide scene with only that one ornament removed.
```

