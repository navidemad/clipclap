import { prixDollars } from './bilan';
import { settings, tarifsSeconde } from './settings.svelte';

/**
 * Ordre de grandeur en dollars pour ces secondes de vidéo, avec le moteur et la définition choisis. Rien quand la vidéo
 * passe par un abonnement. Sert à décider avant un clic : le montant exact vient d’Higgsfield, dans la confirmation.
 */
export const prixEstime = (secondes: number) =>
  settings.moteurVideo === 'wan' ? secondes * tarifsSeconde.wan[settings.definitionWan] : undefined;
/** « environ 0,60 $US », vide avec un abonnement. */
export function prixEnviron(secondes: number) {
  const prix = prixEstime(secondes);
  return prix === undefined ? '' : `environ ${prixDollars(prix)}`;
}
