# Character assets

## Coat direction — 2026-10-10

`dist/assets/character-coat-reference-v2.png` is a generated **2D design reference**, not a 3D model, rig, animation or evidence of final mesh quality. It references the user's supplied cartoon design for identity and the man's black coat / plaid scarf photograph for clothing. It is used only for design review and clearly labelled rendering fallback.

The actual rotatable scene remains built from `dist/character.js`. Geometry, material and movement quality must be judged in the running scene.

Previous `character-approved-poster-v1.png` is retained as the earlier shirt direction, superseded by the coat request.

### Final generation prompt

```text
Create a refined full-body character design reference on transparent background for a personal portfolio's real-time 3D character.
Inputs: Image 1 is the canonical character identity and animated-film style reference. Image 2 is clothing reference ONLY, the MALE person's outfit. Preserve exactly the male cartoon's tousled dark hair, large rounded rectangular black glasses, youthful expressive face and head-to-body proportions from Image 1. Change his outfit to the male's actual dark long wool overcoat, beige/black/red plaid scarf, loose faded light-blue jeans and dark sneakers with subtle burgundy accents from Image 2. One single male character, standing relaxed almost front-facing, arms loosely at his sides with hands entirely visible for modeling reference. No female, no board, no text labels, no interface, no black hole.
The overcoat must have carefully sculpted soft wool folds, double layered broad lapels, front opening with a dark knit top underneath, inset side pockets, button holes, tiny thread seams, realistic cuff thickness; scarf has woven plaid fibers and individual fringe tassels. Keep a beautiful sophisticated feature-animation production render quality, subtle subsurface skin and natural sculpted eyelids and lips, individual strand detail within full volume hair.
Embroider small sophisticated motifs directly into the overcoat fabric, flush stitched thread, NOT glued-on patches or separate circular badges: small understated red AI/chat loop on upper left chest, cream outlined little house on lower left coat, sage botanical sprout on right chest, silver architectural structure on right hem, copper cooking bowl on opposite hem, blue travel mountain near right pocket, small crimson race helmet on right upper sleeve. A tiny four-square INTJ logic motif and a simple ivory education/book motif may appear near lower outer sleeve. Distribute with breathing room. Each motif should be richly stitched yet not dominate face or outfit. No actual brand logos required.
Studio softbox lighting, subtle warm face key and cool edge light, finely resolved materials and smooth silhouette. Whole body and shoes fully visible, centered, 8% margins. Transparent alpha background; no ground plane, no writing, no watermark. This is a 2D DESIGN REFERENCE, not a mesh asset.
```
