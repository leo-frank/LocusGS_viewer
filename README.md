# LocusGS Viewer

Static GitHub Pages site for interactive visualization of:

- LocusGS scene structure
- self-attention behavior
- TokenGS vs. LocusGS Gaussian organization

## Local Preview

Double-clicking `index.html` with `file://` is supported after generating the offline data bundle:

```bash
python scripts/build_file_protocol_bundle.py
```

That writes `assets/viewer_js/**`, which the page uses automatically under `file://`.

You can still serve the directory over HTTP as before:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

## Contents

- `index.html`
  Main interactive viewer page.
- `LocusGS_radius/`
  LocusGS exported manifests and scene data.
- `tokenGS/`
  TokenGS exported manifests and scene data.

## Interaction

Top section:

- browse scenes
- inspect LocusGS anchors / gaussians / self-attention

Bottom section:

- compare `TokenGS` vs. `LocusGS`
- default view shows only the full Gaussian clouds
- entering a query index highlights the corresponding Gaussian group on both sides

## GitHub Pages

This directory can be used directly as the root of a dedicated GitHub Pages repository.

Expected repo root:

```text
index.html
LocusGS_radius/
tokenGS/
README.md
```

In GitHub Pages settings:

- Source: `Deploy from a branch`
- Branch: `main`
- Folder: `/root`

## Notes

- Under `http://` or `https://`, data is loaded through relative `fetch(...)` paths.
- Under `file://`, data is loaded from generated `assets/viewer_js/**/*.js` payloads instead.
- The current bundle contains a curated subset of representative scenes for lightweight hosting.
