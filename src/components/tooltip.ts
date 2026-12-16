// Les lignes voisines partagent un court délai de grâce, même avec un espace entre elles.
let warmUntil = 0;
export function tooltip(node: HTMLElement, text: string) {
  let timer: ReturnType<typeof setTimeout>;
  let tip: HTMLElement | undefined;
  function hide() {
    clearTimeout(timer);
    if (tip) warmUntil = performance.now() + 300;
    tip?.remove();
    tip = undefined;
    window.removeEventListener('keydown', hide);
    window.removeEventListener('scroll', hide, true);
    window.removeEventListener('blur', hide);
  }
  function position() {
    if (!tip) return;
    const box = node.getBoundingClientRect();
    const right = node.hasAttribute('data-tip-right');
    const left = right ? box.right + 8 : box.left + (box.width - tip.offsetWidth) / 2;
    const above = box.top - tip.offsetHeight - 6;
    const top = right ? box.top + (box.height - tip.offsetHeight) / 2 : above >= 8 ? above : box.bottom + 6;
    tip.style.left = `${Math.max(8, Math.min(left, innerWidth - tip.offsetWidth - 8))}px`;
    tip.style.top = `${Math.max(8, Math.min(top, innerHeight - tip.offsetHeight - 8))}px`;
  }
  function show() {
    tip = document.createElement('div');
    tip.role = 'tooltip';
    tip.className =
      'studio-tip pointer-events-none fixed left-0 top-0 z-50 w-max max-w-80 max-h-[40vh] overflow-hidden rounded-control border border-border-strong bg-surface px-3 py-2 text-xs text-fg [overflow-wrap:anywhere]';
    tip.textContent = text;
    document.body.append(tip);
    position();
  }
  function enter(e: PointerEvent) {
    if (e.pointerType === 'touch' || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    window.addEventListener('keydown', hide);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    if (performance.now() < warmUntil) show();
    else timer = setTimeout(show, 450);
  }
  node.addEventListener('pointerenter', enter);
  node.addEventListener('pointerleave', hide);
  node.addEventListener('pointerdown', hide);
  return {
    update(next: string) {
      text = next;
      if (tip) {
        tip.textContent = text;
        position();
      }
    },
    destroy() {
      hide();
      node.removeEventListener('pointerenter', enter);
      node.removeEventListener('pointerleave', hide);
      node.removeEventListener('pointerdown', hide);
    },
  };
}
