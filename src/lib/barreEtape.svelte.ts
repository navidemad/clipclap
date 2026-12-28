/** Bout de la troisième ligne du bandeau, où se rangent les actions de l’écran ouvert. Absent hors d’un film (Kit, studio de miniatures). */
class BarreEtape {
  lieu = $state.raw<HTMLElement | null>();
}
export const barre = new BarreEtape();

/** Range les actions d’un en-tête d’étape dans le bandeau, qui reste visible quand la page défile. Sans bandeau, elles restent sur place.
 * Le bloc déplacé garde un parent à lui (`place`) : Svelte retire ainsi l’en-tête entier sans rien laisser derrière. */
export function dansLeBandeau(actions: HTMLElement) {
  const place = actions.parentElement;
  if (!barre.lieu) return;
  barre.lieu.append(actions);
  return () => place?.append(actions);
}
