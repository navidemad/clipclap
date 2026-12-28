// Lecture des réponses de TikTok et calculs du suivi. Aucun accès au réseau ni au disque.
import { analyses } from './analyseTikTok.ts';
import type { BilanTikTok, EtatTikTok, ReleveTikTok, VideoTikTok } from './platform/tiktok.ts';

/** Seuils du Programme de récompenses pour les créateurs, lus dans l'aide de TikTok le 28 décembre 2026. */
export const SEUILS = { abonnes: 10_000, vues30: 100_000 };
const JOUR = 24 * 3600 * 1000;
export const PERIODE = 30 * JOUR;
/** Écart accepté avec « il y a exactement 30 jours » : l'app n'est pas ouverte chaque jour à la même heure. */
const MARGE = 1.5 * JOUR;
/** Au-delà, un relevé ne sert plus au calcul sur 30 jours. */
const CONSERVATION = 35 * JOUR;
/** Sous ce nombre de vues, un ou deux abonnés de plus changeraient tout le taux. */
const VUES_POUR_UN_TAUX = 1000;

/** Vues de chaque vidéo à un moment donné. */
export type PointTikTok = { le: number; abonnes: number; vues: Record<string, number> };

const illisible = () => new Error('TikTok a répondu, mais ClipClap ne sait pas lire sa réponse. Réessaie, puis mets ClipClap à jour.');
const compteur = (v: unknown) => (typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null);
const texte = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const objet = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;

/** Une adresse venue de TikTok devient un lien cliquable : elle ne doit mener qu'à TikTok. */
function lienTikTok(v: unknown) {
  if (typeof v !== 'string' || !URL.canParse(v)) return undefined;
  const url = new URL(v);
  return url.protocol === 'https:' && /^(?:[\w-]+\.)*tiktok\.com$/.test(url.hostname) && !url.port && !url.username ? url.href : undefined;
}

export function lireProfil(data: unknown) {
  const user = objet(objet(data).user);
  const abonnes = compteur(user.follower_count);
  // Un compteur absent n'est pas zéro abonné.
  if (abonnes === null || typeof user.open_id !== 'string' || !user.open_id) throw illisible();
  return { compte: user.open_id, nom: texte(user.display_name, 100), abonnes };
}

export function lireVideos(data: unknown): { videos: VideoTikTok[]; suite?: number } {
  const { videos, cursor, has_more } = objet(data);
  if (videos !== undefined && !Array.isArray(videos)) throw illisible();
  const lues = (videos ?? []).map((brute: unknown) => {
    const v = objet(brute);
    const creee = compteur(v.create_time);
    if (typeof v.id !== 'string' || !/^\d{1,30}$/.test(v.id) || creee === null) throw illisible();
    return {
      id: v.id,
      titre: texte(v.title, 300) || texte(v.video_description, 300),
      lien: lienTikTok(v.share_url),
      creee: creee * 1000,
      duree: compteur(v.duration),
      vues: compteur(v.view_count),
      likes: compteur(v.like_count),
      commentaires: compteur(v.comment_count),
      partages: compteur(v.share_count),
    };
  });
  const suite = compteur(cursor);
  return { videos: lues, ...(has_more === true && suite !== null && { suite }) };
}

/** Garde le premier relevé de chaque jour : le remplacer par le dernier perdrait les vues gagnées dans la journée. */
export function ajouterPoint(points: PointTikTok[], r: ReleveTikTok): PointTikTok[] {
  const jour = (le: number) => new Date(le).toDateString();
  const recents = points.filter((p) => p.le > r.le - CONSERVATION && p.le <= r.le);
  if (recents.some((p) => jour(p.le) === jour(r.le))) return recents;
  const vues = Object.fromEntries(r.videos.flatMap((v) => (v.vues === null ? [] : [[v.id, v.vues]])));
  return [...recents, { le: r.le, abonnes: r.abonnes, vues }];
}

/**
 * Vues gagnées depuis `debut`, d'après un relevé proche de ce moment. Une vidéo publiée après compte en entier.
 * Une vidéo plus ancienne, absente du relevé, ne compte pas : ses vues peuvent dater d'avant.
 */
function gagnees(r: ReleveTikTok, debut: number, point?: PointTikTok) {
  return r.videos.reduce((total, v) => {
    if (v.vues === null) return total;
    if (v.creee >= debut) return total + v.vues;
    const avant = point && Object.hasOwn(point.vues, v.id) ? point.vues[v.id] : v.vues;
    return total + Math.max(0, v.vues - avant);
  }, 0);
}

/** TikTok ne donne que des totaux : les vues sur 30 jours et le taux d'abonnement se déduisent des relevés passés. */
export function bilan(r: ReleveTikTok, points: PointTikTok[]): BilanTikTok {
  const debut = r.le - PERIODE;
  const ecart = (p: PointTikTok) => Math.abs(p.le - debut);
  const proche = points.length ? points.reduce((a, b) => (ecart(b) < ecart(a) ? b : a)) : undefined;
  const couvre = !!proche && ecart(proche) <= MARGE;
  // Sans relevé d'il y a 30 jours, partir du suivant sous-estime le total, sans jamais l'inventer.
  const depart = couvre ? proche : points.find((p) => p.le >= debut);
  // Un compte dont toutes les vidéos ont moins de 30 jours se calcule sans aucun relevé passé.
  const recent = r.videos.every((v) => v.creee >= debut);
  const complet = !r.partiel && r.videos.every((v) => v.vues !== null) && (couvre || recent);
  const vues = depart ? gagnees(r, depart.le, depart) : 0;
  return {
    analyses: analyses(r, points),
    vues30: { vues: gagnees(r, debut, depart), complet },
    taux: depart && vues >= VUES_POUR_UN_TAUX ? { valeur: ((r.abonnes - depart.abonnes) * 1000) / vues, depuis: depart.le } : null,
  };
}

/** Vues encore nécessaires pour atteindre les 10 000 abonnés au rythme mesuré. `null` : seuil atteint, ou rythme nul ou négatif. */
export function vuesRestantes(abonnes: number, taux: number) {
  if (abonnes >= SEUILS.abonnes || taux <= 0) return null;
  const vues = ((SEUILS.abonnes - abonnes) * 1000) / taux;
  // Deux chiffres suffisent : le taux n'est pas plus précis.
  const pas = 10 ** Math.max(0, Math.floor(Math.log10(vues)) - 1);
  return Math.ceil(vues / pas) * pas;
}

/** Rouvrir l'app ou l'écran dans l'heure ne redemande rien à TikTok ni au trousseau. « Actualiser » le fait à la demande. */
export const aRelever = ({ connecte, releve }: EtatTikTok) => connecte && Date.now() - (releve?.le ?? 0) > 3600_000;
