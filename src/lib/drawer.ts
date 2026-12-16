// La poignée seule capture le geste. Le journal reste sélectionnable et défilable.
export function slideDrawer(handle: HTMLElement) {
  const panel = handle.closest('dialog') as HTMLDialogElement;
  let drag: { id: number; start: number; origin: number; width: number; x: number; time: number; speed: number } | undefined;

  function start(e: PointerEvent) {
    if (drag || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
    handle.setPointerCapture(e.pointerId);
    // Reprendre à la position visible, même pendant le retour du panneau.
    const offset = new DOMMatrix(getComputedStyle(panel).transform).m41;
    drag = {
      id: e.pointerId,
      start: e.clientX,
      origin: e.clientX - offset,
      width: panel.offsetWidth,
      x: e.clientX,
      time: e.timeStamp,
      speed: 0,
    };
    panel.style.transition = 'none';
    panel.style.transform = `translateX(${offset}px)`;
  }

  function move(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.origin;
    const elapsed = e.timeStamp - drag.time;
    if (elapsed > 0) drag.speed = (e.clientX - drag.x) / elapsed;
    drag.x = e.clientX;
    drag.time = e.timeStamp;
    panel.style.transform = `translateX(${dx < 0 ? Math.max(-8, dx / 6) : dx}px)`;
  }

  function reset() {
    if (!drag) return;
    const { id } = drag;
    drag = undefined;
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id);
    panel.style.removeProperty('transition');
    panel.style.removeProperty('transform');
  }

  function end(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.start;
    const flick = dx > 12 && drag.speed > 0.11 && e.timeStamp - drag.time < 80;
    if (e.type === 'pointerup' && (dx > drag.width / 3 || flick)) panel.close();
    reset();
  }

  const controller = new AbortController();
  const { signal } = controller;
  handle.addEventListener('pointerdown', start, { signal });
  handle.addEventListener('pointermove', move, { signal });
  handle.addEventListener('pointerup', end, { signal });
  handle.addEventListener('pointercancel', end, { signal });
  handle.addEventListener('lostpointercapture', end, { signal });
  panel.addEventListener('close', reset, { signal });
  return { destroy: () => controller.abort() };
}
