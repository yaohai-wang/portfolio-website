# 正面人物闭眼帧

2026-10-11。用于既有正面插画的局部眨眼，不重新制作人物模型。

输入：`dist/assets/character-illustrated-v1.png`。
输出：`dist/assets/character-blink-v1.png`，1024×1536。
网页只使用两片镜片内部的眼睑区域，其余画面继续显示原始主画稿，避免生成变体导致衣物、发型或脸型跳动。

## 编辑提示

Use case: precise-object-edit. Asset type: a closed-eye animation frame for the supplied illustrated character. Edit the supplied PNG with absolute pixel-alignment preservation. Keep exactly the same 1024x1536 canvas, framing, pose, head position, glasses, eyebrows, hair, face shape, mouth, every clothing fold, nine embroidery motifs and background alpha. Change ONLY the eyelids inside the two eyeglass lenses: both eyes should be naturally fully CLOSED for a brief relaxed blink, curved fine upper-eyelid lines, same skin shading, no eyeballs/pupils showing. No squint smile and no closed-mouth change; mouth must remain exactly as is. DO NOT redraw the body, move the face, rotate the head, change the image dimensions, zoom, add expressions, change the light, add text or background. This will be used as a tiny masked overlay on the original image, so pixel-perfect placement of the eyes relative to the existing glasses is crucial. Preserve transparent background.
