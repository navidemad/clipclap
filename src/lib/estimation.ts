import { prixAffiche, tarifValide } from './bilan';
import type { DefinitionWan, MoteurPayant } from './platform/contrat';
import { montantValide } from './platform/travaux';
import { settings, tarifsSeconde } from './settings.svelte';

/**
 * Ordre de grandeur pour ces secondes de vidéo, avec le moteur et la définition choisis : « environ 0,60 $US » ou
 * « environ 370 crédits ». Vide quand la vidéo passe par un abonnement. Sert à décider avant un clic : le montant exact
 * vient d’Higgsfield ou de Dreamina, dans la confirmation.
 */
export function prixEnviron(secondes: number) {
  const { moteurVideo: moteur, definitionWan } = settings;
  return moteur === 'grok' ? '' : `environ ${prixAffiche(moteur, secondes * tarifsSeconde[moteur][definitionWan])}`;
}
/** Prix exact d’une vidéo, demandé au service sans rien lancer. En dollars chez Higgsfield, en crédits chez Dreamina. */
export async function prixExact(moteur: MoteurPayant, secondes: number, definition: DefinitionWan) {
  const studio = window.studio;
  const p =
    moteur === 'seedance'
      ? await studio?.dreamina?.estimer(secondes, definition)
      : await studio?.higgsfield?.estimer(secondes, moteur, definition);
  if (!p) throw new Error('Les vidéos payantes sont disponibles dans l’application de bureau ClipClap.');
  if ('code' in p) throw new Error(p.message);
  const montant = 'credits' in p ? p.credits : p.usd;
  if (!tarifValide(montant) || !montantValide(moteur, montant)) throw new Error('Prix illisible. Redemande le prix.');
  return montant;
}
