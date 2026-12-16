// showModal rend la page inerte, mais Tab peut passer dans la barre du navigateur.
// Laisser le navigateur parcourir les champs et intervenir seulement aux extrémités.
export function dialogFocus(dialog: HTMLDialogElement) {
  function wrap(event: KeyboardEvent) {
    if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return;
    const stops = [
      ...dialog.querySelectorAll<HTMLElement>('button,input,textarea,select,summary,a[href],video[controls],audio[controls],[tabindex]'),
    ].filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.checkVisibility({ visibilityProperty: true }));
    if (document.activeElement === (event.shiftKey ? stops[0] : stops.at(-1)) || document.activeElement === dialog) {
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
    }
  }
  dialog.addEventListener('keydown', wrap);
  return { destroy: () => dialog.removeEventListener('keydown', wrap) };
}
