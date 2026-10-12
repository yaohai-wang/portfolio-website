# Retired ten-theme UI sources

These are byte-for-byte snapshots from immediately before the authorized five-theme migration on 2026-10-12. `manifest.json` records the original source paths and SHA256 values for 13 source files and all 10 original SVG textures. They are recovery material, outside the editable/published `dist/` tree.

The live website now has one fixed scene and five UI themes. The archived CSS contains the retired ten-theme selectors alongside their original shared rules; the live CSS keeps only shared rules and the new UI theme layer. Archived JavaScript includes the old appearance adapters, not a separate supported application.

`desk-materials/` contains the original ten SVG decorations. The five still used by BOOM were copied without image changes into `dist/assets/ui-boom/` under the current theme names. Historical complete-scene images are stored separately in `archive/legacy-desk-universes/`.

To inspect a past source, open it here or copy it to a temporary directory. Do not copy this archive into `dist/` or run its scripts in place. Restoring a whole previous application requires its matching source revision and assets; copying a single old stylesheet over the current version is not a supported rollback.
