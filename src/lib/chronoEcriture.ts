import { acp } from './acp';
import type { Turn, WritingProgress } from './draft.svelte';
import { log } from './feedback.svelte';
import { type WritingTask, writerName } from './settings.svelte';
import { elapsed } from './text';

type Etape = 'Pistes' | 'Adaptation' | 'Modification' | 'Relecture' | 'Variantes' | 'Scénario' | 'Réécriture' | 'Suite';
export interface MesureEcriture {
  // Les anciens brouillons ne mesuraient que le scénario.
  etape?: Etape;
  intervalleMs?: number;
  preparationMs?: number;
  envoiMs?: number;
  premierFragmentMs?: number;
  dernierFragmentMs?: number;
  dureeMs: number;
  caracteresRecus: number;
  compact: boolean;
}

// Le délai entre deux demandes inclut les pauses. Jamais de comparaison entre deux ouvertures du brouillon.
const disponible = new WeakMap<Turn, number>();

export function chronoEcriture(etape: Etape, precedent?: Turn) {
  const debut = performance.now();
  const fin = precedent && disponible.get(precedent);
  if (precedent) disponible.delete(precedent);
  const intervalleMs = fin === undefined ? undefined : Math.round(debut - fin);
  return async ({ agent, writing, writer }: WritingTask, text: string, images: string[], signal: AbortSignal, live?: WritingProgress) => {
    const depart = performance.now();
    const depuisDepart = () => Math.round(performance.now() - depart);
    let envoiMs: number | undefined;
    let premierFragmentMs: number | undefined;
    let dernierFragmentMs: number | undefined;
    let flux = false;
    const { data, cut } = await acp(
      agent,
      { writing, text, images },
      {
        signal,
        started(stream) {
          envoiMs ??= depuisDepart();
          flux = stream;
          if (live) live.phase = stream ? 'waiting' : 'legacy';
        },
        part(part) {
          if (flux && part) {
            dernierFragmentMs = depuisDepart();
            premierFragmentMs ??= dernierFragmentMs;
          }
          if (live) live.text += part;
        },
      },
    );
    const retour = performance.now();
    const dureeMs = Math.round(retour - depart);
    const mesure: MesureEcriture = {
      etape,
      dureeMs,
      preparationMs: Math.round(depart - debut),
      caracteresRecus: [...data].length,
      compact: false,
      ...(intervalleMs !== undefined && { intervalleMs }),
      ...(envoiMs !== undefined && { envoiMs }),
      ...(premierFragmentMs !== undefined && { premierFragmentMs, dernierFragmentMs }),
    };
    // La sauvegarde se termine après la copie du tour. Son coût reste dans le journal, sans seconde écriture.
    function terminer(tour?: Turn) {
      const maintenant = performance.now();
      if (tour) disponible.set(tour, maintenant);
      const details = [etape, writerName(writer), elapsed(0, dureeMs), 'préparation ' + mesure.preparationMs + ' ms'];
      if (envoiMs !== undefined) details.push('connexion ' + envoiMs + ' ms');
      if (premierFragmentMs !== undefined && dernierFragmentMs !== undefined && envoiMs !== undefined) {
        details.push(
          'attente ' + (premierFragmentMs - envoiMs) + ' ms',
          'texte ' + (dernierFragmentMs - premierFragmentMs) + ' ms',
          'fin ' + (dureeMs - dernierFragmentMs) + ' ms',
        );
      }
      details.push('traitement local ' + Math.round(maintenant - retour) + ' ms');
      if (intervalleMs !== undefined) details.push('pause avant la demande ' + elapsed(0, intervalleMs));
      log(details.join(' · '));
    }
    return { data, cut, mesure, terminer };
  };
}
