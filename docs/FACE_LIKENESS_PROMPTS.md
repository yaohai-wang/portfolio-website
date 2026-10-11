# 本人相似度参考图生成记录

2026-10-11。使用内置 image_gen，保存时保留旧版。v5 按最新真人正面照校正五官，v6 保留该相似度并适度恢复三维卡通质感。用户随后确认“五官保留，再卡通一点”，v7 据此增强发束、皮肤和轮廓的动画塑形。随后用户要求更贴近新附图的三维动画卡通风格并核对本人特征，v8 按此生成并作为本轮建模候选。

- 最新面部参考：`dist/assets/character-face-likeness-v8.png`
- 前一轮卡通参考：`dist/assets/character-face-likeness-v7.png`
- 上版面部参考：`dist/assets/character-face-likeness-v6.png`
- 偏写实的相似度中间参考：`dist/assets/character-face-likeness-v5.png`
- 先前泛卡通近景：`dist/assets/character-face-reference-v3.png`，保留历史，不再作为最新面部依据。
- 大衣全身设定、网页人物和九项内容均保留。

这些是二维参考图；网页三维头部尚未按 v8 完成重建。真人照片仅用于内置图像生成，未上传 Meshy。v5、v6、v7 当前未上传 Meshy；v8 生成的卡通图已依既有授权上传，真人照片没有上传。此前已完成的 Meshy 头部测试来自 v3，v8 三维结果仍待验证。

v8 的五组视觉核对与单正面照片的证据边界见 [FACE_LIKENESS_REVIEW.md](FACE_LIKENESS_REVIEW.md)。当前为二维建模候选，不是最终三维验收。

## v8 提示词

用户要求更接近新提供的迪士尼式三维卡通参考，同时保留真人照片特征并核对。输入 1 为用户新提供的卡通风格图，输入 2 为真人正面照片。使用内置 image_gen；透明背景，1145 × 1374。保存为 `dist/assets/character-face-likeness-v8.png`。原始输出为 `/Users/youkaiou/.codex/generated_images/01a125f4-adff-7d91-b8ae-1b46ceddbde7/exec-e07172d8-5cd3-4f75-8600-33a81f25ecec.png`。生成时未向 Meshy 上传任何图像。

```text
Use case: identity-preserve, feature-animation character design.
Two references, with distinct roles:
IMAGE 1 is the user's explicit preferred CARTOON STYLE and the edit target. Its expressive 3D animated-film sculpting, large clear eyes, appealing rounded forms, black glasses, coat/scarf, finish and lighting are the desired style. Keep this visibly CARTOON, close to this image in stylization. Do not turn it into a realistic human head or a cosmetic photo.
IMAGE 2 is the user's REAL FACE reference. Carry his specific facial relationships into the cartoon. Do not merely reproduce image 1's generic character.

Make one polished frontal head-and-shoulders 3D-style character portrait, a Disney / Pixar-like animated feature treatment of the person in image 2, wearing the same black rectangular glasses, black wool coat, dark sweater, and beige-black-red plaid scarf as image 1.
Re-design the FACE of image 1 using the five personal anchors from image 2:
1. Soft oval face, fuller upper cheeks, naturally tapered jaw ending in a short softly rounded chin. The prior face was too long and narrow: make lower face slightly shorter, cheek/jaw outline gentler and a little wider, with a compact youthful adult proportion.
2. Eyes are expressive enlarged CARTOON eyes, almost the visual impact of image 1, but preserve image 2's almond-shaped outline, outer/inner corner geometry and spacing. Wider than tall, distinguish upper lid curvature and subtle lower eyelid, slightly cover the upper iris; don't make fully circular staring marbles. Let the face clearly be a cartoon, not a realistic person with only a 5% eye enlargement.
3. Brows echo the user's understated, gently arched, relatively fine eyebrows. Avoid the style image's huge thick dark expressive arches that would change his character.
4. Keep the specific softly rounded compact nose of photo 2: defined rounded tip and natural alar width, short nasal base, visible nostrils. Simplify its sculpt gracefully, do not swap in a tiny pinched upturned button nose.
5. Keep the photo's fuller shaped lips, clear but subtle cupid bow and rounded lower lip. Closed mouth, a restrained soft smile, with width and nose-to-mouth spacing based on photo 2. Do not replace with a stretched thin curved cartoon grin.

HAIR: dark near-black, loose central part and curved curtain fringe with the same forehead reveal and two-sided framing as image 2. Combine that identity silhouette with image 1's attractive fluffy layered animated-movie volume, slightly playful tousling. Avoid huge high spikes or adding excessive height. Finely groomed strands within coherent designed hair masses.
EARS: attractive subtly enlarged cartoon ears but less exaggerated than image 1; avoid changing the face through giant projecting ears.
GLASSES: match the chunky black rounded rectangle from image 1. Clearly separate lenses, bridge, temples; nearly invisible clear lenses, unobstructed eyes, no distorted pupils.

Rendering must be unmistakably an expensive 3D CARTOON feature-animation character, as strongly stylized as image 1: clean expressive sculpted forms, warm subtle subsurface scattering, gently blushed cheeks, simplified skin, exquisitely modeled eyelids/lips/nose, coherent soft volume, no photographic pores, no hyperreal beauty-face. Detailed wool weave and believable plaid cloth. High-resolution and sharp enough to serve as 3D modeling reference. No blur.
Keep direct front eye-level camera, centered complete hair silhouette, both ears visible, relaxed shoulders. Entire head, neck and upper shoulders. Transparent background. One subject only. No text, no collage, no props. This is a 2D modeling reference; the real 3D asset will be built and verified separately.
Visual acceptance: recognizably carries the eye shape / lip shape / short soft chin / center-part contours from photo 2, while immediately reading as the expressive cartoon rendering of image 1.
```

## v7 提示词

输入 1：v6 五官与相似度参考。输入 2：v2 大衣版，仅作为动画渲染语言参考。v7 未再次发送真人照片，使用内置 image_gen；透明背景，1145 × 1374。原始输出保留于 `/Users/youkaiou/.codex/generated_images/01a125f4-adff-7d91-b8ae-1b46ceddbde7/exec-7f13d900-1386-4f1c-85c3-1aaa07e3b78d.png`。

```text
Use case: identity-preserve with style-transfer.
EDIT TARGET: Input 1, our established facial-likeness portrait v6.
STYLE REFERENCE ONLY: Input 2, the full-length coat-wearing animated character. Do not borrow his different face, giant circular eyes, long skinny face or hairstyle.

The user explicitly chose: "Keep the facial features, make it more cartoon-like." Deliver one polished frontal head-and-shoulders portrait with a CLEARLY stronger high-end 3D FEATURE-ANIMATION character treatment than input 1, while keeping this specific young adult man's recognisable likeness. This is a targeted style revision, not a new identity.
LOCK facial feature placement and relationships from input 1: almond-shaped eyes and their spacing/tilt, gently rounded compact nose with its existing nostril width, distinctive fuller upper and lower lip shapes with the subtle cupid bow, fine gently arched eyebrows, soft cheek contours and short rounded taper of chin. Preserve the slightly shorter, broader face already established. Keep the same calm closed-mouth subtle smile. Eye size can increase at most another 4 percent, never round doll eyes. Keep a youthful ADULT, not a baby, teen mascot, chibi or generic handsome man.

Push stylisation through the SCULPT AND MATERIALS:
- Clean beautifully shaped rounded facial planes; smooth soft sculpted cheeks, deliberate eyelid rims and readable nose/philtrum/lip relief.
- Less photographic pore detail, less skin microtexture. Soft warmly translucent animated-film skin with subtle diffuse blush; polished but not shiny plastic or wax.
- Hair becomes clearly designed 3D curved LOCKS and layered thick ribbon-like tufts, maintaining the exact dark center part and flowing curtain fringe of input 1. Group into appealing broad shapes with limited fine strands as accents. Do not produce a head covered in photoreal tiny hairs.
- Gently accentuate friendly cheek volumes and roundness; never elongate the lower face or sharpen chin.
- Keep the black rounded rectangular glasses, but with appealing dimensional clean frame shapes and transparent, reflection-free lenses revealing eyes. No flattened frames fused to skin.
- Slight stylized head-to-shoulder exaggeration matching an animated feature, but not a giant bobble head.

Keep black wool coat, dark knitted sweater and beige/black/red plaid scarf exactly in the established design; stylize their forms gently while retaining convincing fine textile detail. Keep frontal eye-level view, symmetrical relaxed pose, entire hair silhouette, head-and-shoulders framing. Soft studio illumination reveals all features and curvature, high-quality 3D character rendering; match the appealing animation sculpt/material language of input 2 rather than photographic realism.
Transparent background. One person, no text, no comparison panels, no accessories added. Fine crisp detail, no blur.
Final must visibly read as an expertly designed 3D cartoon version of the SAME man in input 1. It is a 2D concept render for subsequent 3D asset creation.
```

## v5 提示词

```text
Use case: identity-preserve, likeness-focused stylized 3D character revision.
Input 1 is the user's actual face photograph and is the PRIMARY, HIGHEST-PRIORITY identity reference for facial proportions, eye shape, brows, nose, lips, jaw, and hair part. Input 2 is only a supporting reference for the established animated 3D rendering style, black rounded-rectangular glasses, black overcoat and beige/black/red plaid scarf. Do NOT copy Input 2's generic huge cartoon eyes, long narrow lower face, exaggerated big ears, thick eyebrows, or wild spiky hair.
Make one finely detailed frontal head-and-shoulders portrait, eye-level camera. The result must recognizably resemble the man in Input 1 while retaining a refined, appealing, moderately stylized 3D animated-film finish. His face is a soft oval, cheeks gently full, lower jaw subtly tapered with a short rounded chin. Respect the specific eye spacing, horizontal almond-shaped eyes with visible eyelids, understated fine straight brows, soft compact nose with rounded tip and natural nostril wings, and fuller gently shaped closed lips in Input 1. Eyes only modestly enlarged from the real photo, NOT circular doll eyes. Keep ears close to realistic proportion. Shorten the overlong chin/lower face from Input 2 subtly. Maintain a calm neutral expression with the faintest soft smile, no broad grin. Avoid beautifying him into a different man.
Hair: dark nearly black, medium length with a loose central part and smooth curved curtain bangs framing the forehead as in the photograph; natural soft volume, a few loose strands, no very tall chaotic spikes. High-detail individual hair strands within coherent masses.
Glasses: retain the black frame identity from the existing character, adjusted in scale to fit this more faithful face. Clear almost reflection-free lenses that reveal the real eye shapes, separate frames/bridge/temples, no lens distortion or opaque disks.
Clothing: only shoulders and collar of the black wool overcoat, beige black red plaid scarf and dark knit top. Keep clothing concept from Input 2. Face and hair occupy most of the portrait, entire head silhouette visible.
Soft balanced studio light, natural light skin tone derived from photo without copying its overexposure; sculpted nose and lips, subtle skin texture, clear upper/lower eyelid rims, defined nostrils, iris and pupil detail, softly shaded cheeks, no flattening beauty filter, no photoreal uncanny finish, no plastic skin, no blur.
Transparent background with no glow. One character only, no text, no side by side collage. This is a new 2D reference render for subsequent 3D modeling, not a 3D asset.
```

## v6 提示词

```text
Use case: identity-preserve plus style-transfer.
Input image 1 is our latest likeness portrait. It captures the user's own facial identity, eye shape, soft oval cheek/jaw contour, fuller lip shape, compact nose, restrained brows and curved center-parted hairstyle. PRESERVE this identity and those proportions.
Input image 2 is the desired THREE-DIMENSIONAL FEATURE-ANIMATION rendering language only. It is NOT an identity source: do not copy its huge round eyes, tiny nose, excessively big ears, skinny chin or different face.
Transform Image 1 into an unmistakable high-end stylized 3D animated-film character close-up. The previous attempt looked like a human photograph with glasses. This must clearly look like a beautifully sculpted/rendered 3D character with simplified clean facial planes, soft subsurface-shaded skin, carefully shaped stylized eyelids, sculpted lip volume, soft layered groomed hair clumps, expressive but restrained forms. Keep the man recognizably the same as image 1.
Moderate tasteful caricature only: slightly enlarge eye aperture by roughly 12 percent while KEEPING the horizontal almond shape and eye spacing; retain fairly small ears, a rounded nose tip and his particular cupid bow/lower lip, gentle cheeks and a short soft chin. Do not make a long narrow face. Keep natural fine dark eyebrows, a relaxed closed-mouth expression, not a broad smile. A soft slightly rounded youthful adult look, not a child and not a generic fantasy face.
Black rounded-rectangular glasses have convincingly sculpted frame thickness and crystal-clear nearly reflection-free lenses, separate from eyelids and skin. The fringe follows the smooth curved center part from image 1 with natural volume, not spiky bedhead. Use stylized broad hair shapes with detailed fibers only as finishing detail, rather than photographic hair strands everywhere.
Keep the dark wool coat shoulders, beige/black/red plaid scarf, frontal eye-level camera, framing, lighting, transparent background of image 1. Full head silhouette visible, head/face fills frame. No text, no watermark, no second subject, no blur. This is a 2D 3D-style concept render for later actual 3D modeling.
```
