import { untrack } from 'svelte';
import { draft } from './draft.svelte';
import { production } from './production.svelte';
import { relectureAttendue } from './verification.svelte';

/**
 * L’IA relit une fois, sans clic, l’histoire puis les planches, les images et les miniatures. À poser dans `App.svelte` : la relecture part aussi quand
 * le créateur attend sur une autre page. Les boutons restent pour une panne, un arrêt ou un second avis.
 */
export function relireSansClic() {
  $effect(() => {
    if (draft.relectureAttendue) untrack(() => void draft.relireSeule());
  });
  $effect(() => {
    const groupe = (['planches', 'images', 'miniatures'] as const).find(relectureAttendue);
    if (groupe) untrack(() => void production.relireImages(groupe));
  });
}
