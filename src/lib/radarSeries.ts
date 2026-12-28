import { cleConcept, foisTexte, type Ligne, mediane, nombre, type Series } from './radar.ts';
import type { Lecture } from './radarLecture.ts';
import { pointsDe, vuesA } from './radarTendances.ts';

/*
 * Séries à reprendre : les vidéos d'une même chaîne que ChatGPT a rattachées à une même histoire (R07), avec les vues que
 * font leurs parties (R08). ChatGPT nomme la série, les chiffres viennent du collecteur.
 */

export type Episode = { ligne: Ligne; numero: number | null };
export type Tenue = { fois: number; age: number; de: Episode; a: Episode };
export type Serie = {
  cle: string;
  nom: string;
  auteur: string;
  /** Dans l'ordre de l'histoire : le numéro quand il est écrit, sinon la publication. */
  episodes: Episode[];
  /** Vues typiques d'une partie : la médiane, pour qu'un pilote exceptionnel ne fasse pas passer la suite pour un succès. */
  vues: number;
  /** Dernière partie face à la première, au même âge. Null quand deux parties n'ont pas été mesurées au même âge. */
  tenue: Tenue | null;
  /** Une seule partie 1 vue : rien ne dit encore qu'une suite existe. */
  debut: boolean;
  /** Publiée depuis moins d'une semaine : la chaîne y travaille encore. */
  active: boolean;
};

const HEURE = 3600000;
/** Avant 12 h, une partie n'a pas fait ses vues : elle ferait baisser à tort celles de la série. */
const MURE = 12;
const ACTIVE = 7 * 24 * HEURE;
const JALONS = [48, 24, 12, 6];

function tenueDe(episodes: Episode[], points: Series): Tenue | null {
  for (const age of JALONS) {
    const mesures = episodes.flatMap((e) => {
      const releves = pointsDe(e.ligne, points);
      const publication = Date.parse(e.ligne.publication);
      // `vuesA` prend un relevé voisin : à 8 h, elle donnerait déjà des vues « 12 h après la sortie ».
      const atteint = releves.some(([t]) => t - publication >= age * HEURE);
      const vues = atteint && vuesA(releves, publication, age);
      return vues ? [{ e, vues }] : [];
    });
    const [de, a] = [mesures[0], mesures.at(-1)];
    if (de && a && de !== a) return { fois: a.vues / de.vues, age, de: de.e, a: a.e };
  }
  return null;
}

/** Les séries à plusieurs parties d'abord, puis celles encore actives, puis les plus vues par partie. */
export function series(lignes: Ligne[], lectures: Readonly<Record<string, Lecture>>, points: Series, maintenant: number): Serie[] {
  const groupes = new Map<string, Ligne[]>();
  for (const l of lignes) {
    const nom = cleConcept(lectures[l.video]?.serie ?? '');
    // Deux chaînes qui racontent la même idée font deux séries : les réunir inventerait des épisodes.
    if (nom) groupes.set(`${l.auteur}:${nom}`, [...(groupes.get(`${l.auteur}:${nom}`) ?? []), l]);
  }
  return [...groupes]
    .flatMap(([cle, siennes]): Serie[] => {
      const episodes = siennes
        .map((ligne): Episode => ({ ligne, numero: lectures[ligne.video].episode ?? null }))
        .sort((a, b) => a.ligne.publication.localeCompare(b.ligne.publication));
      // Un numéro manquant laisse sa vidéo à sa date ; entre deux numéros, l'histoire l'emporte sur la date.
      if (episodes.every((e) => e.numero !== null)) episodes.sort((a, b) => (a.numero ?? 0) - (b.numero ?? 0));
      const seul = episodes.length === 1 ? episodes[0] : null;
      if (seul && seul.numero === null) return [];
      const mures = episodes.filter((e) => e.ligne.heures >= MURE);
      return [
        {
          cle,
          nom: lectures[episodes[0].ligne.video].serie ?? '',
          auteur: episodes[0].ligne.auteur,
          episodes,
          vues: mediane((mures.length ? mures : episodes).map((e) => e.ligne.vues)) ?? 0,
          tenue: tenueDe(episodes, points),
          debut: seul?.numero === 1,
          active: episodes.some((e) => maintenant - Date.parse(e.ligne.publication) <= ACTIVE),
        },
      ];
    })
    .sort((a, b) => Number(a.debut) - Number(b.debut) || Number(b.active) - Number(a.active) || b.vues - a.vues);
}

const partie = (e: Episode) => (e.numero === null ? `la vidéo du ${jour(e.ligne.publication)}` : `la partie ${e.numero}`);
// Une chaîne publie souvent deux parties le même jour : sans l'heure, elles porteraient le même nom.
const jour = (d: string) => new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit' });
/** Nom court d'une partie dans une liste. */
export const nomEpisode = (e: Episode) => (e.numero === null ? jour(e.ligne.publication) : `Partie ${e.numero}`);

/** « Parties 1 à 4 », « Parties 122, 123, 127 et 128 » : ce que le Radar a vu, sans combler les trous. */
export function partiesTexte({ episodes }: Pick<Serie, 'episodes'>) {
  const n = [...new Set(episodes.flatMap((e) => e.numero ?? []))].sort((a, b) => a - b);
  if (n.length < 2) return episodes.length > 1 ? `${episodes.length} vidéos de la même histoire` : `Partie ${n[0]}`;
  const [premier, dernier] = [n[0], n[n.length - 1]];
  if (dernier - premier === n.length - 1) return n.length === 2 ? `Parties ${premier} et ${dernier}` : `Parties ${premier} à ${dernier}`;
  return n.length > 6 ? `${n.length} parties vues, de la ${premier} à la ${dernier}` : `Parties ${n.slice(0, -1).join(', ')} et ${dernier}`;
}

/** Une phrase de constat : la même durée depuis la publication pour les deux parties, sinon la plus ancienne gagne toujours. */
export function tenueTexte({ fois, age, de, a }: Tenue) {
  const sens = fois >= 1.25 ? 'Les vues montent' : fois <= 0.8 ? 'Les vues baissent' : 'Les vues tiennent';
  return `${sens} : ${partie(a)} fait ${foisTexte(fois)} les vues de ${partie(de)}, ${nombre(age)} h après leur sortie`;
}

/** Consigne transmise au projet : sans elle, l'adaptation raconterait une histoire fermée. Bornée comme toute piste (240 signes). */
export function pisteSerie(s: Serie, e: Episode) {
  const place = e.numero === null ? 'Cette vidéo fait partie' : `Cette vidéo est la partie ${e.numero}`;
  return `${place} d’une série, « ${s.nom} ». Écris-la comme un épisode : des personnages qui peuvent revenir, et une fin sur une question ouverte qui donne envie de voir la suite.`.slice(
    0,
    240,
  );
}
