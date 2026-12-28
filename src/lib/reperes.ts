import type { Job } from './production.svelte';

/** Montre une tâche de production et met le clavier sur sa première action. */
export function allerTache(j: Job) {
  requestAnimationFrame(() => {
    const cible = document.getElementById(j.group === 'scene' ? 'detail' : `job-${j.id}`);
    cible?.scrollIntoView({ block: 'center' });
    const action = document.getElementById(`action-${j.id}`) ?? document.getElementById(`thumb-${j.id}`);
    action?.scrollIntoView({ block: 'nearest' });
    (action ?? cible)?.focus({ preventScroll: true });
  });
}
/** Au montage : la carte du problème de cette scène, sinon ses sous-titres. */
export function allerProbleme(n: number) {
  requestAnimationFrame(() => {
    const cible =
      document.querySelector<HTMLElement>(`[aria-label="Voir la scène ${n}"]`) ?? document.querySelector<HTMLElement>('#detail summary');
    (cible?.closest('li') ?? cible)?.scrollIntoView({ block: 'center' });
    cible?.focus({ preventScroll: true });
  });
}
