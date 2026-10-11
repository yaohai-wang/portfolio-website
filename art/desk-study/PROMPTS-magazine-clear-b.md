# 杂志替换：清理底图 04–06

模式：内置 image_gen；一图一编辑。目标仅删除右下木托盘及手机，杂志和统一头雕由独立 3D 图层提供。

## 04-mandala

来源：`dist/assets/desk-universes/sculpture-backgrounds/04-mandala.png`

输出目标：`dist/assets/desk-universes/magazine-backgrounds/04-mandala.png`

完整提示词：

```text
Use case: precise-object-edit.
Edit target: the attached full landscape desk illustration (warm golden yellow and teal mandala-patterned ink-and-paint).
Primary request: Remove ONLY the wooden rectangular tray and the smartphone resting inside it, both located on the lower-right area of the desktop. Completely remove their outlines, raised edges, contents and cast/contact shadows. Naturally reconstruct the exposed flat desktop surface in their former footprint, matching the existing desk material, decorative surface texture, perspective and surrounding illumination.
Strict invariants: preserve the exact full original composition and original 1586 x 992 dimensions. Keep every other object, its position, shape and size unchanged: the left laptop, center monitor with exact "yaohai." content, right tablet clock, lamp and arm, plant, wall shelves and flip clock, window and city, riser and devices, central digital clock, keyboard, mouse and desk mat, left notebook, coffee cup and saucer, table edge and legs. Preserve all existing lighting and all text.
The result must be the same full scene with only the lower-right tray and phone removed, leaving clear empty desktop there. Do not add a magazine, book, sculpture, head, character, logo, UI, power bank, earbuds or any new object. Do not crop, zoom, reframe, restyle, or change the colors of the rest of the image.
```

状态：成功；内置输出 `/Users/youkaiou/.codex/generated_images/01a1294c-ab27-7a10-9c6d-1894c73be32b/exec-91a173a7-08c6-491e-8472-019098c32153.png`，已原样复制到输出目标。目视核查：右侧木托盘与手机均删除，补回连续的橙黄色纹样桌面，无新物件，其他主体布局保持。

## 05-pop

来源：`dist/assets/desk-universes/clean-desk/05-pop.png`

输出目标：`dist/assets/desk-universes/magazine-backgrounds/05-pop.png`

完整提示词：

```text
Use case: precise-object-edit.
Edit target: the attached full landscape desk illustration (vivid CMYK pop art with halftone dots, bold outlines).
Primary request: Remove ONLY the wooden rectangular tray and the smartphone resting inside it, both located on the lower-right area of the desktop. Completely remove their outlines, raised edges, contents and cast/contact shadows. Naturally reconstruct the exposed flat desktop surface in their former footprint, matching the existing desk material, decorative surface texture, perspective and surrounding illumination.
Strict invariants: preserve the exact full original composition and original 1586 x 992 dimensions. Keep every other object, its position, shape and size unchanged: the left laptop, center monitor with exact "yaohai." content, right tablet clock, lamp and arm, plant, wall shelves and flip clock, window and city, riser and devices, central digital clock, keyboard, mouse and desk mat, left notebook, coffee cup and saucer, table edge and legs. Preserve all existing lighting and all text.
The result must be the same full scene with only the lower-right tray and phone removed, leaving clear empty desktop there. Do not add a magazine, book, sculpture, head, character, logo, UI, power bank, earbuds or any new object. Do not crop, zoom, reframe, restyle, or change the colors of the rest of the image.
```

状态：成功；内置输出 `/Users/youkaiou/.codex/generated_images/01a1294c-ab27-7a10-9c6d-1894c73be32b/exec-f426c663-d333-4697-a16c-7da0fc758d64.png`，已原样复制到输出目标。目视核查：右侧木托盘与手机均删除，补回橙黄网点桌面，无新物件，其他主体布局保持。

## 06-future

来源：`dist/assets/desk-universes/clean-desk/06-future.png`

输出目标：`dist/assets/desk-universes/magazine-backgrounds/06-future.png`

完整提示词：

```text
Use case: precise-object-edit.
Edit target: the attached full landscape desk illustration (neon future city with cyan and magenta reflections).
Primary request: Remove ONLY the wooden rectangular tray and the smartphone resting inside it, both located on the lower-right area of the desktop. Completely remove their outlines, raised edges, contents and cast/contact shadows. Naturally reconstruct the exposed flat desktop surface in their former footprint, matching the existing desk material, decorative surface texture, perspective and surrounding illumination.
Strict invariants: preserve the exact full original composition and original 1586 x 992 dimensions. Keep every other object, its position, shape and size unchanged: the left laptop, center monitor with exact "yaohai." content, right tablet clock, lamp and arm, plant, wall shelves and flip clock, window and city, riser and devices, central digital clock, keyboard, mouse and desk mat, left notebook, coffee cup and saucer, table edge and legs. Preserve all existing lighting and all text.
The result must be the same full scene with only the lower-right tray and phone removed, leaving clear empty desktop there. Do not add a magazine, book, sculpture, head, character, logo, UI, power bank, earbuds or any new object. Do not crop, zoom, reframe, restyle, or change the colors of the rest of the image.
```

状态：成功；内置输出 `/Users/youkaiou/.codex/generated_images/01a1294c-ab27-7a10-9c6d-1894c73be32b/exec-489eecd4-c2f7-4afc-af26-7e9f657b5f47.png`，已原样复制到输出目标。目视核查：右侧木托盘与手机均删除，补回连续桌面及红蓝环境反射，无新物件，其他主体布局保持。

## 文件核验

04、05、06 三张均为 1586 × 992 PNG，Pillow 只读 verify() 通过，未进行任何二次图像编辑。生成结果均逐张目视核查；保留原始源图，输出为新背景目录。
