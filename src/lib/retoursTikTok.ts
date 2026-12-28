// Ce que les épisodes déjà publiés apprennent au suivant. L'IA ne reçoit que des mesures et nos phrases : jamais un texte lu sur TikTok.
import { phraseMesure, pistes, verdict } from './analyseTikTok';
import type { FilmPublie, LienTikTok } from './liensTikTok';
import type { AnalyseTikTok, MesureTikTok } from './platform/tiktok';
import { type Bible, cleSerie, seriesDuStudio } from './serie';

export interface RetourTikTok {
  episode: number;
  comparees: number;
  mesures: string[];
  garder: string[];
  essayer: string[];
}
/** Les plus récents suffisent : au-delà, les conseils se répètent et prennent la place du récit. */
const EPISODES = 3;

export function retoursSerie(
  { nom, episode }: Pick<Bible, 'nom' | 'episode'>,
  films: FilmPublie[],
  liens: Record<string, LienTikTok>,
  analyses: Record<string, AnalyseTikTok>,
): RetourTikTok[] {
  const episodes = seriesDuStudio(films).find((s) => s.cle === cleSerie(nom))?.episodes ?? [];
  // Un rapprochement à confirmer ferait corriger une histoire d'après les chiffres d'une autre.
  const videos = Object.entries(liens).filter(([, l]) => l.sur);
  return episodes
    .flatMap((film) => {
      const numero = film.serie?.episode ?? 1;
      const analyse = analyses[videos.find(([, l]) => l.film === film.key)?.[0] ?? ''];
      if (numero >= episode || !verdict(analyse)) return [];
      const mesures = Object.entries(analyse.mesures).map(([m, v]) => phraseMesure(m as MesureTikTok, v, analyse.jours));
      return [{ episode: numero, comparees: analyse.comparees, mesures, ...pistes(analyse) }];
    })
    .sort((a, b) => b.episode - a.episode)
    .slice(0, EPISODES);
}

/** Début de la consigne : il dit aussi, dans une demande déjà partie, que ces chiffres l'accompagnaient. */
export const ENTETE_RETOURS = 'RETOURS TIKTOK SUR LES ÉPISODES PUBLIÉS';
export const consigneRetours = (retours: RetourTikTok[]) =>
  retours.length
    ? ENTETE_RETOURS +
      ' (chaque vidéo comparée aux autres vidéos récentes du compte). Ce sont des écarts mesurés et des pistes à essayer, pas des causes prouvées. Sers-t’en pour l’ouverture, la chute et la question finale de cet épisode, sans en parler dans l’histoire. Mon idée, la bible et mes réglages restent prioritaires.\n' +
      JSON.stringify(retours)
    : '';
