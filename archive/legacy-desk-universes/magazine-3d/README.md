# 《新建築》2024年10月号 — physical desk magazine

A single original Blender magazine replaces the right-side tray and phone. The model uses the exact user-supplied cover as its UV image; the title, issue number, lettering and architectural photograph have not been redrawn. Every universe has identical geometry, pose, UVs, camera and placement. Only physical lighting, cover roughness and monochrome ink saturation vary.

## Sources

- Model builder: `art/desk-study/build_magazine.py`
- Editable packed Blender scene: `art/desk-study/shinkenchiku-magazine.blend`
- Exact supplied cover: `art/desk-study/references/shinkenchiku-2024-10-cover.png`
- Camera matches the original `render_views.py` wide view: location `(-1.9,-3.25,2.10)`, target `(0.06,0.16,1.20)`, 54 mm lens, 36 mm sensor.
- Renderer: Blender 4.5 LTS, Cycles CPU, 96 samples, denoising, AgX, RGBA.
- Build: `Blender --background --threads 4 --python art/desk-study/build_magazine.py -- all`

The `.blend` packs its cover image and opens in the future environment lighting setup. It does not modify the previously completed Spider-Man sculpture scene or any background artwork.

## Geometry and placement

The magazine is 0.29 × 0.39 m, approximately 8 mm thick. It lies flat at world center `(0.76,-0.28,0.7897)` and turns -9 degrees about the desk vertical. A rounded cream page block, individual fine page-edge lines, thin rear cover, bound spine and slightly bowed front cover form one magazine. The front stock curves less than one millimeter, avoiding an unnaturally rigid floating plane.

A local Cycles shadow catcher at the real desk surface renders the soft contact shadow into the transparent PNG. Its footprint stays within the actual desktop. No invented furniture, tray, phone, power bank or earbud case is included.

## Frontend placement

Render resolution is three times the established 1586 × 992 artboard, then Blender's **native render border** outputs the fixed region. This is not an image-editor crop or an image transformation. The rendered PNG dimensions are 1309 × 625.

Place every variant relative to the full scene frame with:

```css
.magazine-prop {
  position: absolute;
  left: 67%;
  top: 63%;
  width: 27.5%;
  height: 21%;
  object-fit: fill;
  pointer-events: none;
}
```

Do not add another CSS cast shadow; the RGBA already includes the physical shadow. Do not position by the PNG's alpha bounds, which include a soft shadow. The crop has transparent margins intentionally. Render-border rounding is less than 0.3 base-artboard pixels and is the same in every variant.

The magazine cover corners, in full scene percentages, are:

- Top left: `(72.0794%, 71.0498%)`
- Top right: `(80.9703%, 69.2786%)`
- Bottom right: `(89.0043%, 75.9204%)`
- Bottom left: `(79.5058%, 78.0277%)`

The projected center is `(80.2658%, 73.8527%)`. Each same-name JSON records source dimensions, CSS placement, projected corners, camera parameters, physical dimensions and measured alpha bounds inside the cropped PNG.

## Variants

`watercolor.png`, `comic.png`, `punk.png`, `mandala.png`, `pop.png`, `future.png`, `renaissance.png`, `ink.png`, `graffiti.png`, `offset.png`.

The ink universe uses a grayscale material evaluation of the supplied texture and neutral illumination, then Blender’s native RGB-to-BW compositor with alpha preserved and Standard display transform. The exported PNG was checked pixel by pixel: all pixels have exactly equal R, G and B channels. The future and graffiti versions receive blue window light, magenta/violet room light and subdued warm screen bounce. The quieter watercolor and manuscript environments use softer, less reflective cover stock.

## Verification

`work/qa/desk-universes/magazine-asset-check.json` records all ten image hashes, common placement/corners, source-cover hash, alpha-edge diagnostics and the exact grayscale check. All ten outputs were visually inspected. The book and real contact shadow have generous margin inside the render border. Cycles may leave extremely faint numerical noise in the transparent shadow channel at the crop boundary (mean below 0.2% opacity); this is not a cut-off cast shadow.
