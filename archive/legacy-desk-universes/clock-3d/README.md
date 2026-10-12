# Live-screen weather clock

Original rounded clock geometry based on the supplied reference. The housing,
capsule SNOOZE control, thin metal lip, blank black glass and contact feet are native
Blender meshes. No digits, weather icons or date are baked into the screen.

- Source: `art/desk-study/build_weather_clock.py`
- Editable model: `art/desk-study/weather-clock.blend`
- Reference: `art/desk-study/references/weather-clock-reference.jpg`
- Procedural painting definitions: shader definitions from `sculpt_spider_v3.py`
  are loaded through an AST selection; its scene-building code is not executed.
- Size: 761 × 566 RGBA, rendered at 3× the original desk resolution.

The ten variants use real material differences: pigment pooling and paper grain,
shadow halftone dots, torn print marks, decorative engraving, crosshatched ink,
spray flecks and registration strokes. They retain exactly the same geometry and
screen projection. The future housing uses a dark berry upper surface, cyan side
reflection and purple shadows to match its surrounding desk lighting.

Place the PNG in the full scene with:

```css
left: 42%;
top: 64%;
width: 16%;
height: 19%;
```

The live screen uses a 300 × 135 logical rectangle with these full-scene percentage
corners, in clockwise order:

```json
[[46.75123990,70.84544003],[54.71857190,68.61894131],
 [54.69007492,74.83574748],[46.77144885,77.23555863]]
```

Use rounded clipping and padding on the live screen to follow its rounded glass.
Each style's JSON repeats the stable placement and records its surface technique.
The object covers the original digital clock. Other desk objects are unchanged.

Run Blender with `--python art/desk-study/build_weather_clock.py -- all` to render
all variants, a style ID to render one, or `layout` to write projection metadata
without rendering. Transparent edge cleanup is part of the native compositor.
