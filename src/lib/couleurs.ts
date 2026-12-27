/* Couleur de chaque personnage dans les sous-titres : celle que l'IA donne dans sa fiche, sinon la teinte qui domine
   sur sa planche. Elle est éclaircie pour rester lisible sur le contour noir et assez éloignée de celles des autres. */
const PAS = 10;
const CASES = 360 / PAS;
/** Écart minimal entre deux personnages, en degrés : en dessous, on ne sait plus qui parle. */
const ECART = 32;
/** Sans planche lisible : bleu, rose, vert, jaune, violet, orange, turquoise. */
const SECOURS = [212, 340, 95, 48, 275, 22, 175];

const ecart = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

/** Teintes principales d'une image RGBA, de la plus présente à la moins présente. Blancs, gris et noirs ne comptent pas. */
export function teintes(pixels: Uint8ClampedArray | number[]) {
  const cases = new Array<number>(CASES).fill(0);
  let vus = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, v, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
    const max = Math.max(r, v, b);
    const delta = max - Math.min(r, v, b);
    vus++;
    if (max < 60 || delta / max < 0.35) continue;
    const h = max === r ? ((v - b) / delta + 6) % 6 : max === v ? (b - r) / delta + 2 : (r - v) / delta + 4;
    cases[Math.round((h * 60) / PAS) % CASES] += delta / 255;
  }
  const total = cases.reduce((a, b) => a + b, 0);
  // Quelques pixels colorés sur une planche grise ne font pas une couleur de personnage.
  if (total < vus * 0.01) return [];
  const autour = (i: number) => cases[(i + CASES - 1) % CASES] + cases[i] + cases[(i + 1) % CASES];
  const trouvees: number[] = [];
  const ordre = cases.map((_, i) => i).sort((a, b) => autour(b) - autour(a));
  for (const i of ordre) {
    if (autour(i) < total * 0.12) break;
    // Centre de gravité des trois cases voisines, pour ne pas arrondir la teinte à 10 degrés.
    const decalage = (cases[(i + 1) % CASES] - cases[(i + CASES - 1) % CASES]) / autour(i);
    const teinte = (Math.round((i + decalage) * PAS) + 360) % 360;
    if (trouvees.every((t) => ecart(t, teinte) >= ECART)) trouvees.push(teinte);
  }
  return trouvees;
}

function rvb(h: number, s: number, l: number) {
  const a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map((n) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  });
}
const lineaire = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export function luminance(couleur: number[]) {
  const [r, v, b] = couleur.map(lineaire);
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}
/** Même teinte, assez claire pour le contour noir (6:1 au moins) et assez soutenue pour se distinguer du blanc. */
export function couleurLisible(teinte: number, saturation = 0.92, clarte = 0.58) {
  let l = clarte;
  while (l < 0.8 && luminance(rvb(teinte, saturation, l)) < 0.26) l += 0.01;
  return `#${rvb(teinte, saturation, l)
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}
const composantes = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255);

/** Couleur donnée par l'IA, rendue lisible sans changer de teinte. Un blanc, un gris ou un noir ne désigne personne : rien. */
export function couleurFiche(hex: string) {
  const [r, v, b] = composantes(hex);
  const max = Math.max(r, v, b);
  const min = Math.min(r, v, b);
  const delta = max - min;
  if (delta < 0.12) return undefined;
  const h = max === r ? ((v - b) / delta + 6) % 6 : max === v ? (b - r) / delta + 2 : (r - v) / delta + 4;
  const l = (max + min) / 2;
  return couleurLisible(h * 60, Math.max(delta / (1 - Math.abs(2 * l - 1)), 0.65), Math.min(l, 0.75));
}

/** Écart perçu entre deux couleurs : distance dans OKLab, de 0 (identiques) à 1 (noir et blanc). */
export function ecartPercu(a: string, b: string) {
  const [x, y] = [a, b].map((hex) => {
    const [r, v, bl] = composantes(hex).map(lineaire);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * v + 0.0514459939 * bl);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * v + 0.1073969566 * bl);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * v + 0.6299787005 * bl);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  });
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
/** En dessous, deux couleurs vues l'une après l'autre se confondent. Jaune et orange d'un vrai film : 0,14. */
export const ECART_PERCU = 0.15;

export type Genre = 'homme' | 'femme';
/** Nuances de remplacement, à plus de `ECART_PERCU` l'une de l'autre dans chaque famille. */
export const NUANCES: Record<Genre | 'neutre', string[]> = {
  homme: ['#2f97ff', '#3fe8f5', '#b0b6fa'],
  femme: ['#ff669c', '#e64dff', '#f5b3e8'],
  neutre: ['#5fdc62', '#ff9a3c', '#ffe14f'],
};

/** Voix off ou étiquette inconnue : jaune, comme les sous-titres d'un film. */
export const COULEUR_HORS_CHAMP = couleurLisible(48);

/** Une couleur par personnage, dans l'ordre du scénario : sa teinte principale, sinon la suivante de sa planche. */
export function couleursPersonnages(planches: number[][]) {
  const prises: number[] = [];
  return planches.map((propres) => {
    const libre = (t: number) => prises.every((p) => ecart(p, t) >= ECART);
    const teinte = propres.find(libre) ?? SECOURS.find(libre) ?? propres[0] ?? SECOURS[prises.length % SECOURS.length];
    prises.push(teinte);
    return couleurLisible(teinte);
  });
}

export interface FicheCouleur {
  /** Le même pour les états AVANT et APRÈS d'un personnage : il garde sa couleur en changeant de tenue. */
  identite: string;
  couleur?: string;
  genre?: Genre;
  /** Teintes lues sur sa planche, de la plus présente à la moins présente. */
  planche: number[];
}
/** Une couleur par fiche. Celles qui se confondent passent toutes au bleu (homme), au rosé (femme) ou à une couleur neutre.
    Un film écrit avant que l'IA donne ses couleurs garde exactement celles de ses planches. */
export function couleursDuFilm(fiches: FicheCouleur[]) {
  if (!fiches.some((f) => f.couleur)) return couleursPersonnages(fiches.map((f) => f.planche));
  const acteurs = new Map<string, { genre?: Genre; propre?: string }>();
  for (const { identite, couleur, genre, planche } of fiches) {
    const vu = acteurs.get(identite);
    const propre = (couleur && couleurFiche(couleur)) || (planche.length ? couleurLisible(planche[0]) : undefined);
    acteurs.set(identite, { genre: vu?.genre ?? genre, propre: vu?.propre ?? propre });
  }
  const tous = [...acteurs];
  const finales = new Map<string, string>();
  for (const [nom, { propre }] of tous)
    if (propre && tous.every(([autre, a]) => autre === nom || !a.propre || ecartPercu(a.propre, propre) >= ECART_PERCU))
      finales.set(nom, propre);
  for (const [nom, { genre }] of tous) {
    if (finales.has(nom)) continue;
    const prises = [...finales.values()];
    const recul = (c: string) => Math.min(...prises.map((p) => ecartPercu(p, c)));
    // Famille épuisée : une autre famille vaut mieux que deux personnages de la même couleur.
    const choix = [...NUANCES[genre ?? 'neutre'], ...NUANCES.neutre, ...NUANCES.homme, ...NUANCES.femme];
    finales.set(nom, choix.find((c) => recul(c) >= ECART_PERCU) ?? choix.reduce((a, b) => (recul(b) > recul(a) ? b : a)));
  }
  return fiches.map((f) => finales.get(f.identite) as string);
}

/** Lit l'image réduite. Une image illisible ne bloque jamais le film. */
export async function teintesImage(blob: Blob) {
  const image = await createImageBitmap(blob, { resizeWidth: 96, resizeHeight: 96, resizeQuality: 'medium' });
  try {
    const ctx = new OffscreenCanvas(96, 96).getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];
    ctx.drawImage(image, 0, 0);
    return teintes(ctx.getImageData(0, 0, 96, 96).data);
  } finally {
    image.close();
  }
}
