# Monitor-mounted sculpture — illustration edition (V3)

These transparent PNGs are native Blender Cycles renders of one shared sculpted head, curved inset eyes, web inlays and a concealed monitor clip. They are not recolored versions of one raster image. No generated or painted-over bitmap is used.

## Placement

- Image size: **640 × 800**, uncropped, for every style.
- The physical `monitor_contact` empty projects to **49.27741885185242% X, 84.03534144163132% Y** in the PNG.
- Keep this contact point on the existing monitor's top edge. This is the same contact anchor as V2; the lower alpha bound is intentionally below the anchor because the front leaf wraps over the monitor bezel.
- Use the same image position and scale for all ten variants. The current 4.65% scene-width image scale remains appropriate.
- The head's chin is 0.08 scene units lower than V2. The exposed circular neck and wide mounting shoe have been removed. A narrow, near-black rear attachment and front retaining leaf hold the head directly against the screen edge.
- Each neighboring `.json` contains the exact alpha bounds and contact projection. Transparent padding has been retained for stable switching.

## Rendering methods

The same surface normals define the head's volume in every style. Each shader maps those normals into illustration pigment bands, adds style-specific marks in three-dimensional coordinates, and applies ambient occlusion around the eye rims, chin and clip. A physical expanded backface shell makes the fine silhouette contour. Lenses are opaque, low-contrast painted inserts, with no white studio reflection.

| File | Surface treatment |
| --- | --- |
| `future.png` | Graphic cyan/berry pigment planes with directional dry-brush marks |
| `watercolor.png` | Irregular organic washes, pigment pooling and paper pores |
| `comic.png` | Cel shading, shadow halftone and fine directional ink |
| `punk.png` | Newsprint-colored torn islands, coarse diagonal distress and acid pigment |
| `mandala.png` | Ochre/teal pigment, curved repeating engravings and dotted ornament |
| `pop.png` | Broad CMYK planes and large regular screen dots |
| `renaissance.png` | Pale parchment, brown crosshatching in the shadows and paper fibers |
| `ink.png` | Neutral paper/ink masses, high-contrast crosshatching and ink flecks |
| `graffiti.png` | Multicolored sprayed specks and larger irregular paint islands |
| `offset.png` | Limited orange/teal planes, screen dots and directional paper fibers |

## Source and reproduction

Source: `art/desk-study/sculpt_spider_v3.py`.
Editable model: `art/desk-study/spider-sculpture-v3.blend` (saved with the future materials).

Run Blender in background with the source script and `-- all`, or list individual style IDs after `--`. Use `-- save-only` to rebuild the editable future-style model without rendering. The script rebuilds the common model and all procedural materials, renders the selected PNGs, and writes placement metadata. It does not modify any desk background or frontend file.

The renderer uses Cycles, 24 samples with denoising, an orthographic fixed camera, transparent film, Standard display transform, and 8-bit RGBA output. The ink variant additionally passes through Blender's native monochrome compositor while retaining its original alpha, so even faint antialiased pixels are neutral. The same geometry, contact object and camera are preserved across every render.
