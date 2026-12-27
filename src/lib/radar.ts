export type Mesure = {
  auteur: string;
  video: string;
  publication: string;
  releve: string;
  vues: number;
  likes: number | null;
  partages: number | null;
  avant?: number;
  depuis?: string;
  /** Champs facultatifs du collecteur, lus comme du texte et des nombres (docs/architecture/radar/format-du-releve.md). */
  legende?: string;
  /** Première réplique entendue, dans la langue de la vidéo, tirée des sous-titres par le collecteur. */
  accroche?: string;
  duree?: number;
  commentaires?: number | null;
};
export type Radar = { date: string; profiles: Record<string, string>; rows: Mesure[] };
/** Vidéos vues depuis 30 jours sur cet ordinateur, chacune à sa dernière mesure, et la langue de leur chaîne. */
export type Archive = Pick<Radar, 'profiles' | 'rows'>;

/**
 * Langues de narration acceptées dans `profiles`. Le pays visé, facultatif, suit un tiret (« ES-MX ») : il précise
 * le public sans changer la langue, ni pour le filtre ni pour les comparaisons entre langues (R11).
 */
export const LANGUES: Record<string, string> = {
  FR: 'français',
  ES: 'espagnol',
  PT: 'portugais',
  EN: 'anglais',
  DE: 'allemand',
  IT: 'italien',
  RO: 'roumain',
  PL: 'polonais',
  RU: 'russe',
  TR: 'turc',
  AR: 'arabe',
  UR: 'ourdou',
  ID: 'indonésien',
};
const regions = new Intl.DisplayNames(['fr-FR'], { type: 'region' });
/** Nom du pays, ou null si le code n'en désigne aucun (Intl renvoie alors le code tel quel). */
// Intl lève une erreur sur un code mal formé ou vide : on ne l'interroge qu'avec deux lettres.
const nomPays = (p: string) => {
  if (!/^[A-Z]{2}$/.test(p)) return null;
  const nom = regions.of(p);
  return nom && nom !== p ? nom : null;
};
export function codeLangueValide(code: unknown) {
  const m = typeof code === 'string' ? /^([A-Z]{2})(?:-([A-Z]{2}))?$/.exec(code) : null;
  return !!m && Object.hasOwn(LANGUES, m[1]) && (!m[2] || !!nomPays(m[2]));
}
export const langueDe = (code = '') => code.slice(0, 2);
/** « ES · Mexique », ou « ES » sans pays visé. */
export function etiquetteLangue(code = '') {
  const pays = nomPays(code.slice(3));
  return pays ? `${langueDe(code)} · ${pays}` : langueDe(code);
}
/** Les langues présentes dans le relevé, le français d'abord, puis par nombre de chaînes. */
export function languesDuReleve(profiles: Record<string, string>) {
  const compte = new Map<string, number>();
  for (const code of Object.values(profiles)) compte.set(langueDe(code), (compte.get(langueDe(code)) ?? 0) + 1);
  return [...compte]
    .sort((a, b) => Number(b[0] === 'FR') - Number(a[0] === 'FR') || b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([l]) => l);
}

const compteur = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const date = (d: unknown): d is string => typeof d === 'string' && Number.isFinite(Date.parse(d)) && new Date(d).toISOString() === d;
export function verifierRadar(data: Radar) {
  const { date: passage, profiles, rows } = data;
  if (
    !date(passage) ||
    !profiles ||
    typeof profiles !== 'object' ||
    Array.isArray(profiles) ||
    !Object.keys(profiles).length ||
    Object.keys(profiles).length > 100 ||
    Object.entries(profiles).some(([p, l]) => !/^[a-z0-9._]{1,24}$/.test(p) || !codeLangueValide(l)) ||
    !Array.isArray(rows) ||
    rows.length > 300 ||
    new Set(rows.map((x) => x.video)).size !== rows.length ||
    rows.some(
      (x) =>
        typeof x.video !== 'string' ||
        !/^\d{15,22}$/.test(x.video) ||
        typeof x.auteur !== 'string' ||
        !Object.hasOwn(profiles, x.auteur) ||
        !date(x.publication) ||
        !date(x.releve) ||
        x.publication > x.releve ||
        x.releve > passage ||
        !compteur(x.vues) ||
        ![x.likes, x.partages].every((v) => v === null || compteur(v)) ||
        ((x.avant !== undefined || x.depuis !== undefined) && (!compteur(x.avant) || !date(x.depuis) || x.depuis >= x.releve)) ||
        (x.legende !== undefined && (typeof x.legende !== 'string' || x.legende.length > 2200)) ||
        (x.accroche !== undefined && (typeof x.accroche !== 'string' || x.accroche.length > 280)) ||
        (x.duree !== undefined && (!Number.isInteger(x.duree) || x.duree < 1 || x.duree > 3600)) ||
        (x.commentaires !== undefined && x.commentaires !== null && !compteur(x.commentaires)),
    )
  )
    throw new Error('Relevé invalide');
  return data;
}

export function progression(x: Mesure) {
  if (x.avant === undefined || !x.depuis) return { etat: 'Premier relevé', taux: null };
  const delta = x.vues - x.avant;
  if (delta < 0) return { etat: 'Baisse', taux: null };
  const heures = (Date.parse(x.releve) - Date.parse(x.depuis)) / 3600000;
  return { etat: delta === 0 ? 'Stable' : `+${nombre(delta)}`, taux: delta / heures };
}

export const nombre = (n: number | null) => (n === null ? '—' : Math.round(n).toLocaleString('fr-FR'));

/* ---------- Signaux du relevé (docs/architecture/radar/05-videos.md) ---------- */

export type Tendance = 'accelere' | 'reguliere' | 'ralentit' | 'stable' | 'baisse' | 'premier';
/** Symbole et mot : une tendance ne se lit jamais à la seule couleur. Elle se juge face aux autres vidéos du relevé. */
export const TENDANCES: Record<Tendance, { symbole: string; mot: string; ton: 'success' | 'info' | 'warning' | 'neutre' }> = {
  accelere: { symbole: '↗', mot: 'Prend de l’avance', ton: 'success' },
  reguliere: { symbole: '→', mot: 'Suit le rythme', ton: 'neutre' },
  ralentit: { symbole: '↘', mot: 'Perd du terrain', ton: 'warning' },
  stable: { symbole: '=', mot: 'À l’arrêt', ton: 'neutre' },
  baisse: { symbole: '↓', mot: 'Compteur en baisse', ton: 'warning' },
  premier: { symbole: '✦', mot: 'Premier relevé', ton: 'info' },
};

export type Ligne = Mesure & {
  heures: number;
  /** Vues par heure entre les deux derniers relevés, ou sur une fenêtre plus longue quand TikTok arrondit le compteur. */
  vitesse: number | null;
  /** Vues par heure depuis la publication. */
  moyenne: number | null;
  /** Rapport entre les deux dernières vitesses, sinon avec la moyenne d'avant. Inconnu sur un compteur arrondi. */
  elan: number | null;
  /** TikTok arrondit les compteurs au-delà d'un million : la vitesse n'est qu'un ordre de grandeur. */
  approx: boolean;
  tendance: Tendance;
  jaime: number | null;
  partage: number | null;
  commentaire: number | null;
  /** Vues divisées par l'habitude de la chaîne au même âge (radarTendances.ts). Null sans trois vidéos comparables. */
  ecart: number | null;
  score: number | null;
  raisons: string[];
};

const heuresEntre = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 3600000;
/** L'âge au jour du relevé, pas à la dernière mesure : une vidéo sortie du relevé continue de vieillir. */
export const ageAu = (l: Pick<Mesure, 'publication'>, releve: string) => heuresEntre(l.publication, releve);
const taux = (n: number | null, vues: number, base: number) => (n === null || vues < 1000 ? null : (n / vues) * base);
export function mediane(valeurs: number[]) {
  const v = [...valeurs].sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}

const PAS_ARRONDI = 100_000;
/**
 * Au-delà d'un million, le compteur avance par pas de 100 000 : sur 4 h, une vidéo affiche 0 ou au moins 25 000 vues/h.
 * On remonte donc les relevés jusqu'à un gain de quatre pas, sans dépasser 24 h.
 */
function vitesseArrondie(points: Point[]) {
  const [fin, vues] = points[points.length - 1];
  let vitesse: number | null = null;
  for (let i = points.length - 2; i >= 0 && points[i][1] <= points[i + 1][1]; i--) {
    const heures = (fin - points[i][0]) / 3600000;
    if (vitesse !== null && heures > 24) break;
    const gain = vues - points[i][1];
    vitesse = gain / heures;
    if (gain >= 4 * PAS_ARRONDI) break;
  }
  return vitesse;
}

function signaux(x: Mesure, points: Point[] = [], repere?: { fois: number }): Omit<Ligne, 'score' | 'raisons' | 'tendance'> {
  const heures = heuresEntre(x.publication, x.releve);
  const approx = x.vues >= 1_000_000;
  const recente = progression(x).taux;
  const vitesse = approx && recente !== null && points.length >= 2 ? vitesseArrondie(points) : recente;
  // Avant un quart d'heure, une moyenne depuis la publication ne veut rien dire.
  const moyenne = heures >= 0.25 ? x.vues / heures : null;
  const ageAvant = x.depuis ? heuresEntre(x.publication, x.depuis) : 0;
  const avant = x.avant !== undefined && ageAvant >= 0.25 ? x.avant / ageAvant : null;
  // Avec l'historique, l'élan compare les deux dernières vitesses ; sinon, la vitesse à la moyenne précédente.
  const serie = vitesse === null || approx ? null : elanSerie(points);
  return {
    ...x,
    heures,
    vitesse,
    moyenne,
    elan: serie ?? (vitesse !== null && avant && !approx ? vitesse / avant : null),
    approx,
    jaime: taux(x.likes, x.vues, 100),
    partage: taux(x.partages, x.vues, 1000),
    commentaire: taux(x.commentaires ?? null, x.vues, 1000),
    ecart: repere?.fois ?? null,
  };
}

/** Trois jours : au-delà, une vidéo ne se propose plus « maintenant ». */
export const RECENTE = 72;
/**
 * Le public de TikTok dort et se réveille : d'un relevé à l'autre, presque toutes les vidéos ralentissent ou accélèrent
 * ensemble. Mesuré les 21 et 23 décembre 2026, l'élan médian passe de 0,42 le matin à 1,88 quatre heures après.
 * La tendance divise donc l'élan de chaque vidéo par celui des vidéos récentes. Sous 30 élans connus, pas de correction.
 */
function rythmeDuReleve(lignes: Pick<Ligne, 'elan' | 'heures'>[]) {
  const elans = lignes.flatMap((l) => (l.heures < RECENTE && l.elan !== null ? l.elan : []));
  return (elans.length >= 30 && mediane(elans)) || 1;
}
function tendanceDe(l: Omit<Ligne, 'score' | 'raisons' | 'tendance'>, rythme: number): Tendance {
  if (l.avant !== undefined && l.vues < l.avant) return 'baisse';
  if (l.vitesse === null) return 'premier';
  if (l.vitesse === 0) return 'stable';
  const elan = l.elan === null ? 1 : l.elan / rythme;
  return elan >= 1.25 ? 'accelere' : elan <= 0.6 ? 'ralentit' : 'reguliere';
}

/** Rang centile de 0 à 100, ex æquo au rang moyen. */
export function centiles(valeurs: (number | null)[]) {
  const presentes = valeurs.filter((v): v is number => v !== null).sort((a, b) => a - b);
  const n = presentes.length;
  return valeurs.map((v) => {
    if (v === null || n < 2) return null;
    const premier = presentes.indexOf(v);
    const dernier = presentes.lastIndexOf(v);
    return ((premier + dernier) / 2 / (n - 1)) * 100;
  });
}

// Poids de R05. Sans commentaires dans le relevé, leurs 5 % manquent mais comptent dans le poids exigé.
const POIDS = [
  ['vitesse', 30, 'Parmi les plus rapides'],
  // Sans raison écrite : l'étiquette de tendance dit déjà la même chose.
  ['elan', 20, ''],
  ['ecart', 20, 'Loin devant sa chaîne'],
  ['partage', 15, 'Très partagée'],
  ['jaime', 10, 'Très aimée'],
  ['commentaire', 5, 'Très commentée'],
] as const;

/** Signaux, score expliqué et raisons du rang, pour chaque vidéo du relevé. */
export function analyser(
  rows: Mesure[],
  series: Series = {},
  reperes: Readonly<Record<string, { fois: number }>> = {},
  source: 'releve' | 'archive' = 'releve',
): Ligne[] {
  const brutes = rows.map((x) => signaux(x, series[x.video], reperes[x.video]));
  const rythme = rythmeDuReleve(brutes);
  const lignes = brutes.map((l) => ({ ...l, tendance: tendanceDe(l, rythme) }));
  // Les vidéos sorties du relevé gardent leurs signaux, sans classement entre des mesures de dates différentes.
  if (source === 'archive') return lignes.map((l) => ({ ...l, score: null, raisons: [] }));
  // Un score n'a de sens que sur un corpus assez large : sinon, tri brut sans score.
  const comparable = lignes.length >= 30 && new Set(rows.map((x) => x.auteur)).size >= 5;
  const rangs = Object.fromEntries(POIDS.map(([cle]) => [cle, centiles(lignes.map((l) => (l.vitesse === null ? null : l[cle])))]));
  return lignes.map((l, i) => {
    let somme = 0;
    let poids = 0;
    const raisons: string[] = [];
    for (const [cle, w, raison] of POIDS) {
      const c = rangs[cle][i];
      if (c === null) continue;
      somme += c * w;
      poids += w;
      if (c >= 80 && raison) raisons.push(cle === 'ecart' && l.ecart ? `×${Math.round(l.ecart)} son habitude` : raison);
    }
    // Un compteur arrondi n'a pas d'élan : ses 20 % ne sont pas exigés, sinon les plus gros succès perdraient leur score.
    const score = comparable && l.vitesse !== null && poids >= (l.approx ? 50 : 70) ? Math.round(somme / poids) : null;
    return { ...l, score, raisons: raisons.slice(0, 2) };
  });
}

export type Periode = '24h' | '3j' | '7j' | 'tout';
export const PERIODES: [Periode, string][] = [
  ['24h', '24 h'],
  ['3j', '3 jours'],
  ['7j', '7 jours'],
  ['tout', 'Tout'],
];
const LIMITE: Record<Periode, number> = { '24h': 24, '3j': 72, '7j': 168, tout: Infinity };
/** Tout sauf le français : le créateur cherche souvent une histoire à importer. */
export const HORS_FR = '!FR';
export const dansLangue = (code: string | undefined, filtre: string) =>
  !filtre || (filtre === HORS_FR ? langueDe(code) !== 'FR' : langueDe(code) === filtre);
export const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const cleConcept = (c: string) =>
  sansAccents(c)
    .replace(/[^\p{L}\d]+/gu, ' ')
    .replace(/^(?:la|le|les|l|un|une|des) /, '')
    .trim();
/** Genre lu par ChatGPT (radarLecture.ts) : une vidéo pas encore lue ne passe que sans filtre de genre. */
export type Filtres = { langue: string; recherche: string; periode: Periode; masquerAdaptees: boolean; genre: string; nouvelles: boolean };
export const FILTRES: Filtres = { langue: '', recherche: '', periode: '3j', masquerAdaptees: true, genre: '', nouvelles: false };
export function filtrer(
  lignes: Ligne[],
  data: Radar,
  f: Filtres,
  adaptees: ReadonlySet<string>,
  lectures: Readonly<Record<string, { genre: string; resume?: string; concept?: string }>> = {},
  nouvelles: ReadonlySet<string> = new Set(),
) {
  const q = sansAccents(f.recherche.trim()).replace(/^@/, '');
  const idee = cleConcept(q);
  const contient = (l: Ligne) => {
    const lu = lectures[l.video];
    // Une idée s'écrit avec ou sans article selon la lecture : le même mot doit retrouver toutes ses vidéos.
    return (
      [l.auteur, l.legende, lu?.resume, lu?.concept].some((t) => t && sansAccents(t).includes(q)) ||
      (!!idee && cleConcept(lu?.concept ?? '').includes(idee))
    );
  };
  return lignes.filter(
    (l) =>
      dansLangue(data.profiles[l.auteur], f.langue) &&
      (!q || contient(l)) &&
      // Une vidéo reçue depuis la visite se montre quelle que soit sa date : sa chaîne vient peut-être d'entrer au relevé.
      (f.nouvelles || heuresEntre(l.publication, data.date) <= LIMITE[f.periode]) &&
      !(f.masquerAdaptees && adaptees.has(l.video)) &&
      (!f.genre || lectures[l.video]?.genre === f.genre) &&
      (!f.nouvelles || nouvelles.has(l.video)),
  );
}

/**
 * Vidéos reçues par le Studio après la visite précédente. Sans visite précédente (tout premier relevé),
 * aucune : tout serait « nouveau » et le repère ne dirait plus rien.
 */
export function nouvelles(apparitions: Readonly<Record<string, number>>, visite: number | null) {
  if (visite === null) return new Set<string>();
  return new Set(
    Object.entries(apparitions)
      .filter(([, date]) => date > visite)
      .map(([video]) => video),
  );
}

export type Tri = 'vitesse' | 'score' | 'vues' | 'recentes' | 'partage' | 'ecart';
const CLE_TRI: Record<Tri, (l: Ligne) => number> = {
  vitesse: (l) => l.vitesse ?? -1,
  score: (l) => l.score ?? -1,
  vues: (l) => l.vues,
  recentes: (l) => Date.parse(l.publication),
  partage: (l) => l.partage ?? -1,
  ecart: (l) => l.ecart ?? -1,
};
const AUCUNE: ReadonlySet<string> = new Set();
/** La vitesse d'une vidéo sortie du relevé date d'un autre jour : sur ce tri, elle passe après celles d'aujourd'hui. */
export function trier(lignes: Ligne[], tri: Tri, sorties = AUCUNE) {
  const apres = (l: Ligne) => Number(tri === 'vitesse' && sorties.has(l.video));
  return [...lignes].sort((a, b) => apres(a) - apres(b) || CLE_TRI[tri](b) - CLE_TRI[tri](a) || b.vues - a.vues);
}

/** Les vidéos qui bougent d'un côté, celles qui ne disent plus rien de l'autre. Sortie du relevé, une vidéo n'est pas « à l'arrêt » : on n'en sait rien. */
export function repartir(lignes: Ligne[], sorties = AUCUNE) {
  const vives = lignes.filter((l) => sorties.has(l.video) || (l.vitesse ?? 0) > 0 || (l.tendance === 'premier' && l.heures < 24));
  return { vives, repliees: lignes.filter((l) => !vives.includes(l)) };
}

/**
 * Trois choix au plus, une seule vidéo par chaîne, de moins de trois jours, jamais déjà adaptée ni qui perd du terrain.
 * Les pépites passent d'abord, dans leur ordre : elles ont des preuves, le score ne fait que compléter.
 */
export function aLaUne(lignes: Ligne[], adaptees: ReadonlySet<string>, pepites: string[] = [], n = 3) {
  const choix: Ligne[] = [];
  const dabord = pepites.flatMap((video) => lignes.find((l) => l.video === video) ?? []);
  for (const l of [...dabord, ...trier(lignes, 'score').filter((x) => x.score !== null)]) {
    if (choix.length >= n) break;
    if (l.heures > RECENTE || adaptees.has(l.video) || ['ralentit', 'baisse', 'stable'].includes(l.tendance)) continue;
    if (!choix.some((c) => c.auteur === l.auteur)) choix.push(l);
  }
  return choix;
}

export type Chaine = {
  auteur: string;
  langue: string;
  videos: number;
  vitesse: number;
  meilleure: Ligne | null;
  derniere: number | null;
};
/** Une ligne par chaîne suivie, même sans vidéo dans ce relevé. */
export function chaines(lignes: Ligne[], data: Radar): Chaine[] {
  return Object.entries(data.profiles)
    .map(([auteur, langue]) => {
      const siennes = lignes.filter((l) => l.auteur === auteur);
      const recente = siennes.reduce<Ligne | null>((r, l) => (!r || l.publication > r.publication ? l : r), null);
      return {
        auteur,
        langue,
        videos: siennes.length,
        vitesse: siennes.reduce((s, l) => s + (l.vitesse ?? 0), 0),
        meilleure: trier(siennes, 'vitesse')[0] ?? null,
        derniere: recente ? heuresEntre(recente.publication, data.date) : null,
      } satisfies Chaine;
    })
    .sort((a, b) => b.vitesse - a.vitesse || a.auteur.localeCompare(b.auteur));
}

/* ---------- Mise en forme ---------- */

const compact = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
export function vitesseTexte(l: Pick<Ligne, 'vitesse' | 'approx'>) {
  if (l.vitesse === null) return '—';
  if (l.approx || l.vitesse >= 100_000) return `≈ ${compact.format(l.vitesse / 1000)} k/h`;
  return `${nombre(l.vitesse)}/h`;
}
export const vuesTexte = (vues: number) => (vues >= 1_000_000 ? `${compact.format(vues / 1_000_000)} M` : nombre(vues));
/** Vues comme on les dit (6,6 M, 686 k, 9,4 k), arrondies vers le bas pour ne jamais annoncer plus que le compteur. */
export function vuesCourtes(vues: number) {
  if (vues >= 1_000_000) return `${compact.format(Math.floor(vues / 100_000) / 10)} M`;
  if (vues >= 10_000) return `${Math.floor(vues / 1000)} k`;
  if (vues >= 1000) return `${compact.format(Math.floor(vues / 100) / 10)} k`;
  return String(vues);
}
/** Durée d'une course en heures jusqu'à trois jours : « 66 h » se compare mieux à « 19 h » que « 2 j ». */
export function dureeCourse(heures: number) {
  if (heures < 1) return `${Math.max(1, Math.floor(heures * 60))} min`;
  if (heures < 72) return `${Math.floor(heures)} h`;
  return `${Math.floor(heures / 24)} j`;
}
/** « 6,6 M vues en 19 h » : les vues au relevé et le temps écoulé depuis la publication, lisibles d'un coup d'œil. */
export const vuesEn = (l: Pick<Ligne, 'vues' | 'heures'>) => `${vuesCourtes(l.vues)} vues en ${dureeCourse(l.heures)}`;
export function ageTexte(heures: number) {
  if (heures < 1) return `${Math.max(1, Math.round(heures * 60))} min`;
  if (heures < 24) return `${Math.floor(heures)} h`;
  return `${Math.floor(heures / 24)} j`;
}
const decimal = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n < 10 ? 1 : 0 });
export const pourcent = (n: number | null) => (n === null ? '—' : `${decimal(n)} %`);
/** Partages et commentaires pour 1 000 vues. */
export const pourMille = (n: number | null) => (n === null ? '—' : decimal(n));
export const foisTexte = (n: number | null) => (n === null ? '—' : `×${decimal(n)}`);
export const chrono = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const lienVideo = (l: Pick<Mesure, 'auteur' | 'video'>) => `https://www.tiktok.com/@${l.auteur}/video/${l.video}`;
export const idVideo = (url: string) => /tiktok\.com\/@[^/]+\/video\/(\d{15,22})/.exec(url)?.[1];

/* ---------- Historique local : courbes et élan sur plusieurs relevés ---------- */

export type Point = [releve: number, vues: number];
export type Series = Record<string, Point[]>;

/** Vues par heure entre deux points successifs. Une baisse de compteur coupe la série (R05). */
export function vitesses(points: Point[]) {
  const sortie: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const [t0, v0] = points[i - 1];
    const [t1, v1] = points[i];
    if (v1 < v0) {
      sortie.length = 0;
      continue;
    }
    if (t1 > t0) sortie.push(((v1 - v0) * 3600000) / (t1 - t0));
  }
  return sortie;
}

/** Dernière vitesse rapportée à la précédente, quand l'historique en connaît deux. */
export function elanSerie(points: Point[]) {
  const v = vitesses(points);
  return v.length >= 2 && v[v.length - 2] > 0 ? v[v.length - 1] / v[v.length - 2] : null;
}

/** Tracé d'une courbe dans un cadre, du plus ancien relevé au plus récent. Vide sous deux points. */
export function courbe(points: Point[], largeur: number, hauteur: number, marge = 2) {
  if (points.length < 2) return '';
  const t0 = points[0][0];
  const dt = points[points.length - 1][0] - t0 || 1;
  const vs = points.map((p) => p[1]);
  const min = Math.min(...vs);
  const dv = Math.max(...vs) - min || 1;
  return points
    .map(([t, v]) => {
      const x = marge + ((t - t0) / dt) * (largeur - 2 * marge);
      const y = hauteur - marge - ((v - min) / dv) * (hauteur - 2 * marge);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Vues gagnées par les vidéos d'une chaîne, cumulées de relevé en relevé. Une vidéo qui arrive n'ajoute que ses gains. */
export function serieChaine(series: Point[][]): Point[] {
  const gains = new Map<number, number>();
  for (const s of series)
    for (let i = 1; i < s.length; i++) gains.set(s[i][0], (gains.get(s[i][0]) ?? 0) + Math.max(0, s[i][1] - s[i - 1][1]));
  let total = 0;
  return [...gains]
    .sort((a, b) => a[0] - b[0])
    .map(([t, g]): Point => {
      total += g;
      return [t, total];
    });
}

/** Chaque relevé avec le gain et la vitesse depuis le précédent, pour la fiche d'une vidéo. */
export function detailSerie(points: Point[]) {
  return points.map(([t, vues], i) => {
    const prec = points[i - 1];
    const gain = prec ? vues - prec[1] : null;
    return { t, vues, gain, vitesse: prec && gain !== null && gain >= 0 && t > prec[0] ? (gain * 3600000) / (t - prec[0]) : null };
  });
}

/* ---------- Analyse « Pourquoi elle marche » ---------- */

/** Ce que ChatGPT rend, borné et relu avant affichage comme avant enregistrement : jamais de HTML, toujours du texte. */
export type Analyse = {
  musique?: string;
  placement?: string;
  resume: string;
  leviers: { titre: string; detail: string }[];
  reprendre: string[];
  prudence: string;
  /** Faux quand TikTok n'a rien donné à lire : l'analyse ne repose alors que sur les chiffres. */
  contenu: boolean;
};
export type AnalyseGardee = { date: number; analyse: Analyse };

const borne = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

/** Normalise une analyse ou la refuse : une analyse incomplète n'est ni affichée ni gardée. */
export function verifierAnalyse(o: unknown, contenu: unknown): Analyse {
  const x = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  const musique = contenu ? borne(x.musique, 240) : undefined;
  const resume = borne(x.resume, 300);
  const leviers = Array.isArray(x.leviers)
    ? x.leviers.slice(0, 4).map((l: Record<string, unknown> | null) => ({ titre: borne(l?.titre, 60), detail: borne(l?.detail, 360) }))
    : [];
  const reprendre = Array.isArray(x.reprendre) ? x.reprendre.slice(0, 3).map((r: unknown) => borne(r, 240)) : [];
  if (
    typeof contenu !== 'boolean' ||
    !resume ||
    leviers.length < 2 ||
    leviers.some((l) => !l.titre || !l.detail) ||
    reprendre.length < 2 ||
    reprendre.some((r) => !r)
  )
    throw new Error('Analyse incomplète. Réessaie.');
  return {
    resume,
    leviers: leviers as Analyse['leviers'],
    reprendre: [...new Set(reprendre as string[])],
    ...(musique && { musique, placement: borne(x.placement, 180) }),
    prudence: borne(x.prudence, 240) ?? '',
    contenu,
  };
}
