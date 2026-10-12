# Native 3D monitor sculpture

These transparent RGBA assets were rendered from an original Blender mesh, not an SVG illustration and not a postprocessed desk background.

## Source

- Construction script: `art/desk-study/sculpt_spider.py`.
- Editable model: `art/desk-study/spider-sculpture.blend`.
- Renderer: Blender 4.5 LTS, Cycles CPU, 4 threads, 80 samples with denoising, AgX.
- Camera and geometry are identical across every lighting version.
- Build invocation: `Blender --background --threads 4 --python art/desk-study/sculpt_spider.py -- all`.

## Geometry and surface

The head is a smooth closed anatomical mesh with full forehead, recessed temples, cheek and nose relief and tapered jaw. Raised black eye rims and solid ivory lens inserts follow the face curvature. The black web is curved three-dimensional geometry across the face and rear cranium. A short neck stands on a beveled metal oval plinth with a dark rubber contact pad. The plinth alone tilts by 4 degrees to match the monitor bezel perspective; the head stays upright.

The lens patches have consistent face winding; their central fan and surrounding quads share continuous normals. No central triangular reflection artifacts remain. Existing desk backgrounds are unchanged by this pipeline. The frontend supplies the tight contact shadow underneath the plinth; no floor or shadow-catcher plane is included in these transparent assets.

## Files

| File | Light/material treatment |
| --- | --- |
| `future.png` | Red resin, cyan left key, magenta rim, warm screen bounce |
| `watercolor.png` | Soft red resin, diffuse pink and pale blue room light |
| `renaissance.png` | Brown resin, warm sepia room illumination and ivory lenses |
| `pop.png` | Saturated red resin, warm yellow bounce and blue rim |
| `punk.png` | Dark red resin, blue and magenta side light |
| `ink.png` | Gray resin and neutral grayscale lighting |
| `offset.png` | Warm red resin, soft warm key and blue edge reflection |
| `graffiti.png` | Red resin, blue and violet side light |

Every PNG is 640 × 800 with alpha. Each same-name JSON records the measured alpha bounding box and recommended contact anchor, in percentages of the full image. Typical bounds: left 18.59375%, right 81.40625%, top 8.625%, bottom 92.75%; anchor `(50%, 92.75%)`. Geometry is not cropped; transparent margins are intentional for a shared UI placement.

## Verification

The future render was visually inspected at full resolution after correcting eye-surface winding. Alpha bounds are obtained by reading Blender-rendered alpha values, without modifying image pixels. The individual lighting variants are independently rendered from scene lights/materials; no image editor, color overlay or generation API is used in this asset pipeline.
