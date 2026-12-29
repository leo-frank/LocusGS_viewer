# LocusGS project page

Open `index.html` in a current WebGL-enabled browser. You can also run `python3 -m http.server 8000 --bind 127.0.0.1` from this folder, then open http://127.0.0.1:8000/. No build or external runtime downloads are needed.

## Page and data

- The player starts the narrated [project video](locusgs-2027.mp4) at the title card. Optional English captions are in `locusgs-2027.en.vtt`. The [previous video](video.mp4) remains available at its original URL.
- The header uses projections of the exported Gaussian centers for scenes 009 and 014. The poster pairs LocusGS renderings with their depth maps from `Figures/rendered_depth.pdf`.
- The page uses a single dark theme. The project name uses #6CAB11. The project name uses Newsreader Italic. The full paper title, author names, affiliation, section headings and introduction also use Newsreader. Controls use Inter. Both variable fonts are bundled locally.
- Progressive refinement uses the first eight images in `Figures/anchor_movements-globalsplat.pdf`, the figure included by `Figures/anchor_movements-globalsplat.tex`. The input JPEGs and lossless WebP exports of the original image/alpha pairs for the initial state and four rounds are in `assets/figures/refinement`. Colors are brightened on screen against the dark background. The sequence shows GlobalSplat with the proposed spatial grounding. The enlarged view steps through the recorded stages without interpolating positions.
- The viewer retains the original Plotly renderer and four visualization modes. Select a scene or enter a token from 0 to 1023. The anchor and Gaussian data are loaded from `assets/data` as JavaScript-wrapped scene exports so they also work without HTTP. No resampling or quantization was applied to the original exports. The full mode shows all 65,536 centers. The contextual background in the group view uses the original subsample.
- The two models have independent query indices. Matching indices need not describe the same region. The clouds share the scene and token selectors. Each has its own camera. Drag, zoom and reset either cloud independently. Changing the selected token preserves both views. The standalone viewer uses the same controls. Use the toolbar or focus a plot and press `+`, `-` or `0` to zoom or reset.
- The Citation section supports copying and downloading the BibTeX entry. Keep its text and `locusgs.bib` in sync if bibliographic details change.
- The Rendering section uses the original 10 sets of color and depth videos. Each group shares a timeline. Scene selectors use stills from the corresponding LocusGS color clips. The clips keep their 7:4 aspect ratio.
- The SVG training plots use logged loss and validation PSNR for both datasets. Values are taken from TensorBoard scalars, keeping the last logged value for each epoch. Missing TokenGS measurements at DL3DV epochs 116–118 are left blank. Epoch −1 contains only LocusGS validation data. The charts show the complete series initially and support manual replay.

## Editing

The entry point is `index.html`. Styles, the viewer, playback controls and both fonts with their licenses are in `assets/ui`. The bundled Plotly library and the rendering clips are from the original project. Keep the relative paths intact.
