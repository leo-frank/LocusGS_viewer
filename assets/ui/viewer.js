(() => {
  'use strict';
  const el = Object.fromEntries([...document.querySelectorAll('[id]')].map((x) => [x.id, x]));
  const modes = {
    gaussians: 'Gaussian cloud',
    anchors: 'Spatial anchors',
    'anchor-gs': 'Gaussian group',
    selfattn: 'Self-attention',
  };
  const state = {
    mode: 'gaussians',
    queryIdx: 666,
    topk: 16,
    sceneData: null,
    compare: { queryIdx: null },
    toggles: { cams: true, allAnchors: true, allGs: true, radius: false },
  };
  const names = {
    '000': 'Museum',
    '001': 'Winter garden',
    '005': 'Banquet hall',
    '007': 'Carousel',
    '009': 'Sculpture lawn',
    '014': 'Glass façade',
    '066': 'Entrance',
    129: 'Topiary',
  };
  const defaultMainSceneId = 'scene_00001';
  const cache = new Map();
  // The script wrapper lets the original scene exports load from file: and HTTP.
  function load(path, library = false) {
    if (cache.has(path)) return cache.get(path);
    const task = new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = path;
      tag.onload = () => {
        tag.remove();
        const payload = library ? window.Plotly : tag.payload;
        if (payload) resolve(payload);
        else reject(new Error('Missing scene data'));
      };
      tag.onerror = () => {
        tag.remove();
        reject(new Error('Unable to load ' + path));
      };
      document.head.appendChild(tag);
    });
    cache.set(path, task);
    if (cache.size > 7) cache.delete(cache.keys().next().value);
    task.catch(() => cache.delete(path));
    return task;
  }
  const scene = (model, sceneId) => load('./assets/data/' + model + '/' + sceneId + '/scene.js');
  function plotly() {
    if (window.Plotly) return window.Plotly;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) throw new Error('WebGL unavailable');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return load('./assets/plotly-2.35.2.min.js', true);
  }
  const clampQuery = (q, count = 1024) => Math.min(count - 1, Math.max(0, Math.trunc(Number(q) || 0)));
  const getPlotColors = () => ({
    text: getComputedStyle(document.body).getPropertyValue('--ink'),
    outline: 'transparent',
    colorbarBg: 'transparent',
  });
  function setMode(mode) {
    state.mode = mode;
    el.viewerTitle.textContent = modes[mode];
    for (const button of el.modeGroup.children) {
      const active = button.dataset.mode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active);
    }
    el.topkGroup.classList.toggle('hidden', mode !== 'selfattn');
    el.toggleRowAllAnchors.hidden = el.toggleRowAllGs.hidden = mode !== 'anchor-gs';
    el.toggleRowRadius.hidden = !['anchor-gs', 'anchors'].includes(mode);
    renderPlot();
  }
  function selectToken(q) {
    state.queryIdx = clampQuery(q, state.sceneData?.num_anchors);
    el.anchorInput.value = state.queryIdx;
    if (['gaussians', 'anchors'].includes(state.mode)) setMode('anchor-gs');
    else renderPlot();
  }

  function makeCameraWireframe(c2w, scale = 0.05) {
    const pts = [
      [0.0, 0.0, 0.0],
      [-0.5 * scale, -0.5 * scale, 1.0 * scale],
      [0.5 * scale, -0.5 * scale, 1.0 * scale],
      [0.5 * scale, 0.5 * scale, 1.0 * scale],
      [-0.5 * scale, 0.5 * scale, 1.0 * scale],
    ];
    const ptsWorld = pts.map((p) => {
      const x = c2w[0][0] * p[0] + c2w[0][1] * p[1] + c2w[0][2] * p[2] + c2w[0][3];
      const y = c2w[1][0] * p[0] + c2w[1][1] * p[1] + c2w[1][2] * p[2] + c2w[1][3];
      const z = c2w[2][0] * p[0] + c2w[2][1] * p[1] + c2w[2][2] * p[2] + c2w[2][3];
      return [x, y, z];
    });
    return ptsWorld;
  }

  function addCameraTraces(data, c2w, color = '#4E79A7', showLegend = false) {
    const [o, tl, tr, br, bl] = makeCameraWireframe(c2w, 0.05);
    const edges = [
      [o, tl],
      [o, tr],
      [o, br],
      [o, bl],
      [tl, tr],
      [tr, br],
      [br, bl],
      [bl, tl],
    ];
    const xs = [],
      ys = [],
      zs = [];
    edges.forEach(([a, b]) => {
      xs.push(a[0], b[0], null);
      ys.push(a[1], b[1], null);
      zs.push(a[2], b[2], null);
    });
    data.push({
      type: 'scatter3d',
      mode: 'lines',
      x: xs,
      y: ys,
      z: zs,
      line: { color, width: 4 },
      hoverinfo: 'skip',
      showlegend: showLegend,
      name: 'Input cameras',
    });
  }

  function addContextAnchors(data, scene) {
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: scene.all_anchor_xyz.map((p) => p[0]),
      y: scene.all_anchor_xyz.map((p) => p[1]),
      z: scene.all_anchor_xyz.map((p) => p[2]),
      marker: { size: 4.3, color: '#98a4aa', opacity: 1 },
      hoverinfo: 'skip',
      showlegend: false,
    });
  }

  function addContextGs(data, scene) {
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: scene.all_gs_context_xyz.map((p) => p[0]),
      y: scene.all_gs_context_xyz.map((p) => p[1]),
      z: scene.all_gs_context_xyz.map((p) => p[2]),
      marker: {
        size: 2,
        color: scene.all_gs_context_rgb.map(
          (rgb) => `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`,
        ),
        opacity: 0.22,
      },
      hoverinfo: 'skip',
      showlegend: false,
    });
  }

  function addQueryAnchor(data, scene, queryIdx) {
    const q = scene.all_anchor_xyz[queryIdx];
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: [q[0]],
      y: [q[1]],
      z: [q[2]],
      marker: {
        size: 10,
        color: '#E15759',
        opacity: 1,
        symbol: 'circle',
        line: { color: 'black', width: 2 },
      },
      hovertemplate: `query anchor ${queryIdx}<extra></extra>`,
      showlegend: false,
    });
  }

  function childGsForQuery(scene, queryIdx) {
    const xs = [],
      ys = [],
      zs = [];
    const owner = scene.gs_owner_anchor_idx || scene.gs_owner_token_idx || scene.gs_owner_idx;
    if (!owner) return { xs, ys, zs };
    for (let i = 0; i < owner.length; i += 1) {
      if (owner[i] === queryIdx) {
        xs.push(scene.all_gs_xyz[i][0]);
        ys.push(scene.all_gs_xyz[i][1]);
        zs.push(scene.all_gs_xyz[i][2]);
      }
    }
    return { xs, ys, zs };
  }

  function addQueryGs(data, scene, queryIdx) {
    const gs = childGsForQuery(scene, queryIdx);
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: gs.xs,
      y: gs.ys,
      z: gs.zs,
      marker: { size: 4, color: '#F28E2B', opacity: 0.9 },
      hoverinfo: 'skip',
      showlegend: false,
    });
  }

  function addAnchorRadius(data, scene, queryIdx) {
    if (!scene.anchor_radius) return;
    const q = scene.all_anchor_xyz[queryIdx];
    const radius = scene.anchor_radius[queryIdx];
    const nTheta = 28;
    const nPhi = 16;
    const xs = [];
    const ys = [];
    const zs = [];
    const iIdx = [];
    const jIdx = [];
    const kIdx = [];
    for (let pi = 0; pi < nPhi; pi += 1) {
      const phi = (Math.PI * pi) / (nPhi - 1);
      for (let ti = 0; ti < nTheta; ti += 1) {
        const theta = (2 * Math.PI * ti) / (nTheta - 1);
        xs.push(q[0] + radius * Math.sin(phi) * Math.cos(theta));
        ys.push(q[1] + radius * Math.sin(phi) * Math.sin(theta));
        zs.push(q[2] + radius * Math.cos(phi));
      }
    }
    for (let pi = 0; pi < nPhi - 1; pi += 1) {
      for (let ti = 0; ti < nTheta - 1; ti += 1) {
        const a = pi * nTheta + ti;
        const b = a + 1;
        const c = a + nTheta;
        const d = c + 1;
        iIdx.push(a, a);
        jIdx.push(c, d);
        kIdx.push(d, b);
      }
    }
    data.push({
      type: 'mesh3d',
      x: xs,
      y: ys,
      z: zs,
      i: iIdx,
      j: jIdx,
      k: kIdx,
      opacity: 0.24,
      color: 'rgba(225,87,89,0.30)',
      hovertemplate: `anchor radius=${radius.toFixed(4)}<extra></extra>`,
      flatshading: false,
      lighting: {
        ambient: 0.8,
        diffuse: 0.45,
        fresnel: 0.08,
        roughness: 0.95,
        specular: 0.05,
      },
      lightposition: { x: 200, y: 200, z: 200 },
    });
  }

  function addAllAnchorsMode(data, scene) {
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: scene.all_anchor_xyz.map((p) => p[0]),
      y: scene.all_anchor_xyz.map((p) => p[1]),
      z: scene.all_anchor_xyz.map((p) => p[2]),
      marker: { size: 4.1, color: '#c5ed9e', opacity: 0.72 },
      hoverinfo: 'skip',
      showlegend: false,
    });
  }

  function addAllGaussiansMode(data, scene) {
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: scene.all_gs_xyz.map((p) => p[0]),
      y: scene.all_gs_xyz.map((p) => p[1]),
      z: scene.all_gs_xyz.map((p) => p[2]),
      marker: {
        size: 2,
        color: scene.all_gs_rgb.map(
          (rgb) => `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`,
        ),
        opacity: 0.92,
      },
      hoverinfo: 'skip',
      showlegend: false,
    });
  }

  function addSelfAttnMode(data, scene, queryIdx, topk) {
    const plotColors = getPlotColors();
    const q = scene.all_anchor_xyz[queryIdx];
    const ids = scene.self_topk_ids[queryIdx].slice(0, topk);
    const w = scene.self_topk_weights[queryIdx].slice(0, topk);
    const minW = Math.min(...w);
    const maxW = Math.max(...w);
    const wn = w.map((v) => (v - minW) / (maxW - minW + 1e-8));

    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: ids.map((i) => scene.all_anchor_xyz[i][0]),
      y: ids.map((i) => scene.all_anchor_xyz[i][1]),
      z: ids.map((i) => scene.all_anchor_xyz[i][2]),
      marker: {
        size: wn.map((v) => 5 + 8 * v),
        color: w,
        colorscale: 'Plasma',
        opacity: 0.95,
        colorbar: {
          orientation: 'h',
          thickness: 9,
          len: el.plotlyViewer.clientWidth < 540 ? 0.49 : 0.28,
          x: 0.97,
          xanchor: 'right',
          y: 0.09,
          yanchor: 'bottom',
          tickfont: { color: plotColors.text, size: 10 },
          outlinecolor: plotColors.outline,
          outlinewidth: 1,
          bgcolor: plotColors.colorbarBg,
        },
      },
      text: ids.map((id, idx) => `id=${id}, attn=${w[idx].toFixed(5)}`),
      hovertemplate: '%{text}<extra></extra>',
      showlegend: false,
    });

    ids.forEach((id, idx) => {
      const p = scene.all_anchor_xyz[id];
      data.push({
        type: 'scatter3d',
        mode: 'lines',
        x: [q[0], p[0]],
        y: [q[1], p[1]],
        z: [q[2], p[2]],
        line: {
          color: `rgba(225,87,89,${(0.42 + 0.48 * wn[idx]).toFixed(3)})`,
          width: 2.2 + 4.8 * wn[idx],
        },
        hoverinfo: 'skip',
        showlegend: false,
      });
    });
  }

  function buildData() {
    const scene = state.sceneData;
    const queryIdx = state.queryIdx;
    const data = [];

    if (state.toggles.cams) {
      scene.c2w_input.forEach((c2w, idx) => addCameraTraces(data, c2w, '#a6d2ff', idx === 0));
    }

    if (state.mode === 'anchors') {
      addAllAnchorsMode(data, scene);
      if (state.toggles.radius) addAnchorRadius(data, scene, queryIdx);
    } else if (state.mode === 'gaussians') {
      addAllGaussiansMode(data, scene);
    } else if (state.mode === 'anchor-gs') {
      if (state.toggles.allGs) addContextGs(data, scene);
      if (state.toggles.allAnchors) addContextAnchors(data, scene);
      addQueryGs(data, scene, queryIdx);
      addQueryAnchor(data, scene, queryIdx);
      if (state.toggles.radius) addAnchorRadius(data, scene, queryIdx);
    } else if (state.mode === 'selfattn') {
      addContextAnchors(data, scene);
      addSelfAttnMode(data, scene, queryIdx, state.topk);
      addQueryAnchor(data, scene, queryIdx);
      addQueryGs(data, scene, queryIdx);
    }

    return data;
  }

  function buildCompareData(scene, queryIdx) {
    const data = [];
    data.push({
      type: 'scatter3d',
      mode: 'markers',
      x: scene.all_gs_xyz.map((p) => p[0]),
      y: scene.all_gs_xyz.map((p) => p[1]),
      z: scene.all_gs_xyz.map((p) => p[2]),
      marker: {
        size: 2,
        color: scene.all_gs_rgb.map(
          (rgb) => `rgb(${Math.round(rgb[0] * 255)}, ${Math.round(rgb[1] * 255)}, ${Math.round(rgb[2] * 255)})`,
        ),
        opacity: queryIdx === null ? 0.88 : 0.24,
      },
      hoverinfo: 'skip',
      showlegend: false,
    });

    if (Number.isInteger(queryIdx) && queryIdx >= 0) {
      const gs = childGsForQuery(scene, queryIdx);
      data.push({
        type: 'scatter3d',
        mode: 'markers',
        x: gs.xs,
        y: gs.ys,
        z: gs.zs,
        marker: {
          size: 4.6,
          color: '#F28E2B',
          opacity: 0.92,
        },
        hovertemplate: `query=${queryIdx}<extra></extra>`,
        showlegend: false,
      });
    }
    return data;
  }

  // Keep identical scene axes across modes. Plotly otherwise fits the
  // viewport to a single selected group when the context is turned off.
  const extents = new WeakMap();
  function bounds(scene) {
    if (!extents.has(scene)) {
      const limits = Array.from({ length: 3 }, () => [0, 0]);
      for (const p of scene.all_gs_xyz) {
        for (let i = 0; i < 3; i++) {
          limits[i][0] = Math.min(limits[i][0], p[i]);
          limits[i][1] = Math.max(limits[i][1], p[i]);
        }
      }
      extents.set(scene, limits);
    }
    return extents.get(scene);
  }
  const originalCamera = () => ({
    eye: { x: 0.51, y: -0.46, z: -1.16 },
    up: { x: 0, y: -1, z: 0 },
    center: { x: 0, y: 0, z: 0 },
  });
  function startCamera(plot) {
    const view = originalCamera();
    const ratio = plot.clientWidth / Math.max(1, plot.clientHeight);
    const scale = (plot === el.plotlyViewer ? 1 : 1.25) * Math.max(1, 1.1 / ratio);
    for (const axis in view.eye) view.eye[axis] *= scale;
    return view;
  }
  function layout(scene, camera) {
    const bg = 'rgba(0,0,0,0)';
    const axis = (i) => ({ visible: false, showbackground: false, autorange: false, range: bounds(scene)[i] });
    return {
      paper_bgcolor: bg,
      plot_bgcolor: bg,
      showlegend: false,
      margin: { l: 0, r: 0, t: 0, b: 0 },
      uirevision: scene.scene_id,
      scene: {
        xaxis: axis(0),
        yaxis: axis(1),
        zaxis: axis(2),
        bgcolor: bg,
        aspectmode: 'data',
        dragmode: 'orbit',
        camera: camera || originalCamera(),
      },
    };
  }
  const config = { displayModeBar: false, responsive: true, scrollZoom: false, showTips: false };
  const cameras = new WeakMap();
  let mainLoad = 0,
    pairLoad = 0,
    pairVisible = false;
  const pair = [el.comparePlotTokenGS, el.comparePlotLocusGS];
  const applying = new WeakSet();
  async function applyCamera(plot, camera) {
    if (!plot.data) return;
    applying.add(plot);
    try {
      await Plotly.relayout(plot, { 'scene.camera': structuredClone(camera) });
    } finally {
      applying.delete(plot);
    }
  }
  function setCamera(plot, camera) {
    cameras.set(plot, camera);
    requestAnimationFrame(() => {
      if (cameras.get(plot) === camera) applyCamera(plot, camera);
    });
  }
  function zoom(plot, factor) {
    const camera = cameras.get(plot);
    if (!camera) return;
    const { x, y, z } = camera.eye;
    const radius = Math.hypot(x, y, z);
    if (!radius) return;
    const scale = Math.max(0.12, Math.min(8, radius * factor)) / radius;
    setCamera(plot, { ...camera, eye: { x: x * scale, y: y * scale, z: z * scale } });
  }
  function resetCamera(plot) {
    setCamera(plot, startCamera(plot));
  }
  function observeSize(plot) {
    new ResizeObserver(() => {
      if (plot.data && plot.clientWidth) Plotly.Plots.resize(plot).catch(() => {});
    }).observe(plot);
  }
  function renderPlot() {
    const data = state.sceneData;
    if (!data) return;
    const radius = state.toggles.radius && !el.toggleRowRadius.hidden;
    el.legendLeft.hidden = !radius && state.mode !== 'anchor-gs';
    el.tokenLegend.hidden = state.mode !== 'anchor-gs';
    el.radiusLegend.hidden = !radius;
    if (radius) el.radiusLegend.textContent = 'r = ' + data.anchor_radius[state.queryIdx].toFixed(4);
    return Plotly.react(el.plotlyViewer, buildData(), layout(data, cameras.get(el.plotlyViewer)), config);
  }
  function renderComparePlots() {
    const { tokenScene, anchorScene, queryIdx } = state.compare;
    if (!tokenScene) return;
    const data = [tokenScene, anchorScene];
    return Promise.all(
      pair.map((plot, i) =>
        Plotly.react(plot, buildCompareData(data[i], queryIdx), layout(data[i], cameras.get(plot)), config),
      ),
    );
  }
  function setStatus(box, error) {
    box.hidden = false;
    box.textContent = !error
      ? 'Loading scene…'
      : error.message === 'WebGL unavailable'
        ? 'Enable WebGL to view this scene.'
        : 'Scene unavailable. Try another scene.';
    if (error) console.error(error);
  }
  function bindCamera(plot) {
    observeSize(plot);
    function track(event) {
      if (!applying.has(plot) && event['scene.camera']) cameras.set(plot, event['scene.camera']);
    }
    const controls = plot.closest('.compare-card')?.querySelector('.bar-tools');
    if (controls) {
      controls.onclick = (event) => {
        const action = event.target.closest('button')?.dataset.camera;
        if (action === 'reset') resetCamera(plot);
        if (action === 'in' || action === 'out') zoom(plot, action === 'in' ? 0.8 : 1.25);
      };
    }
    plot.on('plotly_relayouting', track);
    plot.on('plotly_relayout', track);
    plot.addEventListener(
      'wheel',
      (event) => {
        if (!event.deltaY || !plot.data || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        event.stopPropagation();
        const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? plot.clientHeight : 1;
        const delta = Math.max(-300, Math.min(300, event.deltaY * unit));
        zoom(plot, Math.exp(delta * 0.00165));
      },
      { passive: false, capture: true },
    );
    plot.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') zoom(plot, 0.8);
      else if (e.key === '-' || e.key === '_') zoom(plot, 1.25);
      else if (e.key === '0') resetCamera(plot);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }
  async function loadScene(follow = true) {
    const request = ++mainLoad;
    const id = el.sceneSelect.value;
    if (!id) return;
    setStatus(el.bootStatus);
    el.scenePreview.alt = 'Four views of the ' + names[id.slice(-3)].toLowerCase();
    el.scenePreview.src = './assets/viewer/LocusGS_radius/' + id + '/preview.png';
    if (follow) {
      el.compareScene.value = id;
      if (pairVisible) loadCompareData();
    }
    try {
      const [data] = await Promise.all([scene('LocusGS_radius', id), plotly()]);
      if (request !== mainLoad) return;
      state.sceneData = data;
      el.statAnchors.textContent = data.num_anchors.toLocaleString('en-US');
      el.statGaussians.textContent = data.all_gs_xyz.length.toLocaleString('en-US');
      el.topkRange.max = data.self_topk_ids[0].length;
      el.topkValue.textContent = el.topkRange.value;
      state.topk = Number(el.topkRange.value);
      cameras.set(el.plotlyViewer, startCamera(el.plotlyViewer));
      await renderPlot();
      if (request !== mainLoad) return;
      if (!el.plotlyViewer.dataset.bound) {
        bindCamera(el.plotlyViewer);
        el.plotlyViewer.dataset.bound = 'true';
      }
      el.bootStatus.hidden = true;
    } catch (error) {
      if (request === mainLoad) setStatus(el.bootStatus, error);
    }
  }
  async function loadCompareData() {
    const request = ++pairLoad;
    const id = el.compareScene.value;
    if (!id) return;
    setStatus(el.compareStatus);
    try {
      const [tokenScene, anchorScene] = await Promise.all([
        scene('tokenGS', id),
        scene('LocusGS_radius', id),
        plotly(),
      ]);
      if (request !== pairLoad) return;
      Object.assign(state.compare, { tokenScene, anchorScene });
      for (const plot of pair) cameras.set(plot, startCamera(plot));
      await renderComparePlots();
      if (request !== pairLoad) return;
      if (!pair[0].dataset.bound) {
        pair.forEach(bindCamera);
        pair[0].dataset.bound = 'true';
      }
      el.compareStatus.hidden = true;
    } catch (error) {
      if (request === pairLoad) setStatus(el.compareStatus, error);
    }
  }
  function changeQuery(raw) {
    const str = String(raw).trim();
    const max = Math.min(
      state.compare.tokenScene?.num_tokens || 1024,
      state.compare.anchorScene?.num_anchors || 1024,
    );
    const query = str === '' || !Number.isFinite(+str) ? null : clampQuery(+str, max);
    el.compareQueryInput.value = query ?? '';
    state.compare.queryIdx = query;
    renderComparePlots();
  }
  function toggleExpanded(active) {
    document.body.classList.toggle('expanded', active);
    document
      .querySelectorAll('header,.hero,main>.part:not(#viewer),footer')
      .forEach((el) => (el.inert = active));
    el.expand.setAttribute('aria-pressed', active);
    el.expand.setAttribute('aria-label', active ? 'Exit expanded view' : 'Expand viewer');
    el.expand.title = el.expand.getAttribute('aria-label');
    el.expand.focus({ preventScroll: true });
    if (!active) el.viewer.scrollIntoView({ behavior: 'instant' });
  }
  function attachEvents() {
    el.sceneSelect.onchange = () => loadScene();
    el.compareScene.onchange = loadCompareData;
    el.anchorInput.onchange = (e) => selectToken(e.target.value);
    el.randomBtn.onclick = () => selectToken(Math.floor(Math.random() * 1024));
    el.prevBtn.onclick = () => selectToken(state.queryIdx - 1);
    el.nextBtn.onclick = () => selectToken(state.queryIdx + 1);
    el.modeGroup.onclick = (e) => {
      const button = e.target.closest('button');
      if (button) setMode(button.dataset.mode);
    };
    el.topkRange.oninput = (e) => {
      state.topk = Number(e.target.value);
      el.topkValue.textContent = state.topk;
      renderPlot();
    };
    for (const key of Object.keys(state.toggles)) {
      const box = el['toggle' + key[0].toUpperCase() + key.slice(1)];
      state.toggles[key] = box.checked;
      box.onchange = () => {
        state.toggles[key] = box.checked;
        renderPlot();
      };
    }
    el.compareQueryInput.onchange = (e) => changeQuery(e.target.value);
    el.clearCompare.onclick = () => changeQuery('');
    el.randomCompare.onclick = () => changeQuery(Math.floor(Math.random() * 1024));
    for (const input of [el.compareQueryInput, el.anchorInput])
      input.onkeydown = (e) => {
        if (e.key === 'Enter') input.blur();
      };
    el.reset.onclick = () => resetCamera(el.plotlyViewer);
    el.zoomIn.onclick = () => zoom(el.plotlyViewer, 0.8);
    el.zoomOut.onclick = () => zoom(el.plotlyViewer, 1.25);
    el.expand.onclick = () => toggleExpanded(!document.body.classList.contains('expanded'));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && document.body.classList.contains('expanded')) toggleExpanded(false);
    });
  }
  function onceNear(element, callback) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          callback();
        }
      },
      { rootMargin: '170px' },
    );
    observer.observe(element);
  }
  async function boot() {
    setMode('gaussians');
    changeQuery('');
    attachEvents();
    const manifest = await load('./assets/data/LocusGS_radius/manifest.js');
    for (const entry of manifest.scenes) {
      const id = entry.scene_id,
        number = id.slice(-3);
      for (const menu of [el.sceneSelect, el.compareScene]) {
        menu.add(new Option(names[number] + ' · ' + number, id));
      }
    }
    el.sceneSelect.value = el.compareScene.value = defaultMainSceneId;
    onceNear(el.plotlyViewer, () => {
      if (!mainLoad) loadScene(false);
    });
    onceNear(el.cloudPair, () => {
      pairVisible = true;
      if (!pairLoad) loadCompareData();
    });
  }
  boot().catch((error) => setStatus(el.bootStatus, error));
})();
