# 二维动作补画记录

2026-10-11。使用内置 image_gen；没有上传 Meshy，没有改用三维模型。

最终补画：`dist/assets/character-motion-clean-v1.png`。

原图仍是 `dist/assets/character-illustrated-v1.png`。动作渲染在运行时分层；脸、眼镜、头发、袖子、手、腿、鞋、刺绣以及围巾使用原图像素。补画仅填充手臂和围巾移开后露出的衣服区域，不能作为完整人物单独展示。

## Prompt 1 — remove arms

Edit target: original 1024 × 1536 full-body cartoon. Remove both arms and hands from the shoulders down; reconstruct the hidden charcoal wool coat sides. Keep original face, hair, glasses, head angle, neck, scarf, torso embroidery, long coat hem, jeans, shoes and exact framing unchanged. No sleeves or sleeve embroidery. Full transparent alpha background; no labels, backdrop, spare parts or cast shadow. This is a hidden animation underlayer.

Output: `exec-663a4b35-c12e-4040-b850-e98a0e5ce53f.png` in the conversation's generated_images folder. Intermediate, not loaded by website.

## Prompt 2 — remove hanging scarf tails

Edit target: armless clean plate. Remove only the two hanging scarf tails below y=375, filling the area with continuous dark charcoal coat lapels and black sweater. Retain the neck scarf wrap. Both arms remain absent. Preserve all other pixels, original proportions, front angle, coat silhouette, embroidery, jeans, feet and exact 1024 × 1536 framing. No new embroidery beneath the scarf. True transparent background, no labels, shadow or stray parts. Face unchanged.

Output: `exec-bb22205f-dd33-4f52-a1a8-deeb66fc2b64.png`, copied into the project as the final clean plate above. Original-art overlays constrain generated pixels to the hidden cloth regions.
