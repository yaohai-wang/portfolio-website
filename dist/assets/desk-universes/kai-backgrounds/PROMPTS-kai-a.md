# Kai monitor-name edits — batch A

Date: 2026-10-11. Mode: built-in `image_gen.imagegen`, four independent edit calls submitted in parallel, one call per image. No CLI/API fallback. Each input was inspected with `view_image` before editing. Outputs were copied without resizing or raster post-processing; original images and generated originals remain intact.

## Exact prompt used for each call

```text
Use case: text-localization.
Asset type: existing interactive desk website background; precise in-place text replacement.
Input image 1 is the EDIT TARGET, not a stylistic reference.
Primary request: On the large central landscape monitor ONLY, replace the large white serif wallpaper word "yaohai." with exactly "Kai". Spelling: uppercase K, lowercase a, lowercase i. No period and no extra words. Preserve the original elegant white serif font character, font size, texture and screen perspective. Keep the replacement left-aligned at the same original text anchor and baseline; the shorter name should naturally occupy less width, not be enlarged to fill the old word.
Critical invariants: Preserve the original 1586×992 canvas, exact viewpoint, aspect ratio, framing, perspective, object geometry and all object positions. Keep the entire desk, monitor frames and stands, laptop, keyboard, mouse, desk mat, clocks, lamp, cup, notebook, plant, windows, wall, scene lighting, illustration texture and every other area unchanged. Inside the central monitor, preserve the wallpaper's plants, diagonal shapes, arch, table and coffee cup; edit only the letter area. Treat every area outside those letters as locked, with pixel-level fidelity wherever possible.
Do not restyle or regenerate the room. Do not shift, crop, zoom, extend, resize or bend any object. Do not add any head sculpture, camera, magazine, book, clock or other overlay object. Do not change other existing text or digits. No watermark. Output the same original composition with only the requested name replacement.
```

## Input and returned file mapping

### 01-watercolor

- Edit target: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/magazine-backgrounds/01-watercolor.png`
- Tool-returned file: `/Users/youkaiou/.codex/generated_images/01a1294b-d8ee-7733-b5b3-0c57a5691292/exec-cd476c3b-f177-4214-a8a6-f9d65e710520.png`
- Project output: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/kai-backgrounds/01-watercolor.png`
- Tool arguments: `referenced_image_paths` contains only the edit target; `transparent_background: false`.

### 02-comic

- Edit target: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/magazine-backgrounds/02-comic.png`
- Tool-returned file: `/Users/youkaiou/.codex/generated_images/01a1294b-d8ee-7733-b5b3-0c57a5691292/exec-86983f60-41cc-4065-87a0-6b686ad74226.png`
- Project output: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/kai-backgrounds/02-comic.png`
- Tool arguments: `referenced_image_paths` contains only the edit target; `transparent_background: false`.

### 03-punk

- Edit target: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/magazine-backgrounds/03-punk.png`
- Tool-returned file: `/Users/youkaiou/.codex/generated_images/01a1294b-d8ee-7733-b5b3-0c57a5691292/exec-b915dccd-77df-4970-927d-8449ca52c182.png`
- Project output: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/kai-backgrounds/03-punk.png`
- Tool arguments: `referenced_image_paths` contains only the edit target; `transparent_background: false`.

### 04-mandala

- Edit target: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/magazine-backgrounds/04-mandala.png`
- Tool-returned file: `/Users/youkaiou/.codex/generated_images/01a1294b-d8ee-7733-b5b3-0c57a5691292/exec-ce6ab812-adf1-47eb-9c3f-3cdb9e949e5e.png`
- Project output: `/Users/youkaiou/Desktop/个人介绍/portfolio-web/dist/assets/desk-universes/kai-backgrounds/04-mandala.png`
- Tool arguments: `referenced_image_paths` contains only the edit target; `transparent_background: false`.

## Inspection and geometry checks

All four saved outputs were individually inspected with `view_image`. Each central monitor reads exactly **Kai**, with uppercase K, lowercase a/i, and no period. The original white serif treatment, left anchor and perspective remain visually consistent. No head sculpture, camera, magazine or new object was added.

- `01-watercolor`, `02-comic`, `04-mandala`: original and edited dimensions are **1586 × 992**.
- `03-punk`: the original source is already **1585 × 992**, and the returned edit preserves **1585 × 992**. It was intentionally not resampled.
- Read-only normalized edge-correlation registration searched ±5 pixels over eight major regions per image. All monitor edges, laptop, desktop clock, shelf clock, keyboard and coffee-cup regions register at **(0, 0) px** in all four images.
- Watercolor, punk and mandala show **(0, 0) px** in every tested region. Comic's front-right desk-edge/wood-texture region has a best correlation at **(+1, 0) px**. No visible overall warp or object-anchor displacement was observed; this small local result does not establish pixel-identical geometry or texture.
- Generative edits contain minor texture variations and are not claimed to be bit-for-bit unchanged outside the letters.

Detailed report: `work/qa/desk-universes/kai-a-background-check.json`.
Read-only check source: `work/qa/desk-universes/check_kai_a.py`.

