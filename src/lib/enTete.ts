/** Après un changement d’écran : la page repart du haut, et le focus du clavier sur le premier de ces repères, sinon sur le titre. */
export function allerEnTete(reperes: string) {
  requestAnimationFrame(() => {
    window.scrollTo(0, 0);
    (document.querySelector<HTMLElement>(reperes) ?? document.querySelector('h1'))?.focus({ preventScroll: true });
  });
}

/** Montre la scène choisie et met le clavier sur sa première action. */
export function allerScene() {
  requestAnimationFrame(() => {
    const detail = document.getElementById('detail');
    detail?.scrollIntoView({ block: 'center' });
    detail?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  });
}
