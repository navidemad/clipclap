// Quel film de ClipClap est derrière chaque vidéo du compte. TikTok ne le dit pas : on rapproche le texte, le titre, la date et la durée.
import type { VideoTikTok } from './platform/tiktok';

export interface FilmPublie {
  key: string;
  title: string;
  /** Titre écrit dans le scénario. */
  scenario?: string;
  serie?: { nom?: string; episode?: number };
  at: number;
  /** Heure à laquelle le créateur a dit l'avoir publié. */
  publie?: number;
  /** Description préparée pour TikTok, sans hashtags. */
  texte?: string;
  /** Durée des scènes bout à bout, en secondes. */
  duree?: number;
}
/** `film` absent avec `sur` : le créateur a dit que cette vidéo ne vient pas de ClipClap. */
export type LienTikTok = { film?: string; sur: boolean };
/** Réponses du créateur, par vidéo. Vide : aucun film de ClipClap. */
export type ChoixTikTok = Record<string, string>;

const SUR = 3;
const DOUTE = 2;
const JOUR = 24 * 3600 * 1000;
/** Une publication notée le soir ou le lendemain reste la même. */
const PUBLICATION = 1.5 * JOUR;

const mots = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/** Les mêmes hashtags reviennent sous toutes les vidéos d'un compte : ils ne désignent aucun film. */
const sansHashtags = (texte: string) => texte.replace(/#[\p{L}\p{M}\p{N}_]+/gu, ' ');
/** Part des mots du plus court des deux textes présents dans l'autre. TikTok coupe la description à 150 caractères. */
function communs(a: string[], b: string[]) {
  const [court, long] = a.length < b.length ? [a, b] : [b, a];
  const reste = new Set(long);
  return court.length < 4 ? 0 : court.filter((m) => reste.has(m)).length / court.length;
}
const numero = (texte: string[]) => {
  const i = texte.findIndex((m) => /^(episode|ep|partie|part)$/.test(m));
  return i < 0 || !/^\d{1,4}$/.test(texte[i + 1] ?? '') ? undefined : Number(texte[i + 1]);
};
const contient = (texte: string[], titre: string[]) => titre.length > 1 && ` ${texte.join(' ')} `.includes(` ${titre.join(' ')} `);

type FilmLu = FilmPublie & { description: string[]; titres: string[][] };
/** Points d'un rapprochement. Zéro : ce film ne peut pas être cette vidéo. */
function points(v: VideoTikTok, legende: string[], f: FilmLu) {
  // Un film ne peut pas être sur TikTok avant d'exister dans ClipClap.
  if (v.creee < f.at) return 0;
  const episode = numero(legende);
  // Deux épisodes d'une série se décrivent presque pareil : leur numéro les sépare.
  if (episode && f.serie?.episode && episode !== f.serie.episode) return 0;
  if (v.duree !== null && f.duree && v.duree > f.duree + 5) return 0;
  const texte = communs(legende, f.description);
  const titre = f.titres.some((t) => contient(legende, t));
  return (
    (texte >= 0.9 ? 3 : texte >= 0.6 ? 2 : 0) +
    (titre ? 2 : 0) +
    (f.publie && Math.abs(v.creee - f.publie) <= PUBLICATION ? 1 : 0) +
    (v.duree !== null && f.duree && Math.abs(v.duree - f.duree) <= 2 ? 1 : 0)
  );
}

/** Un film par vidéo et une vidéo par film, les rapprochements les plus nets d'abord. Une égalité reste à confirmer. */
export function relierVideos(videos: VideoTikTok[], films: FilmPublie[], choix: ChoixTikTok = {}): Record<string, LienTikTok> {
  const liens: Record<string, LienTikTok> = {};
  const pris = new Set<string>();
  const connus = new Set(films.map((f) => f.key));
  for (const { id } of videos) {
    const film = Object.hasOwn(choix, id) ? choix[id] : undefined;
    // Un film supprimé depuis ne bloque pas la vidéo sur une réponse sans objet.
    if (film === undefined || (film && !connus.has(film))) continue;
    liens[id] = { ...(film && { film }), sur: true };
    if (film) pris.add(film);
  }
  const libres = films
    .filter((f) => !pris.has(f.key))
    .map((f) => ({ ...f, description: mots(sansHashtags(f.texte ?? '')), titres: [mots(f.title), mots(f.scenario ?? '')] }));
  const candidats = videos
    .filter((v) => !liens[v.id])
    .flatMap((v) => {
      const legende = mots(sansHashtags(v.titre));
      return libres.map((f) => ({ v: v.id, f: f.key, n: points(v, legende, f) }));
    })
    .filter((c) => c.n >= DOUTE)
    .sort((a, b) => b.n - a.n);
  for (const { v, f, n } of candidats) {
    if (liens[v] || pris.has(f)) continue;
    const egal = candidats.some((c) => c.n === n && (c.v === v) !== (c.f === f) && !liens[c.v] && !pris.has(c.f));
    liens[v] = { film: f, sur: n >= SUR && !egal };
    pris.add(f);
  }
  return liens;
}
