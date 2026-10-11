# 3D 头雕环境融合：朋克、黑白、涂鸦

使用模式：内置 image_gen（无 CLI）。每张先 view_image 检查 clean-desk 输入，再独立编辑。保留旧稿，不覆盖原图。

## 03-punk
输入：`dist/assets/desk-universes/clean-desk/03-punk.png`
结果：失败，无新输出；未重试，原文件未修改。
错误：`http 400 Bad Request; image_generation_user_error; moderation_blocked; moderation_stage=output; categories=["other"]`
原始错误消息：Your request was rejected by the safety system. If you believe this is an error, contact us at help.openai.com and include the request ID 6144c208-8494-47e5-956f-b96b074893c8.

### 精确提示词

```text
Use case: precise-object-edit. Edit target: the attached full desk artwork. Replace ONLY the existing small Spider-Man head ornament on the main monitor top with a genuinely volumetric 3D collectible resin head sculpture integrated into this room. Keep the entire desk artwork, framing, objects, screen content and typography unchanged. The head is a miniature object, about 5–6% of image width, centered at x50.5%, its dark short pedestal touching the monitor top near y29.3%, head top near y18.7%. Sculpt actual forehead, temples, cheekbones, projecting nose bridge, jaw and rounded back of skull; turn the head 15–20 degrees toward the viewer's left so a side plane and depth are visible. Red painted resin mask with wrapped and subtly engraved black web lines, raised opaque white eye lenses with thick black rims. Deliberate sculptural light and shade, curved highlights, tiny neck and dark clip pedestal, tight ambient occlusion/contact shadow exactly where its base sits on the monitor, subtle cast shadow. Match the punk mixed-media room's light, magenta and warm reflected colors and slight print grain, while preserving unmistakable solid sculpture depth. It must not look like a flat badge, icon, sticker or floating graphic. Preserve the wooden tray with ONLY the black phone: no power bank or earbud case. No added items, no text changes, no cropping, output one complete scene.
```

## 08-ink
输入：`dist/assets/desk-universes/clean-desk/08-ink.png`
结果：失败，无新输出；未重试，原文件未修改。
错误：`http 400 Bad Request; image_generation_user_error; moderation_blocked; moderation_stage=output; categories=["other"]`
原始错误消息：Your request was rejected by the safety system. If you believe this is an error, contact us at help.openai.com and include the request ID f1bd7060-3175-4ac3-ac4e-f6dbb9fc2f27.

### 精确提示词

```text
Use case: precise-object-edit. Edit target: the attached black-and-white desk artwork. Replace ONLY the existing small Spider-Man head ornament on the main monitor top with a genuinely volumetric miniature collectible sculpture integrated into the room. Preserve the original strictly monochrome black-and-white palette and ink hatching. Keep all framing, desk objects, screen content and typography unchanged. Head is about 5–6% of image width, centered at x50.5%, its dark short pedestal physically touching the monitor top near y29.3%, head top near y18.7%. Sculpt an actual forehead, temples, cheekbones, projecting nose bridge, jaw and rounded back of skull. Turn the head about 18 degrees toward viewer's left so a narrow side plane and skull depth are visible. Gray resin mask with black web lines engraved around its curved form, raised opaque white eye lenses with thick black rims. Clearly model curved form with deep sculptural shading and white highlights using fine ink hatching, a short neck, dark clip pedestal, tight contact shadow and ambient occlusion where the pedestal meets the bezel, and a soft small cast shadow consistent with window light. It must read as a physical three-dimensional sculpture in the scene rather than a flat sticker, medallion, vector icon or UI. Keep the wooden tray with ONLY the black phone: no power bank or earbud case. Do not add other items or colors, do not alter any text or crop. Output one complete scene.
```

## 09-graffiti
输入：`dist/assets/desk-universes/clean-desk/09-graffiti.png`
结果：成功，内置工具输出完整单幅场景。可见侧转、曲面明暗、鼻梁和下颌体积，底座紧贴显示器顶沿。手机及托盘保留，未重新加入充电宝或耳机盒。
内置输出来源：`/Users/youkaiou/.codex/generated_images/01a12924-8184-7f12-8e71-eddfe403c9c4/exec-9fcd48c4-ee14-4c05-9e0f-a790ae0c5d6d.png`
最终项目输出：`dist/assets/desk-universes/sculpted-prop/09-graffiti.png`
目测头雕及底座 bbox：x49.0–53.0%，y21.0–29.7%；建议点击中心 x51.0%、y25.3%，热区宽5.2%、高10.4%。

### 精确提示词

```text
Use case: precise-object-edit. Edit target: the attached graffiti-style desk artwork. Add one small, genuinely three-dimensional Spider-Man collectible head sculpture resting on the top bezel of the main center monitor. Change only this area; preserve the desk environment, all other objects, screen images and exact "yaohai." text, camera angle and framing. Miniature sculpture about 5–6% of image width, center x50.5%, dark short pedestal touching monitor top at y29.3%, head top near y18.7%. Create sculpted forehead, temples, cheekbones, nose bridge, jaw and round rear skull. The head is turned about 18 degrees toward viewer's left, with clearly visible perspective difference between eyes, a visible side plane and convincing solid volume. Red painted resin mask, engraved black web lines wrapping its curves, raised opaque white eye lenses with thick black rims. Rich red midtones and shaded far side, small curved specular highlights, blue-violet environmental reflections matching this room, subtle paint/illustration grain matching the surrounding art. Short neck on a dark physical monitor clip pedestal, tight contact shadow on bezel, occlusion under jaw and base, small soft cast shadow. This is a tiny sculptural desk object, never a flat symbol, sticker, medallion, UI button, glowing outline or floating face. The right wooden tray must still contain ONLY its black phone; retain the successful removal of power bank and earbud case. No other added objects, no typography changes, no crop. Output one complete scene.
```

