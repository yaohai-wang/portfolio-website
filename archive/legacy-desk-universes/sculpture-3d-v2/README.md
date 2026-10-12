# Desk-integrated 3D sculpture, revision 2

All ten assets share the same original Blender mesh, camera, lens geometry and low screen clamp. The environment changes the illumination and surface paint, not the head's identity, size or orientation. No artwork or PNG pixel manipulation is used by this pipeline.

## Editable source

- `art/desk-study/sculpt_spider_v2.py`
- `art/desk-study/spider-sculpture-v2.blend`
- Blender 4.5 LTS / Cycles, 96 samples, denoising, AgX, 640 × 800 RGBA.
- Build: `Blender --background --threads 4 --python art/desk-study/sculpt_spider_v2.py -- all`

## Changes from revision 1

The camera now looks from negative X and slightly above, matching the desk's three-quarter view. The high display plinth and long cylindrical neck have been removed. A compact rubber-lined clip supports the chin and wraps over the display rim. Fine web geometry follows the curved head and raised eye inserts. Paint, eye inserts and clamp are matte, with reduced specular reflection and no clear coat. Fine procedural bump is evaluated on the actual surface by Cycles. Rougher, slightly more granular paint is used for watercolor, manuscript, ink and printed environments.

The future version receives blue room light at camera left, magenta room light at camera right, a small warm screen bounce below, and very little front fill. Other versions retain the same lights and geometry while changing their colors and strengths to match their rooms. Lens inserts are subdued ivory or gray rather than brilliant white.

## Layout anchor

The `monitor_contact` empty is positioned at the middle of the rubber pad's underside, in the actual plane where the monitor top should meet the object. Each JSON contains its image-space projection as `anchorX` and `anchorY`, in percentages of the complete image. Align this point with the monitor top; do not align the bottom of the alpha bounding box. The retaining lips intentionally continue below the contact plane to overlap the monitor frame.

The common anchor is `(49.27741885%, 84.03534144%)`. The visible alpha bounds are approximately `x: 15.9375–84.0625%`, `y: 10.75–89.25%`. The clip extends about 5.21% of image height below the contact anchor.

The JSON also records alpha bounds, source dimensions and the contact's world coordinates. Bounds are measured by reading Blender output alpha only. The asset includes self-shadowing between the head and clamp; the surrounding scene supplies the small contact shadow on the monitor.

## Variants

| Filename | Environment and material |
| --- | --- |
| `watercolor.png` | Diffuse pale blue and pink, granular matte rose paint |
| `comic.png` | Cool window light and warm red room reflection |
| `punk.png` | Deep blue and magenta on rough dark red paint |
| `mandala.png` | Amber light and jade rim, muted warm red paint |
| `pop.png` | Strong yellow light and blue rim, matte red paint |
| `future.png` | Blue left light, magenta right light, subdued warm screen bounce |
| `renaissance.png` | Sepia paint and parchment-toned eye inserts, soft warm light |
| `ink.png` | Neutral grayscale paint, eyes, hardware and lighting |
| `graffiti.png` | Blue-violet room light and muted pink screen reflection |
| `offset.png` | Warm key, cool blue edge and fine printed-surface grain |
