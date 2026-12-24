import type { Reviewed } from './quality';
import { qualitySummary } from './quality';

/** Une ligne de « À vérifier », au montage : ce qui demande un geste, ce qui tourne, ce qui est bon. */
export interface Controle {
  ton: 'attention' | 'cours' | 'ok';
  texte: string;
}
type Calage = 'cale' | 'ecoute' | 'estime';

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** `scenes` : les scènes qui ont une réplique, avec l'état du calage de leurs sous-titres. */
export function controleSousTitres(scenes: { n: number; calage: Calage }[]): Controle {
  if (!scenes.length) return { ton: 'ok', texte: 'Aucun dialogue à caler' };
  if (scenes.some((s) => s.calage === 'ecoute')) return { ton: 'cours', texte: 'Sous-titres · écoute des voix en cours' };
  const estimees = scenes.filter((s) => s.calage === 'estime').map((s) => s.n);
  if (!estimees.length) return { ton: 'ok', texte: 'Sous-titres calés sur les voix' };
  if (estimees.length > 1 && estimees.length === scenes.length)
    return { ton: 'attention', texte: 'Sous-titres à vérifier · aucune voix repérée' };
  return {
    ton: 'attention',
    texte: `Sous-titres à vérifier · voix non repérée dans ${estimees.length === 1 ? 'la scène' : 'les scènes'} ${estimees.join(', ')}`,
  };
}

/** Rien à dire sans dialogue audible : une vidéo muette relève du contrôle des vidéos. */
export function controleDialogues(clips: Reviewed[]): Controle | undefined {
  const audibles = clips.filter((c) => c.line && c.url && !c.report?.noAudioTrack);
  if (!audibles.length) return;
  const reecouter = audibles.filter((c) => c.dialogue?.warning).length;
  const ecouter = audibles.filter((c) => !c.dialogue).length;
  if (!reecouter && !ecouter) return { ton: 'ok', texte: 'Dialogues vérifiés' };
  if (!reecouter) return { ton: 'attention', texte: `${pluriel(ecouter, 'dialogue')} à écouter` };
  return { ton: 'attention', texte: `${pluriel(reecouter, 'dialogue')} à réécouter${ecouter ? ` · ${ecouter} à écouter` : ''}` };
}

export function controleVideos(clips: Reviewed[]): Controle {
  const { total, pending, flagged } = qualitySummary(clips);
  if (!total || pending) return { ton: 'cours', texte: 'Vidéos et raccords · analyse en cours' };
  if (flagged) return { ton: 'attention', texte: `${pluriel(flagged, 'vidéo')} à vérifier` };
  return { ton: 'ok', texte: 'Vidéos · aucune alerte technique' };
}

/** Le titre du bloc : un geste attendu passe avant une analyse qui tourne, et « rien à vérifier » suppose que tout est fini. */
export function bilanControles(controles: Controle[]): Controle {
  const attention = controles.filter((c) => c.ton === 'attention').length;
  if (attention) return { ton: 'attention', texte: `${pluriel(attention, 'point')} à voir` };
  if (controles.some((c) => c.ton === 'cours')) return { ton: 'cours', texte: 'Vérification en cours' };
  return { ton: 'ok', texte: 'Rien à vérifier' };
}
