(() => {
  'use strict';
  const dialog = document.getElementById('refineDialog');
  const frames = [...document.querySelectorAll('.refine-steps button')];
  const track = document.getElementById('refineTrack');
  const stage = document.getElementById('refineFocus');
  const title = document.getElementById('refineTitle');
  const last = frames.length - 1;
  let index = 0;
  function show(i) {
    index = (i + frames.length) % frames.length;
    const current = frames[index];
    title.textContent = current.querySelector('.refine-label').textContent;
    stage.replaceChildren(current.querySelector('.refine-media').cloneNode(true));
    [...track.children].forEach((button, j) => button.setAttribute('aria-pressed', j === index));
  }
  function open(i) {
    show(i);
    dialog.showModal();
  }
  frames.forEach((frame, i) => {
    frame.onclick = () => open(i);
    const step = document.createElement('button');
    step.type = 'button';
    step.title = frame.querySelector('.refine-label').textContent;
    step.setAttribute('aria-label', step.title);
    step.onclick = () => show(i);
    track.appendChild(step);
  });
  document.getElementById('refinePrev').onclick = () => show(index - 1);
  document.getElementById('refineNext').onclick = () => show(index + 1);
  document.getElementById('refineDismiss').onclick = () => dialog.close();
  dialog.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const steps = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last };
    if (!Object.hasOwn(steps, e.key)) return;
    e.preventDefault();
    show(steps[e.key]);
    if (track.contains(e.target)) track.children[index].focus();
  };
  dialog.onclick = (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  };
})();
