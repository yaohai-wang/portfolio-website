# Physical desk camera

Original Nikon D5600-inspired geometry built in Blender from the user-supplied
photograph as a visual reference. Only the DSLR and its attached zoom lens are
included. The bag, loose lens, batteries and sale label are excluded.

- Editable source: `art/desk-study/build_nikon_camera.py`
- Editable scene: `art/desk-study/nikon-d5600-desk.blend`
- User photograph retained at `art/desk-study/references/nikon-d5600-reference.jpg`.
- Ten RGBA variants use exactly the same mesh, lens, placement and image crop.
- Original wide scene camera: position `(-1.9, -3.25, 2.10)`, target
  `(0.06, 0.16, 1.20)`, 54 mm lens.
- Native Cycles shadow catcher supplies the contact shadow; no CSS shadow needed.
- Render size is 799 × 572 at three times the original scene resolution.

Apply every image to the same scene-relative rectangle:

```css
left: 5.2%;
top: 67.8%;
width: 16.8%;
height: 19.2%;
```

Actual camera click target in full-scene percentages:

```json
{"left":10.20035,"top":72.59870,"width":6.45258,"height":9.31812}
```

The camera rests on the free desk surface to the left and behind the coffee,
leaving the keyboard, coffee, notebook, laptop and magazine in their original
positions. The body geometry includes a raised pentaprism, Nikon and D5600 labels,
signature red grip accent, pebbled grip, shutter and power controls, exposure dial,
hotshoe, lens rings, physical ribbing and coated front glass. The monochrome
variant is converted in Blender's native compositor with alpha preserved.

Run Blender in background mode with `--python art/desk-study/build_nikon_camera.py
-- all` to rebuild, or pass one style ID after `--`.
