(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const menu = $('menu'),
    nav = $('nav');
  function setOpen(open) {
    menu.setAttribute('aria-expanded', open);
    nav.classList.toggle('open', open);
  }
  menu.onclick = () => setOpen(!nav.classList.contains('open'));
  document.addEventListener('click', (e) => {
    if (!menu.contains(e.target)) setOpen(false);
  });
  const links = [...nav.children];
  const sections = links.map((a) => document.querySelector(a.hash));
  function mark() {
    let current = -1;
    const margin = document.querySelector('header').offsetHeight + 65;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= margin) current = i;
    });
    if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 4)
      current = sections.length - 1;
    links.forEach((link, i) => {
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  }
  mark();
  addEventListener('scroll', mark, { passive: true });
  addEventListener('resize', mark);
  const copy = $('copyBib');
  const bib = $('bib');
  if (location.protocol === 'file:') {
    document.querySelector('.bib-actions a').href =
      'data:application/x-bibtex;charset=utf-8,' + encodeURIComponent(bib.textContent + '\n');
  }
  const feedback = copy.querySelector('span');
  let copyTimer;
  copy.onclick = async () => {
    clearTimeout(copyTimer);
    let copied = false;
    try {
      await navigator.clipboard.writeText(bib.textContent);
      copied = true;
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(bib);
      try {
        copied = document.execCommand('copy');
      } catch {}
      if (copied) selection.removeAllRanges();
    }
    feedback.textContent = copied ? 'Copied' : 'Text selected';
    copyTimer = setTimeout(() => {
      feedback.textContent = 'Copy BibTeX';
    }, 2400);
  };
  const demo = document.querySelector('#demo-video video');
  const served = /^https?:$/.test(location.protocol);
  // Simple static servers can return a full response for every byte-range
  // request, which makes seeking unreliable. Keep streaming the long demo
  // when ranges are supported and buffer it on demand otherwise.
  async function prepareDemo() {
    if (!served) return;
    const url = demo.src;
    try {
      const response = await fetch(url, { method: 'HEAD' });
      if (!response.ok || response.headers.get('accept-ranges') === 'bytes') return;
      const movie = await fetch(url);
      if (movie.ok) demo.src = URL.createObjectURL(await movie.blob());
    } catch {
      /* The native player can still try the source URL. */
    }
  }
  // The original file stays intact. Start at the first input views, after
  // the baked-in title screen, with the full timeline still available.
  let prepared;
  demo.addEventListener(
    'loadedmetadata',
    () => {
      if (demo.duration > 4) demo.currentTime = 3.68;
    },
    { once: true },
  );

  function switchVideo(open) {
    $('watch').hidden = open;
    demo.hidden = $('closeVideo').hidden = !open;
    if (!open) {
      demo.pause();
      $('watch').focus({ preventScroll: true });
    } else demo.focus({ preventScroll: true });
    const frame = $('demo-video');
    if (open && (frame.getBoundingClientRect().bottom > innerHeight || frame.getBoundingClientRect().top < 0))
      frame.scrollIntoView({ block: 'start' });
  }
  $('watch').onclick = async () => {
    switchVideo(true);
    prepared ??= prepareDemo();
    await prepared;
    if (!demo.hidden) demo.play().catch(() => {});
  };
  $('closeVideo').onclick = () => switchVideo(false);
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    if (nav.classList.contains('open')) {
      setOpen(false);
      menu.focus();
    } else if (
      !demo.hidden &&
      !document.fullscreenElement &&
      !document.body.classList.contains('expanded') &&
      demo.getBoundingClientRect().bottom > 0
    )
      switchVideo(false);
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting && !document.fullscreenElement) demo.pause();
  }).observe(demo);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // One timeline per group. Load on approach and keep the frame positions aligned.
  function playback(container, controls, init) {
    const button = controls.querySelector('button'),
      slider = controls.querySelector('input'),
      output = controls.querySelector('output');
    let active = [],
      visible = false,
      wantsPlay = !reduce.matches,
      frame = 0,
      started = false,
      generation = 0;
    function show(playing) {
      controls.classList.toggle('playing', playing);
      button.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + button.dataset.title);
    }
    function reflect() {
      const ref = active[0];
      if (!Number.isFinite(ref?.duration)) return;
      slider.value = Math.round((ref.currentTime / ref.duration) * 1000);
      slider.style.setProperty('--progress', slider.value / 10 + '%');
      slider.setAttribute('aria-valuetext', ref.currentTime.toFixed(2) + ' seconds');
      output.textContent = ref.currentTime.toFixed(2) + ' s';
    }
    function tick() {
      const ref = active[0];
      if (!ref || ref.paused) return;
      for (const video of active.slice(1)) {
        if (!video.seeking && Math.abs(video.currentTime - ref.currentTime) > 0.045)
          video.currentTime = ref.currentTime;
      }
      reflect();
      frame = requestAnimationFrame(tick);
    }
    function pause() {
      cancelAnimationFrame(frame);
      active.forEach((video) => video.pause());
      show(false);
    }
    async function syncPlay() {
      const stamp = ++generation;
      pause();
      if (!active.length || !visible || !wantsPlay || document.hidden) return;
      try {
        await Promise.all(active.map((video) => video.play()));
        if (stamp !== generation) return;
        show(true);
        tick();
      } catch {
        if (stamp === generation) {
          pause();
          wantsPlay = false;
        }
      }
    }
    let request;
    async function load(clips) {
      started = true;
      ++generation;
      pause();
      // These short result clips are a few hundred KB each. Buffer the
      // selected clips only, to support scrubbing without HTTP Range.
      request?.abort();
      const controller = (request = new AbortController());
      const { signal } = controller;
      active = [];
      button.disabled = slider.disabled = true;
      output.textContent = 'Loading…';
      const media = await Promise.all(
        clips.map(async ([video, src]) => {
          if (!served || (video.dataset.source === src && video.hasAttribute('src'))) return null;
          video.removeAttribute('src');
          video.load();
          try {
            const response = await fetch(src, { signal });
            return response.ok ? await response.blob() : null;
          } catch {
            return null;
          }
        }),
      );
      if (signal.aborted) return;
      button.disabled = slider.disabled = false;
      active = clips.map(([video, src], index) => {
        video.muted = true;
        video.preload = 'auto';
        const placeholder = $(video.id + 'Placeholder');
        placeholder.style.display = 'none';
        video.onerror = () => {
          if (!active.includes(video)) return;
          pause();
          placeholder.style.display = 'grid';
          output.textContent = 'Unavailable';
        };
        function setStart() {
          if (!active.includes(video)) return;
          if (video.currentTime > 0.005) video.currentTime = 0;
          reflect();
        }
        video.onloadedmetadata = setStart;
        if (video.dataset.source !== src || !video.hasAttribute('src')) {
          if (video.dataset.buffer) URL.revokeObjectURL(video.dataset.buffer);
          video.dataset.buffer = media[index] ? URL.createObjectURL(media[index]) : '';
          video.dataset.source = src;
          video.src = video.dataset.buffer || src;
        } else if (video.readyState >= 1) queueMicrotask(setStart);
        return video;
      });
      slider.value = 0;
      slider.style.setProperty('--progress', '0%');
      output.textContent = '0.00 s';
      syncPlay();
    }
    button.onclick = () => {
      wantsPlay = active[0]?.paused ?? true;
      syncPlay();
    };
    slider.oninput = () => {
      wantsPlay = false;
      ++generation;
      pause();
      for (const video of active)
        if (Number.isFinite(video.duration)) video.currentTime = (video.duration * slider.value) / 1000;
      reflect();
    };
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!started && visible) {
        started = true;
        init(load);
      } else syncPlay();
    }).observe(container);
    document.addEventListener('visibilitychange', syncPlay);

    reduce.addEventListener('change', () => {
      if (reduce.matches) {
        wantsPlay = false;
        syncPlay();
      }
    });
    return load;
  }

  const videoCompareBasePath = './assets/videos/supplementary_videos';

  const videoCompareScenes = [
    'scene_007',
    'scene_008',
    'scene_025',
    'scene_067',
    'scene_072',
    'scene_082',
    'scene_084',
    'scene_108',
    'scene_117',
    'scene_126',
  ].map((sceneId) => ({
    id: sceneId,
    label: sceneId.slice(-3),
    tokenRender: `${videoCompareBasePath}/${sceneId}/tokengs_offical_v4-pred.mp4`,
    anchorRender: `${videoCompareBasePath}/${sceneId}/anchorgs_raidus_finetune_80epochs-pred.mp4`,
    tokenDepth: `${videoCompareBasePath}/${sceneId}/tokengs_offical_v4-depth.mp4`,
    anchorDepth: `${videoCompareBasePath}/${sceneId}/anchorgs_raidus_finetune_80epochs-depth.mp4`,
  }));
  const tabs = $('videoSceneTabs');
  const clips = (scene) => [
    [$('videoTokenRender'), scene.tokenRender],
    [$('videoAnchorRender'), scene.anchorRender],
    [$('videoTokenDepth'), scene.tokenDepth],
    [$('videoAnchorDepth'), scene.anchorDepth],
  ];
  const loadSet = playback(
    document.querySelector('.video-matrix'),
    document.querySelector('#results .timeline'),
    (load) => load(clips(videoCompareScenes[0])),
  );
  function selectScene(id) {
    for (const button of tabs.children) {
      const active = button.dataset.sceneId === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', active);
    }
  }
  for (const scene of videoCompareScenes) {
    const button = document.createElement('button');
    button.className = 'scene-tab';
    button.dataset.sceneId = scene.id;
    const still = document.createElement('img');
    still.src = './assets/figures/scenes/' + scene.id + '.webp';
    still.alt = '';
    still.loading = 'lazy';
    const number = document.createElement('span');
    number.textContent = scene.label;
    button.append(still, number);
    button.setAttribute('aria-label', 'Scene ' + scene.label);
    button.onclick = () => {
      if (button.classList.contains('active')) return;
      selectScene(scene.id);
      loadSet(clips(scene));
    };
    tabs.appendChild(button);
  }
  selectScene(videoCompareScenes[0].id);
})();
