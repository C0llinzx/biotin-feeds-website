(() => {
  const gallery = document.querySelector('.event-gallery');
  if (!gallery) return;

  const viewport = gallery.querySelector('.event-gallery-window');
  const original = gallery.querySelector('.event-gallery-set');
  const toggle = gallery.querySelector('.event-gallery-toggle');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const repeat = original.cloneNode(true);
  repeat.setAttribute('aria-hidden', 'true');
  repeat.inert = true;

  const pixelsPerSecond = 32;
  let loopWidth = 0;
  let position = 0;
  let frame = 0;
  let previousTime = null;
  let onscreen = false;
  let paused = false;
  let hovered = false;
  let focused = false;

  function advance(time) {
    // Keep fractional positions so slow scrolling remains steady on high-refresh displays.
    const elapsed = previousTime === null ? 0 : Math.min(time - previousTime, 32);
    previousTime = time;
    position = (position + pixelsPerSecond * elapsed / 1000) % loopWidth;
    viewport.scrollLeft = position;
    frame = requestAnimationFrame(advance);
  }

  function updatePlayback() {
    const play = onscreen && loopWidth > 0 && !reducedMotion.matches && !paused && !hovered && !focused;
    if (play && !frame) {
      position = viewport.scrollLeft % loopWidth;
      previousTime = null;
      frame = requestAnimationFrame(advance);
    } else if (!play && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function measure() {
    loopWidth = repeat.isConnected ? repeat.offsetLeft - original.offsetLeft : 0;
    updatePlayback();
  }

  function setPaused(value) {
    paused = value;
    toggle.textContent = paused ? 'Play photos' : 'Pause photos';
    updatePlayback();
  }

  function syncMotionPreference() {
    if (reducedMotion.matches) {
      repeat.remove();
      viewport.removeAttribute('data-loop');
    } else {
      original.after(repeat);
      viewport.setAttribute('data-loop', '');
    }
    toggle.hidden = reducedMotion.matches;
    measure();
  }

  toggle.addEventListener('click', () => setPaused(!paused));
  viewport.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovered = true;
    updatePlayback();
  });
  viewport.addEventListener('pointerleave', () => {
    hovered = false;
    updatePlayback();
  });
  viewport.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'mouse' && !reducedMotion.matches) setPaused(true);
  });
  viewport.addEventListener('focus', () => {
    focused = true;
    updatePlayback();
  });
  viewport.addEventListener('blur', () => {
    focused = false;
    updatePlayback();
  });
  reducedMotion.addEventListener('change', syncMotionPreference);

  const resize = new ResizeObserver(measure);
  resize.observe(original);
  const visibility = new IntersectionObserver(([entry]) => {
    onscreen = entry.isIntersecting;
    updatePlayback();
  });
  visibility.observe(viewport);
  syncMotionPreference();
})();
