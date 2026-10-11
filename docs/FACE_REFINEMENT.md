# 面部清晰度修订

## 当前候选：v8 动画风格与本人特征（2026-10-11）

用户最新要求更接近新附图的迪士尼式三维动画卡通质感，同时保留真人正面照片中的可见特征并逐项核对。当前“人物设定”面板使用 [character-face-likeness-v8.png](../dist/assets/character-face-likeness-v8.png)，1145 × 1374；大衣全身参考和全部旧版图片保留。

v8 的头面体块更圆润、眼睛更具动画表现力，同时保留自然中分、较克制眉形、柔和圆鼻及有体积的闭口唇形。独立视觉核对认为它**可以作为本轮建模候选，不能据此认定相似度定稿**：眼睛纵向开口和虹膜仍明显大于真人照片，鼻尖与鼻孔表现更强，耳朵和发型轮廓也更夸张。五组核对与证据边界见 [FACE_LIKENESS_REVIEW.md](FACE_LIKENESS_REVIEW.md)。

**v8 只是二维参考，当前网页三维头像尚未据此重建，三维人物没有完成。** v8 生成的卡通参考图已依据既有授权上传 Meshy，真人照片未上传；v5／v6／v7 仍未上传。本次上传不等于三维几何已生成或验证通过。单张真人正面照片不能验证真实侧面；后续三维需提供正面、四分之三侧面、侧面渲染，以及摘镜后的眼鼻唇轮廓检查。实际生成提示词保留在 [FACE_LIKENESS_PROMPTS.md](FACE_LIKENESS_PROMPTS.md)。

## v7 阶段要求与参考（历史保留，当前面板已采用上文 v8）

用户此前反馈“脸太细长”，要求更贴近其新提供的真人正面照片；在 v6 基础上，最新确认方向为**“五官保留，再卡通一点”**。**这张真人正面照片是面部比例的最高参考**；此前 v3 卡通面部图及其提示词保留为过程记录，若比例发生冲突，以本次要求为准。

参考来源：`/var/folders/8t/bc_16nwx71q52g6nzbl0y7cm0000gn/T/codex-clipboard-13c94af5-a73b-486d-8d86-225a819ab6d3.jpg`。已通过内置 imagegen 制作 v5、v6、v7 二维相似度参考；**真人照片及 v5／v6／v7 均未上传到 Meshy**。

- 最新参考：[character-face-likeness-v7.png](../dist/assets/character-face-likeness-v7.png)，1145 × 1374；保留 v6 的五官、眼型、鼻唇比例，加强发束层次与圆润塑形，减少皮肤写实细节，现用于网页“人物设定”面板。
- 上一版参考：[character-face-likeness-v6.png](../dist/assets/character-face-likeness-v6.png)，保留为相似度与适度卡通质感的中间版本。
- 中间参考：[character-face-likeness-v5.png](../dist/assets/character-face-likeness-v5.png)，保留为偏写实的比例探索版本。
- v3 面部图与原大衣全身图继续保留；完整生成提示词见 [FACE_LIKENESS_PROMPTS.md](FACE_LIKENESS_PROMPTS.md)。

**网页中的三维头像尚未依据 v5／v6／v7 重建。** 面板展示的新图只是二维参考，不代表新三维头部已完成或已接入。

v7 以增强卡通塑形为重点，不重新替换已确认的五官；黑框眼镜、自然中分、大衣与围巾继续保留。以下本人比例要求仍适用：

- 下半脸略微缩短并加宽，减少细长、过度收尖的观感；以本人照片的脸宽、下颌和下巴比例为准。
- 眼睛从夸张的大圆眼收回为更自然的眼型，保留清楚的眼睑、虹膜与瞳孔结构。
- 眉形、鼻部和嘴唇更柔和，更贴近照片，不以通用卡通五官替代本人特征。
- 头发采用自然中分，调整额前分缝和两侧发量，避免继续强化高耸而细长的头部轮廓。
- 保留黑框眼镜、黑色大衣与格纹围巾；此轮重点是面部比例和相似度，不改变已确认的服饰方向。

v5、v6、v7 均为二维相似度参考。它们不代表实际三维五官已修复；真人照片本身没有写入网页，未经确认的外部模型也没有替换现有三维人物。下一步需完成三维造型调整并实际验收，再考虑绑定与资产替换。

## 前一轮记录：五官清晰度

2026-10-11：用户指出 Meshy 大衣人物的具体五官不清晰。该结果不作为人物定稿，暂不进行最终绑定或替换网页人物。

## v3 参考图（保留）

`dist/assets/character-face-reference-v3.png` 是由现有大衣版卡通设定图派生的正面头肩近景。使用内置 image_gen 生成；没有使用或向 Meshy 新上传真人照片。它是二维造型参考，不代表三维五官已修复。

## 必须逐项检查的三维细节

- 眼眶、上下眼睑、虹膜和瞳孔有清楚层次；镜片后可见眼睛，眼睛不能只是镜片上的图案。
- 鼻梁、鼻翼和鼻孔有实际体积，不用颜色斑块代替结构。
- 上下唇分界、嘴角与人中可辨认，微笑时嘴形保持自然。
- 眼镜框、鼻梁架和镜腿与面部关系正确，没有穿进眼球或融进皮肤。
- 脸颊、下颌、下巴与原角色一致；头发有完整体积和分层，不能用细长圆管堆叠代替。
- 头部近景、正面及侧面都需要核查；全身缩略图清楚不等于五官合格。

保留当前身体和衣物版本，头部需单独验证后再考虑合并。外部生成结果仍需下载与资产检查，不能仅凭在线预览称为完成。

## v3 生成提示词（历史记录，比例要求已被上文更新）

```text
Use case: identity-preserve.
Asset type: high-resolution FACE AND HEAD modeling reference derived from the supplied approved cartoon coat character.
Input image 1 is the exact character identity and design to preserve. Make one single very sharp head-and-upper-shoulders portrait of this same youthful male animated-film character. Keep precisely his soft tapered face, rounded chin, nose shape, ear shape, big rounded-rectangular BLACK glasses, rich dark tousled hair with a loose central part, dark brown eyes, beige/black/red plaid scarf and black wool coat collar. Do not change him into a generic handsome realistic adult.
Composition: straight-on symmetrical reference camera at eye level, upright head, both ears visible, gaze directly ahead, closed mouth with only a subtle friendly smile. Entire hair silhouette and neck visible, tiny upper shoulders at bottom. Head occupies about 80 percent of frame; the face must have enough pixels for separate eyelids, pupils, nostrils, lips and glasses.
Facial construction: clearly model the upper and lower eyelid rims, natural eye sockets and tear ducts, dark brown iris rings with centered pupils and restrained catchlights, distinct fine eyebrows not merged into hair, short soft nose with a defined bridge, two subtle nostril openings and sculpted nasal wings, visible philtrum, clearly separated upper lip cupid bow and lower lip volume with a fine mouth seam, smooth cheek-to-jaw transitions. Keep all these features coherent with the supplied stylized identity. Glasses have thick black frames with physically separate temples and bridge; transparent lenses nearly reflection-free, with NO opaque white disks, NO painted-on eyes, NO magnification mismatch. Hair is detailed layered sculpted masses with a few fine strands, not rope tubes.
Lighting: soft neutral studio illumination from front and side, gentle fill. No strong shadows across the eyes, no dramatic grade, no bloom or depth-of-field blur; face, ears, hair and glasses all in focus. Rich, natural feature-animation surface detail, subtle skin microtexture, not plastic.
Transparent background, no glow, no vignette, no text, no diagram, no second character, no multi-view collage, no pedestal.
This is a 2D modeling reference, not a claim that a 3D model is finished.
```

