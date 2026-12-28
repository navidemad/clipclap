// Comparaison des vidéos du compte entre elles, d'après les seuls totaux publics. Aucun accès au réseau ni au disque.
// TikTok ne dit pas à quel moment les spectateurs partent : on compare des résultats, on ne mesure jamais une cause.
import type { PointTikTok } from './compteTikTok.ts';
import type { AnalyseTikTok, EcartTikTok, MesureTikTok, ReleveTikTok, VideoTikTok } from './platform/tiktok.ts';

const JOUR = 24 * 3600 * 1000;
/** Avant un jour, une vidéo n'a pas fini d'être montrée. */
const AGE_MIN = JOUR;
/** Les vues se comparent au même âge, celui de la vidéo la plus jeune, sept jours au plus. */
const AGE_MAX = 7 * JOUR;
/** Au-delà de cet écart entre deux relevés, l'estimation entre les deux inventerait une courbe. */
const TROU_MAX = 2 * JOUR;
/** Avec moins de vidéos, une seule vidéo hors norme change toute l'habitude. */
export const COMPAREES_MIN = 3;
/** L'habitude est celle du moment : un compte de cent vidéos ne se juge pas sur ses débuts. */
const RECENTES = 30;
const ANALYSEES = 100;
/** Sous ce nombre de vues, un écart du simple au double tient à quelques personnes. */
const VUES_MIN = 200;
/** Sous ce nombre de réactions, attendues ou reçues, un taux ne veut rien dire. */
const REACTIONS_MIN = 10;

const milieu = (valeurs: number[]) => {
  const v = [...valeurs].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Vues d'une vidéo à un âge donné, entre les deux relevés qui l'entourent. `null` : aucun relevé assez proche. */
function vuesA(v: VideoTikTok, age: number, releve: ReleveTikTok, points: PointTikTok[]) {
  if (v.vues === null) return null;
  const moment = v.creee + age;
  let avant = { le: v.creee, vues: 0 };
  let apres: typeof avant | undefined;
  for (const { le, vues } of [...points, { le: releve.le, vues: { [v.id]: v.vues } }]) {
    if (le < v.creee || !Object.hasOwn(vues, v.id)) continue;
    const mesure = { le, vues: vues[v.id] };
    if (le <= moment) avant = mesure;
    else {
      apres = mesure;
      break;
    }
  }
  if (avant.le === moment) return avant.vues;
  if (!apres || apres.le - avant.le > TROU_MAX) return null;
  return avant.vues + ((apres.vues - avant.vues) * (moment - avant.le)) / (apres.le - avant.le);
}

/** Compare des vues, qui varient beaucoup d'une vidéo à l'autre : seul un écart du simple au double compte. */
function ecartVues(valeur: number, habitude: number): EcartTikTok {
  if (valeur >= 2 * habitude) return 'haut';
  return valeur <= habitude / 2 ? 'bas' : 'normal';
}
/** Compare des réactions : l'écart doit être net et dépasser ce que le hasard suffit à produire. */
function ecartTaux(recues: number, attendues: number): EcartTikTok {
  if (Math.abs(recues - attendues) < 2 * Math.sqrt(Math.max(attendues, 1))) return 'normal';
  if (recues >= 1.4 * attendues) return 'haut';
  return recues <= 0.7 * attendues ? 'bas' : 'normal';
}

function analyser(v: VideoTikTok, autres: VideoTikTok[], releve: ReleveTikTok, points: PointTikTok[]): AnalyseTikTok {
  const vie = releve.le - v.creee;
  const age = Math.min(vie, AGE_MAX);
  const analyse: AnalyseTikTok = { jours: Math.max(1, Math.round(age / JOUR)), comparees: autres.length, mesures: {} };
  if (vie < AGE_MIN) return { ...analyse, attente: 'age' };
  if (autres.length < COMPAREES_MIN) return { ...analyse, attente: 'videos' };
  const { mesures } = analyse;
  const vues = vuesA(v, age, releve, points);
  const memeAge = autres.flatMap((a) => vuesA(a, age, releve, points) ?? []);
  if (vues !== null && memeAge.length >= COMPAREES_MIN) {
    const habitude = milieu(memeAge);
    if (Math.max(vues, habitude) >= VUES_MIN)
      mesures.vues = { valeur: Math.round(vues), habitude: Math.round(habitude), ecart: ecartVues(vues, habitude) };
  }
  for (const mesure of ['likes', 'commentaires', 'partages'] as const) {
    const taux = (x: VideoTikTok) => (x.vues && x[mesure] !== null ? [(x[mesure] * 1000) / x.vues] : []);
    const [valeur] = taux(v);
    const reference = autres.filter((a) => (a.vues ?? 0) >= VUES_MIN).flatMap(taux);
    if (valeur === undefined || !v.vues || reference.length < COMPAREES_MIN) continue;
    const habitude = milieu(reference);
    const recues = v[mesure] ?? 0;
    const attendues = (habitude * v.vues) / 1000;
    if (Math.max(recues, attendues) < REACTIONS_MIN) continue;
    mesures[mesure] = { valeur, habitude, ecart: ecartTaux(recues, attendues) };
  }
  return Object.keys(mesures).length ? analyse : { ...analyse, attente: 'vues' };
}

/** Une analyse par vidéo récente, par identifiant. */
export function analyses(releve: ReleveTikTok, points: PointTikTok[]): Record<string, AnalyseTikTok> {
  const ordre = [...releve.videos].sort((a, b) => b.creee - a.creee);
  // Une vidéo du jour n'a pas encore ses vues : elle ferait baisser l'habitude de toutes les autres.
  const etablies = ordre.filter((v) => releve.le - v.creee >= AGE_MIN).slice(0, RECENTES + 1);
  return Object.fromEntries(
    ordre.slice(0, ANALYSEES).map((v) => {
      const autres = etablies.filter((a) => a.id !== v.id).slice(0, RECENTES);
      return [v.id, analyser(v, autres, releve, points)];
    }),
  );
}

export const ORDRE: MesureTikTok[] = ['vues', 'likes', 'commentaires', 'partages'];
export const NOMS: Record<MesureTikTok, string> = { vues: 'Vues', likes: 'J’aime', commentaires: 'Commentaires', partages: 'Partages' };
const ESSAYER: Record<MesureTikTok, string> = {
  vues: 'Ouvre plus vite : montre le conflit dès la première image et fais-le entendre dès la première réplique.',
  likes: 'Rends le personnage principal plus attachant : montre tôt ce qu’il risque de perdre.',
  commentaires: 'Termine sur une question qui divise, sans y répondre.',
  partages: 'Prépare une chute ou une réplique qu’on a envie d’envoyer à quelqu’un.',
};
const GARDER: Record<MesureTikTok, string> = {
  vues: 'Garde ce type d’ouverture et de sujet.',
  likes: 'Garde ces personnages et ce ton.',
  commentaires: 'Garde ce type de dispute ou de question laissée ouverte.',
  partages: 'Garde ce type de chute.',
};
const HISTOIRE_AIMEE = 'L’histoire plaît à ceux qui la voient. Garde-la, et change surtout l’ouverture, la miniature et la description.';

export const chiffre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n < 10 ? 1 : 0 });
/** « Partages : 1,2 pour 1 000 vues, contre 3,4 d’habitude ». */
export const phraseMesure = (mesure: MesureTikTok, { valeur, habitude }: { valeur: number; habitude: number }, jours: number) =>
  mesure === 'vues'
    ? `Vues : ${chiffre(valeur)} après ${jours} jour${jours > 1 ? 's' : ''}, contre ${chiffre(habitude)} d’habitude`
    : `${NOMS[mesure]} : ${chiffre(valeur)} pour 1 000 vues, contre ${chiffre(habitude)} d’habitude`;

export type Verdict = 'haut' | 'bas' | 'mitige' | 'normal';
/** `undefined` : l'analyse attend encore des vues, des jours ou des vidéos. */
export function verdict(a?: AnalyseTikTok): Verdict | undefined {
  if (!a || a.attente) return undefined;
  const ecarts = new Set(Object.values(a.mesures).map((m) => m.ecart));
  if (ecarts.has('haut') && ecarts.has('bas')) return 'mitige';
  return ecarts.has('haut') ? 'haut' : ecarts.has('bas') ? 'bas' : 'normal';
}

/** Ce que l'épisode suivant peut garder ou essayer. Des pistes : les chiffres montrent un écart, jamais sa cause. */
export function pistes({ mesures }: AnalyseTikTok): { garder: string[]; essayer: string[] } {
  const avec = (ecart: EcartTikTok) => ORDRE.filter((m) => mesures[m]?.ecart === ecart);
  const hauts = avec('haut');
  const bas = avec('bas');
  if (bas.length === 1 && bas[0] === 'vues' && hauts.length)
    return { garder: hauts.map((m) => GARDER[m]), essayer: [HISTOIRE_AIMEE, ESSAYER.vues] };
  return { garder: hauts.map((m) => GARDER[m]), essayer: bas.map((m) => ESSAYER[m]) };
}
