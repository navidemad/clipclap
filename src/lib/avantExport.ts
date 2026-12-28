import type { Proposition } from './controles';
import type { Reviewed } from './quality';

/** Une scène à revoir avant l’export : ce qui la gêne en une phrase, et combien d’autres points elle a. */
export interface SceneARevoir {
  n: number;
  title: string;
  raison: string;
  autres: number;
}

/**
 * Tout ce que les contrôles ont déjà trouvé, regroupé par scène dans l’ordre du film.
 * `sansVoix` : scènes parlées dont la voix n’a pas été repérée. `decalees` : scènes dont les sous-titres s’écartent de la voix.
 */
export function scenesARevoir(
  clips: Reviewed[],
  propositions: Proposition[],
  { sansVoix = [], decalees = [] }: { sansVoix?: number[]; decalees?: number[] } = {},
): SceneARevoir[] {
  return clips.flatMap(({ n, title, dialogue, gardees, report }) => {
    const raisons = new Set(
      propositions
        .filter((p) => p.n === n)
        .toSorted((a, b) => Number(b.nature === 'video') - Number(a.nature === 'video'))
        .flatMap((p) => (p.nature === 'image' ? p.constats.map((c) => `Image de départ · ${c}`) : p.constats)),
    );
    // Une écoute qui a échoué n’est pas une proposition : le dialogue reste à réécouter.
    if (dialogue?.warning && !gardees) raisons.add(dialogue.warning);
    // Sans piste sonore, il n’y a pas de voix à repérer : l’alerte est déjà dite.
    if (sansVoix.includes(n) && !report?.noAudioTrack) raisons.add('Voix non repérée : vérifie le moment des sous-titres.');
    if (decalees.includes(n)) raisons.add('Les sous-titres s’écartent de la voix.');
    const [raison, ...autres] = raisons;
    return raison ? [{ n, title, raison, autres: autres.length }] : [];
  });
}
