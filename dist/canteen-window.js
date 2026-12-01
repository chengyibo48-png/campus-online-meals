const clamp = value => Math.max(0, Math.min(1, value));
export const pullProgress = (distance, travel) => clamp(distance / Math.max(1, travel));
export const opensOnRelease = progress => progress >= .4;

export function mountCanteen(root, {reducedMotion, onOpen, onClose, onTaste}) {
  const stage = root.querySelector('.food-stage');
  const handle = root.querySelector('#windowHandle');
  const close = root.querySelector('#windowClose');
  const rail = root.querySelector('[data-taste-dock]');
  const live = root.querySelector('.window-live');
  const dish = stage.querySelector('.dish-on-table');
  const modelHost = root.querySelector('#canteenCanvas');
  let model, pose = {door: 0, pull: 0}, frame = 0, pull, chip;
  let ignored = {button: null, until: 0};
  let visible = true;

  function paint(door, extension) {
    pose = {door, pull: extension};
    stage.style.setProperty('--door', door.toFixed(4));
    stage.style.setProperty('--pull', extension.toFixed(4));
    model?.setPose(door, extension, stage.dataset.sceneMeal);
  }

  function move(to, duration, done) {
    cancelAnimationFrame(frame);
    const start = { ...pose };
    if (reducedMotion.matches || !visible) {
      paint(to.door, to.pull);
      done?.();
      return;
    }
    const began = performance.now();
    function step(now) {
      const t = clamp((now - began) / duration), ease = 1 - (1 - t) ** 3;
      paint(start.door + (to.door - start.door) * ease, start.pull + (to.pull - start.pull) * ease);
      if (t < 1) frame = requestAnimationFrame(step);
      else { frame = 0; done?.(); }
    }
    frame = requestAnimationFrame(step);
  }

  function setOpen(open, {focus = true} = {}) {
    const target = open ? 'open' : 'closed';
    if (root.dataset.window === target || (open && root.dataset.window === 'opening')) return;
    const followedFocus = document.activeElement === handle || document.activeElement === close || live.contains(document.activeElement);
    root.dataset.window = open ? 'opening' : 'closing';
    if(!open)onClose?.();
    live.inert = !open;
    dish.inert = !open;
    dish.setAttribute('aria-hidden', String(!open));
    if (!open && focus && followedFocus) handle.focus({preventScroll: true});
    handle.setAttribute('aria-expanded', String(open));
    move({door: open ? 1 : 0, pull: 0}, open ? 560 : 300, () => {
      root.dataset.window = target;
      if (open) {
        if (focus && (followedFocus || document.activeElement === handle)) root.querySelector('#resultName')?.focus({preventScroll: true});
        onOpen?.();
      }
    });
  }

  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || root.dataset.window !== 'closed') return;
    pull = {id: event.pointerId, start: event.clientY, travelled: false, progress: 0};
    cancelAnimationFrame(frame);
    handle.setPointerCapture(event.pointerId);
  });
  handle.addEventListener('pointermove', event => {
    if (pull?.id !== event.pointerId) return;
    const distance = event.clientY - pull.start;
    if (!pull.travelled && Math.abs(distance) < 6) return;
    pull.travelled = true;
    pull.progress = pullProgress(distance, Math.min(104, stage.clientHeight * .26));
    paint(pull.progress * .73, pull.progress);
  });
  function finishPull(event) {
    if (pull?.id !== event.pointerId) return;
    const gesture = pull;
    pull = null;
    if (!gesture.travelled) return;
    ignored = {button: handle, until: performance.now() + 420};
    if (event.type === 'pointerup' && opensOnRelease(gesture.progress)) setOpen(true);
    else move({door: 0, pull: 0}, 240);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, finishPull);
  handle.addEventListener('click', () => setOpen(true));
  close.addEventListener('click', () => setOpen(false));

  root.addEventListener('click', event => {
    if (event.detail === 0 || performance.now() > ignored.until || !ignored.button?.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  root.addEventListener('pointerdown', event => {
    const button = event.target.closest('[data-drag-taste]');
    if (!button || !event.isPrimary || event.button !== 0) return;
    chip = {button, id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null};
    button.setPointerCapture(event.pointerId);
  });
  root.addEventListener('pointermove', event => {
    if (chip?.id !== event.pointerId) return;
    if (!chip.ghost && Math.hypot(event.clientX-chip.x, event.clientY-chip.y) < 7) return;
    if (!chip.ghost) {
      chip.ghost = document.createElement('span');
      chip.ghost.className = 'taste-drag-ghost';
      chip.ghost.textContent = chip.button.textContent.trim();
      chip.ghost.setAttribute('aria-hidden', 'true');
      document.body.append(chip.ghost);
      rail.dataset.dropping = 'true';
    }
    chip.ghost.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0) translate(-50%,-50%)`;
    const rect = rail.getBoundingClientRect();
    chip.inside = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.top && event.clientY <= rect.bottom;
    rail.dataset.over = String(chip.inside);
  });
  function finishChip(event) {
    if (chip?.id !== event.pointerId) return;
    const gesture = chip;
    chip = null;
    if (!gesture.ghost) return;
    gesture.ghost.remove();
    delete rail.dataset.dropping;
    delete rail.dataset.over;
    ignored = {button: gesture.button, until: performance.now() + 420};
    if (event.type === 'pointerup' && gesture.inside) onTaste?.(gesture.button.dataset.value);
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, finishChip);
  live.inert = true;
  dish.inert = true;
  dish.setAttribute('aria-hidden','true');
  let didTryModel = false;
  function loadModel() {
    if (didTryModel || reducedMotion.matches) return;
    didTryModel = true;
    import('./canteen-model.js').then(({createWindowModel}) => {
      model = createWindowModel(modelHost);
      if (!model) return;
      model.setVisible(visible);
      paint(pose.door, pose.pull);
    }).catch(() => { modelHost.hidden = true; });
  }
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    model?.setVisible(visible);
    if (visible) loadModel();
  }).observe(stage);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      const open = ['open','opening'].includes(root.dataset.window);
      root.dataset.window = open ? 'open' : 'closed';
      live.inert = !open;
      dish.inert = !open;
      dish.setAttribute('aria-hidden',String(!open));
      paint(open ? 1 : 0, 0);
    } else if (visible) loadModel();
  });
  return {
    open: options => setOpen(true, options),
    isOpen: () => ['open','opening'].includes(root.dataset.window),
    refresh: () => paint(pose.door, pose.pull),
  };
}
