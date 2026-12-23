/* Couleur de chaque personnage dans les sous-titres : la teinte qui domine sur sa planche, éclaircie pour rester
   lisible sur le contour noir, et assez éloignée de celles des autres. */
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
export function luminance(couleur: number[]) {
  const [r, v, b] = couleur.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}
/** Même teinte, assez claire pour le contour noir (6:1 au moins) et assez soutenue pour se distinguer du blanc. */
export function couleurLisible(teinte: number) {
  let l = 0.58;
  while (l < 0.8 && luminance(rvb(teinte, 0.92, l)) < 0.26) l += 0.01;
  return `#${rvb(teinte, 0.92, l)
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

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
