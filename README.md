# AnchorGS Viewer

Static GitHub Pages site for interactive visualization of:

- AnchorGS scene structure
- self-attention behavior
- TokenGS vs. AnchorGS Gaussian organization

## Local Preview

Open this directory through a local HTTP server. Do not double-click `index.html` with `file://`.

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
- `anchorgs_radius/`
  AnchorGS exported manifests and scene data.
- `tokenGS/`
  TokenGS exported manifests and scene data.

## Interaction

Top section:

- browse scenes
- inspect AnchorGS anchors / gaussians / self-attention

Bottom section:

- compare `TokenGS` vs. `AnchorGS`
- default view shows only the full Gaussian clouds
- entering a query index highlights the corresponding Gaussian group on both sides

## GitHub Pages

This directory can be used directly as the root of a dedicated GitHub Pages repository.

Expected repo root:

```text
index.html
anchorgs_radius/
tokenGS/
README.md
```

In GitHub Pages settings:

- Source: `Deploy from a branch`
- Branch: `main`
- Folder: `/root`

## Notes

- Data is loaded through relative `fetch(...)` paths.
- Because of that, the site must be served over `http://` or `https://`.
- The current bundle contains a curated subset of representative scenes for lightweight hosting.
