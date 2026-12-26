import { langues } from './platform/transcription';
import { idVideo, LANGUES, type Ligne, langueDe } from './radar';
import type { PistesRadar } from './radarAnalyse';
import type { Lecture } from './radarLecture';

/** Ce que le Radar sait déjà d'une vidéo et que le projet reprend, pour ne rien redemander au créateur. */
export interface ContexteRadar {
  pistes?: PistesRadar;
  /** Clé de `langues`, ou le nom français de la langue si la transcription locale ne la connaît pas. */
  lang?: string;
  /** Nom du projet en français : la légende TikTok est souvent dans une autre langue. */
  nom?: string;
}

export function contexteRadar(
  url: string,
  radar: { toutes: Ligne[]; profiles: Record<string, string>; lectures: Readonly<Record<string, Lecture>> },
  pistes?: PistesRadar,
): ContexteRadar {
  const l = radar.toutes.find((x) => x.video === idVideo(url));
  const code = l && langueDe(radar.profiles[l.auteur]);
  const langue = code && LANGUES[code];
  const lu = l && radar.lectures[l.video];
  // Deux parties de la même histoire ont la même idée : le nom de la série et le numéro distinguent leurs projets.
  const titre = lu?.serie ? [lu.serie, lu.episode && `partie ${lu.episode}`].filter(Boolean).join(' · ') : lu?.concept;
  return {
    pistes,
    // Le Radar et la transcription nomment leurs langues avec les mêmes mots français.
    lang: Object.entries(langues).find(([, nom]) => nom === langue)?.[0] ?? (langue || undefined),
    nom: titre ? [titre[0].toUpperCase() + titre.slice(1), code].filter(Boolean).join(' · ') : undefined,
  };
}

/** Deux liens de la même vidéo TikTok, même si l'un porte des paramètres de partage. */
export function memeVideo(a = '', b = '') {
  const id = idVideo(a);
  return !!a && (a === b || (!!id && id === idVideo(b)));
}
