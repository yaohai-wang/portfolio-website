# Retired ten-style desk artwork

The 2026-10-12 migration retires the original ten complete-scene art variants
from the website. The current product is one fixed scene with five UI themes.
This archive is outside `dist/`, is not ignored by Git, and is never copied by
the Pages build. It is retained with the repository for recovery.

`legacy-desk-universes/` contains all 204 files formerly under
`dist/assets/desk-universes/`, byte-for-byte. The adjacent
`legacy-desk-universes-manifest.json` records every relative path, byte count and
SHA256. The original archive totals 237,903,490 bytes; 196 non-Markdown files
formerly contributed 237,879,567 bytes to the publish directory.

The still-approved `kai-backgrounds/01-watercolor.png` is copied without
re-encoding to `dist/assets/desk-current/watercolor-window-original.png`
(2,478,002 bytes, SHA256
`0e5c69b9722fc1cc9b239bc05f7444afdb93c4a0ce0baeed45c257fa0b3783b1`).
The current scene, current mask, repaired window image, model and projection
coordinates remain unchanged. Retiring the other public legacy assets removes
235,401,565 bytes (224.50 MiB) from the publish package; this is not a claim
about the bytes downloaded on the first page load.

## Authoring paths

The active `art/desk-study/export_web_preview.py` writes only the current
`desk-current` assets and layout. Its protected-files inventory now covers the
archive and the active original watercolor copy.

The following historical renderers now default to
`archive/legacy-desk-universes-generated/`, so rerunning an old renderer neither
reintroduces retired files into `dist/` nor overwrites archived originals:

- `build_nikon_camera.py`: `nikon-camera/`
- `build_weather_clock.py`: `clock-3d/`
- `build_magazine.py`: `magazine-3d/`
- `sculpt_spider.py`, `sculpt_spider_v2.py`, `sculpt_spider_v3.py`: their matching sculpture directories
- `render_unified.py`: `unified-scene/`
- `render_window_mask.py`: `approved-window-alpha-v2.png`

Their model and rendering algorithms are unchanged. Historical
`validate_unified_scene.py` reads its old mask and render manifest from this
original archive. It does not represent the current webpage mask check;
`tests/desk-window-mask.test.mjs` verifies the current 1600 × 1000 RGBA mask.

## Verify and recover

From the project root, verify archived files and the retained watercolor copy:

```sh
python3 - <<'PY'
from pathlib import Path
import hashlib, json
m = json.loads(Path('archive/legacy-desk-universes-manifest.json').read_text())
root = Path(m['archiveDirectory'])
for name, expected in m['files'].items():
    data = (root / name).read_bytes()
    assert len(data) == expected['bytes'], name
    assert hashlib.sha256(data).hexdigest() == expected['sha256'], name
for copy in m['retainedPublicCopies']:
    assert hashlib.sha256(Path(copy['publicFile']).read_bytes()).hexdigest() == copy['sha256']
print(f"Verified {len(m['files'])} archived files and the active watercolor copy.")
PY
```

For recovery, copy the archive into a new local directory, preserving its
relative paths. Do not move away or overwrite this original archive. A complete
historical public restoration would additionally require restoring the old
entry code, masks, layout and CSS together; merely copying the images into
`dist/` does not restore the former application. `scripts/build-pages.mjs`
deliberately rejects retired directories and stale public references until a
future explicit product decision changes that rule.

Migration evidence and pre-edit source snapshots are in the ignored local
`work/qa/legacy-retirement/` directory. The portable recovery inventory above is
kept in this tracked archive directory, not only in that local QA directory.
