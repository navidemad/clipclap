import {
  centiles,
  cleConcept,
  foisTexte,
  type Ligne,
  langueDe,
  type Mesure,
  mediane,
  nombre,
  type Point,
  RECENTE,
  type Series,
  sansAccents,
} from './radar.ts';
import type { Lecture } from './radarLecture.ts';

/*
 * Tendances et pépites calculées sur les 30 jours gardés par cet ordinateur (docs/architecture/radar/05-videos.md).
 * Tout part d'une même mesure : combien de fois une vidéo dépasse l'habitude de SA chaîne, au même âge. Sans cela,
 * une grosse chaîne ferait passer ses hashtags pour des recettes et une vidéo de trois jours battrait toujours
 * celle du matin.
 */

/** Vidéos de la même chaîne exigées pour parler d'une habitude. */
export const MIN_REFERENCES = 3;
/** Chaînes différentes exigées pour parler d'un thème : une seule chaîne prolifique n'est pas une tendance. */
const MIN_CHAINES = 3;
/**
 * Écart d'âge accepté entre deux mesures comparées. Le Studio n'est pas ouvert à chaque relevé : à âge strictement égal,
 * presque rien ne se compare. Mesuré le 23 décembre 2026 sur 345 vidéos : à 1,5, erreur médiane ×1,01 et ×1,13 au 90e centile,
 * mais ×1,34 au 90e centile entre 6 et 12 h d'âge.
 */
const TOLERANCE = 1.5;
const HEURE = 3600000;
const JALONS = [48, 24, 12, 6];

type MesureParAge = { age: number; vues: number };

// Chaque vidéo sert de référence à toutes les autres de sa chaîne. Calculer les âges une fois par vidéo.
function parAge(points: Point[], publication: number): MesureParAge[] {
  return points.map(([t, v]) => ({ age: (t - publication) / HEURE, vues: v })).filter((x) => x.age > 0 && x.vues > 0);
}

/** Vues d'une vidéo à un âge donné, en heures : entre deux relevés proches, sinon au relevé voisin, sinon inconnu. */
export function vuesA(points: Point[], publication: number, age: number): number | null {
  return interpoler(parAge(points, publication), age);
}

function interpoler(p: MesureParAge[], age: number) {
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    if (a.age > age || b.age < age || b.age / a.age > TOLERANCE ** 2) continue;
    // Les vues montent vite puis se tassent : l'interpolation suit cette courbe, pas une droite.
    const f = b.age > a.age ? Math.log(age / a.age) / Math.log(b.age / a.age) : 0;
    return a.vues * (b.vues / a.vues) ** f;
  }
  const ecart = (x: { age: number }) => Math.max(x.age / age, age / x.age);
  const proche = p.reduce<(typeof p)[number] | null>((m, x) => (!m || ecart(x) < ecart(m) ? x : m), null);
  return proche && ecart(proche) <= TOLERANCE ? proche.vues : null;
}

/** Les relevés gardés d'une vidéo, complétés par sa dernière mesure si l'historique ne l'a pas encore. */
export function pointsDe(x: Pick<Mesure, 'video' | 'releve' | 'vues'>, series: Series): Point[] {
  const connus = series[x.video] ?? [];
  const releve = Date.parse(x.releve);
  return (connus.at(-1)?.[0] ?? 0) < releve ? [...connus, [releve, x.vues]] : connus;
}

/** `fois` : vues rapportées à la médiane de `videos` autres vidéos de la chaîne à `age` heures. */
export type Repere = { fois: number; age: number; videos: number };

/** L'écart de chaque vidéo à l'habitude de sa chaîne. Absent tant que la chaîne n'a pas trois vidéos comparables. */
export function reperes(rows: Mesure[], series: Series): Record<string, Repere> {
  const chaines = new Map<string, { video: string; age: number; points: MesureParAge[] }[]>();
  for (const x of rows) {
    const releve = Date.parse(x.releve);
    const publication = Date.parse(x.publication);
    const points = parAge(pointsDe(x, series), publication);
    const liste = chaines.get(x.auteur) ?? [];
    liste.push({ video: x.video, age: (releve - publication) / HEURE, points });
    chaines.set(x.auteur, liste);
  }
  const sortie: Record<string, Repere> = {};
  for (const siennes of chaines.values())
    for (const x of siennes)
      for (const age of [x.age, ...JALONS.filter((j) => j < x.age)]) {
        if (age < 1) continue;
        const vues = interpoler(x.points, age);
        if (vues === null) continue;
        const autres = siennes.flatMap((o) => (o === x ? [] : (interpoler(o.points, age) ?? [])));
        const habitude = autres.length >= MIN_REFERENCES ? mediane(autres) : null;
        if (!habitude) continue;
        sortie[x.video] = { fois: vues / habitude, age, videos: autres.length };
        break;
      }
  return sortie;
}

/* ---------- Thèmes : ce que les vidéos qui dépassent l'habitude ont en commun ---------- */

export type TypeTheme = 'idee' | 'hashtag' | 'duree';
export const TYPES_THEME: Record<TypeTheme, string> = { idee: 'Idée', hashtag: 'Hashtag', duree: 'Durée' };
export type Rythme = 'monte' | 'stable' | 'baisse';
export const RYTHMES: Record<Rythme, string> = {
  monte: 'De plus en plus repris',
  stable: 'Pas de changement net',
  baisse: 'De moins en moins repris',
};
export type Theme = {
  cle: string;
  type: TypeTheme;
  nom: string;
  chaines: number;
  /** Les vidéos qui dépassent le plus l'habitude de leur chaîne d'abord. */
  videos: string[];
  /** Écart typique à l'habitude, une voix par chaîne. Null sous trois chaînes mesurées. */
  fois: number | null;
  /** Écart médian de chaque chaîne mesurée, pour retirer une chaîne du calcul. */
  parChaine: Record<string, number>;
  /** Part des chaînes actives qui le reprennent : trois derniers jours face aux trois précédents. */
  rythme: Rythme | null;
};

// Hashtags de diffusion : ils accompagnent tout et ne disent rien de l'histoire.
const GENERIQUES =
  /^(?:fy|fyp.*|foryou.*|pourtoi.*|parati.*|paravoce|voorjou|perte|neiperte|viral.*|trend.*|tiktok.*|xyzbca|explore.*|capcut)$/;
export function hashtags(legende = '') {
  const tous = [...legende.matchAll(/#([\p{L}\p{M}\p{N}_]{2,40})/gu)].map((m) => sansAccents(m[1]));
  return [...new Set(tous)].filter((h) => !GENERIQUES.test(h));
}
/** Une seule chaîne met son nom ou ses personnages en hashtag : à partir de deux, le mot est partagé. */
const MIN_REPRISES = 2;
const MAX_REPRIS = 30;
export type HashtagRepris = { hashtag: string; chaines: number; langues: string[] };
/**
 * Les hashtags que plusieurs chaînes du Radar partagent, une voix par chaîne. C'est un usage, pas une preuve que le hashtag
 * fait monter les vues : trop peu de vidéos ont à la fois une légende lue et une habitude connue pour le dire.
 */
export function hashtagsRepris(rows: Pick<Mesure, 'auteur' | 'legende'>[], profiles: Readonly<Record<string, string>>): HashtagRepris[] {
  const chaines = new Map<string, Set<string>>();
  for (const x of rows) for (const h of hashtags(x.legende)) chaines.set(h, (chaines.get(h) ?? new Set()).add(x.auteur));
  return [...chaines]
    .filter(([, c]) => c.size >= MIN_REPRISES)
    .sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))
    .slice(0, MAX_REPRIS)
    .map(([hashtag, c]) => ({
      hashtag,
      chaines: c.size,
      langues: [...new Set([...c].map((a) => langueDe(profiles[a])).filter(Boolean))].sort(),
    }));
}
const tranche = (s: number) => (s < 30 ? 'Moins de 30 s' : s < 60 ? 'De 30 s à 1 min' : s < 120 ? 'De 1 à 2 min' : '2 min et plus');

const FENETRE = 72 * HEURE;
/** Chaînes actives exigées dans chaque fenêtre pour comparer deux périodes. */
const MIN_ACTIVES = 10;
/**
 * Chaînes d'écart exigées avec l'habitude. À part constante, la seule règle « ×1,5 » annonçait une hausse dans 15 à 30 % des cas
 * (simulation du 23 décembre 2026) ; les deux ensemble, dans 3 à 14 %.
 */
const MIN_ECART = 5;

export function themes(
  rows: Mesure[],
  lectures: Readonly<Record<string, Lecture>>,
  reps: Readonly<Record<string, Repere>>,
  maintenant: number,
): Theme[] {
  const groupes = new Map<string, { type: TypeTheme; nom: string; rows: Mesure[] }>();
  const ranger = (type: TypeTheme, cle: string, nom: string, x: Mesure) => {
    const g = groupes.get(`${type}:${cle}`) ?? { type, nom, rows: [] };
    g.rows.push(x);
    groupes.set(`${type}:${cle}`, g);
  };
  for (const x of rows) {
    const concept = lectures[x.video]?.concept ?? '';
    const cle = cleConcept(concept);
    if (cle) ranger('idee', cle, concept.charAt(0).toLocaleUpperCase('fr-FR') + concept.slice(1), x);
    for (const h of hashtags(x.legende)) ranger('hashtag', h, `#${h}`, x);
    if (x.duree) ranger('duree', tranche(x.duree), tranche(x.duree), x);
  }
  const chaines = (liste: Mesure[], de = -Infinity, a = Infinity) =>
    new Set(liste.filter((x) => Date.parse(x.publication) > de && Date.parse(x.publication) <= a).map((x) => x.auteur)).size;
  const recentes = [maintenant - FENETRE, maintenant] as const;
  const avant = [maintenant - 2 * FENETRE, maintenant - FENETRE] as const;
  const actives = { recentes: chaines(rows, ...recentes), avant: chaines(rows, ...avant) };
  const rythme = (liste: Mesure[]): Rythme | null => {
    if (Math.min(actives.recentes, actives.avant) < MIN_ACTIVES) return null;
    const n = chaines(liste, ...recentes);
    const m = chaines(liste, ...avant);
    // Des parts plutôt que des nombres : quelques jours sans ouvrir le Studio ne créent pas une fausse mode.
    const part = n / actives.recentes;
    const partAvant = m / actives.avant;
    const ecart = n - partAvant * actives.recentes;
    if (part >= 1.5 * partAvant && ecart >= MIN_ECART) return 'monte';
    if (part <= partAvant / 1.5 && ecart <= -MIN_ECART) return 'baisse';
    return n + m >= MIN_CHAINES ? 'stable' : null;
  };
  return [...groupes]
    .map(([cle, g]): Theme => {
      const mesures = new Map<string, number[]>();
      for (const x of g.rows) {
        const r = reps[x.video];
        if (r) mesures.set(x.auteur, [...(mesures.get(x.auteur) ?? []), r.fois]);
      }
      const parChaine = Object.fromEntries([...mesures].map(([a, v]) => [a, mediane(v) ?? 0]));
      return {
        cle,
        type: g.type,
        nom: g.nom,
        chaines: chaines(g.rows),
        videos: [...g.rows].sort((a, b) => (reps[b.video]?.fois ?? 0) - (reps[a.video]?.fois ?? 0) || b.vues - a.vues).map((x) => x.video),
        fois: mesures.size >= MIN_CHAINES ? mediane(Object.values(parChaine)) : null,
        parChaine,
        rythme: rythme(g.rows),
      };
    })
    .filter((t) => t.chaines >= MIN_CHAINES && t.fois !== null)
    .sort((a, b) => (b.fois ?? 1) - (a.fois ?? 1) || b.chaines - a.chaines || a.cle.localeCompare(b.cle));
}

/** Un thème entre ×0,7 et ×1,5 qui ne bouge pas n'apprend rien : il attend derrière « Voir tous les thèmes ». */
export const parlant = (t: Theme) =>
  (t.fois !== null && (t.fois >= FOIS_THEME || t.fois <= 0.7)) || t.rythme === 'monte' || t.rythme === 'baisse';

/** Écart du thème chez les AUTRES chaînes : une vidéo ne doit pas prouver elle-même que son thème marche. */
function foisAilleurs(t: Theme, auteur: string) {
  const autres = Object.entries(t.parChaine).flatMap(([a, v]) => (a === auteur ? [] : v));
  return autres.length >= MIN_CHAINES - 1 ? { fois: mediane(autres) ?? 0, chaines: autres.length } : null;
}

/* ---------- Pépites ---------- */

/**
 * Longueur de la jauge d'un écart, de -1 à 1, autour de l'habitude (0). Échelle logarithmique, bornée à ×4 :
 * faire deux fois moins se voit autant que faire deux fois plus.
 */
export const jauge = (fois: number) => (fois <= 0 ? -1 : Math.max(-1, Math.min(1, Math.log2(fois) / 2)));
export type Preuve = { type: 'ecart' | 'partage' | 'theme'; texte: string };
export type Pepite = { ligne: Ligne; repere: Repere; preuves: Preuve[] };
const FOIS_PEPITE = 3;
const FOIS_THEME = 1.5;

/** À preuves égales, une habitude tirée de cinq vidéos passe devant : à trois, un ×3 affiché sur cinq ne fait pas ×2 en réalité. */
const SOLIDE = 5;

/**
 * Une pépite fait au moins trois fois l'habitude de sa chaîne au même âge, reste plus rapide que la moitié du relevé (R05)
 * et ne perd pas de terrain. Les autres signaux ne la créent pas : ils la confirment, et les mieux confirmées passent devant.
 *
 * Le collecteur ne rend que deux vidéos par chaîne : une vidéo sort du relevé dès que sa chaîne en publie deux autres, souvent
 * en pleine course. `sorties` les garde jusqu'à trois jours, jugées à leur dernière mesure et rangées après les autres.
 */
export function pepites(
  lignes: Ligne[],
  reps: Readonly<Record<string, Repere>>,
  liste: Theme[],
  sorties: Ligne[] = [],
  maintenant = 0,
): Pepite[] {
  const milieu = mediane(lignes.flatMap((l) => l.vitesse ?? [])) ?? 0;
  const partages = centiles(lignes.map((l) => l.partage));
  const juger = (ligne: Ligne, sortie: boolean, tresPartagee = false): Pepite[] => {
    const repere = reps[ligne.video];
    if (!repere || repere.fois < FOIS_PEPITE || ligne.vues < 1000 || ligne.heures > RECENTE) return [];
    // La tendance d'une vidéo sortie parle d'un autre relevé : seul un compteur arrêté l'écarte.
    if (
      ligne.vitesse === null ||
      ligne.vitesse <= milieu ||
      (sortie ? ['baisse', 'stable'] : ['ralentit', 'baisse', 'stable']).includes(ligne.tendance)
    )
      return [];
    const preuves: Preuve[] = [
      {
        type: 'ecart',
        texte: `${foisTexte(repere.fois)} son habitude à ${nombre(repere.age)} h (${repere.videos} vidéos comparées)`,
      },
    ];
    if (tresPartagee) preuves.push({ type: 'partage', texte: 'Parmi les plus partagées du relevé' });
    const portes = liste
      .filter((t) => t.type !== 'duree' && t.videos.includes(ligne.video))
      .flatMap((t) => {
        const ailleurs = foisAilleurs(t, ligne.auteur);
        return ailleurs && ailleurs.fois >= FOIS_THEME ? [{ t, ...ailleurs }] : [];
      })
      .sort((a, b) => b.fois - a.fois);
    if (portes[0])
      preuves.push({
        type: 'theme',
        texte: `${portes[0].t.type === 'idee' ? `« ${portes[0].t.nom} »` : portes[0].t.nom} : ${foisTexte(portes[0].fois)} aussi chez ${portes[0].chaines} autres chaînes`,
      });
    return [{ ligne, repere, preuves }];
  };
  // L'étiquette de tendance montre déjà l'avance prise : elle compte pour l'ordre, sans se répéter dans la liste.
  const force = (p: Pepite) => p.preuves.length + Number(p.ligne.tendance === 'accelere');
  const ranger = (l: Pepite[]) =>
    l.sort(
      (a, b) =>
        force(b) - force(a) || Number(b.repere.videos >= SOLIDE) - Number(a.repere.videos >= SOLIDE) || b.repere.fois - a.repere.fois,
    );
  const encore = sorties.filter((l) => maintenant - Date.parse(l.publication) <= RECENTE * HEURE);
  return [...ranger(lignes.flatMap((l, i) => juger(l, false, (partages[i] ?? 0) >= 80))), ...ranger(encore.flatMap((l) => juger(l, true)))];
}
