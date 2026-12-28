import { type ChargeScene, chargeScenes, demandeAlleger } from './chargeScenes';
import type { Turn } from './draft.svelte';

/** Une retouche conseillée. Le créateur coche celles qu’il veut. */
export interface Retouche {
  titre: string;
  pourquoi: string;
  /** Texte envoyé à l’IA qui écrit. */
  demande: string;
}
export interface RelectureHistoire {
  avis: string;
  /** Vide : l’histoire est prête. */
  retouches: Retouche[];
}
const ENTETE = 'Retouches choisies après relecture. Garde tout le reste :';
const RETOUCHES_MAX = 5;

/** L’avis se limite à quelques points : une scène trop pleine n’y est pas toujours. Elle part dans la même demande, pour une seule réécriture. */
export const demandeRetouches = (retouches: Retouche[], tropPleines: ChargeScene[] = []) =>
  [
    ENTETE,
    ...retouches.map(({ titre, demande }, i) => `${i + 1}. ${titre}\n${demande}`),
    ...(tropPleines.length ? [demandeAlleger(tropPleines)] : []),
  ].join('\n\n');

export function demandeRelectureHistoire(consigne: string, turns: Turn[], source: string, reglages: string) {
  // La première demande porte tout le metaprompt de la source : seuls les réglages et les versions servent ici.
  const echanges = turns
    .slice(turns[0]?.who === 'me' ? 1 : 0)
    .map(({ who, text }) => ({ de: who === 'me' ? 'créateur' : 'IA', texte: text }));
  const deja_relue = turns.some((t) => t.who === 'me' && t.text.startsWith(ENTETE));
  // Sans ce compte, l’IA ajoutait des mots à une scène déjà pleine.
  const temps = chargeScenes(turns);
  return `${consigne}\n${JSON.stringify({ reglages, source, ...(deja_relue && { deja_relue }), ...(temps.length && { temps }), echanges })}`;
}

export function lireRelectureHistoire(reponse: string): RelectureHistoire | undefined {
  const texte = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max;
  try {
    const { verdict, avis, points } = JSON.parse(reponse.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
    const complets =
      Array.isArray(points) &&
      points.length <= RETOUCHES_MAX &&
      points.every((p) => texte(p?.titre, 150) && texte(p.pourquoi, 500) && texte(p.demande, 1200));
    // « À retoucher » sans rien à changer, ou l’inverse, ne dit pas au créateur quoi faire.
    if (!complets || !texte(avis, 600) || verdict !== (points.length ? 'a_retoucher' : 'prete')) return;
    return {
      avis: avis.trim(),
      retouches: points.map((p: Retouche) => ({ titre: p.titre.trim(), pourquoi: p.pourquoi.trim(), demande: p.demande.trim() })),
    };
  } catch {
    return;
  }
}
