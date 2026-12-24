/* Géométrie de la frise du montage : des secondes du film aux pixels, et retour. */

/** Au-delà, un film d'une scène étirerait une seule vignette sur tout l'écran. */
const MAX = 160;
/** Largeur sous laquelle le numéro et la durée d'une scène ne se lisent plus. */
const LISIBLE = 108;
/** Un extrait de moins de 2 s reste étroit : l'agrandir allongerait tout le film sur plusieurs écrans. */
const COURTE = 2;

/** Pixels par seconde : le film remplit la largeur, sauf si sa scène la plus courte devenait illisible ; la frise défile alors. */
export function echelle(durees: number[], largeur: number) {
  const utiles = durees.filter((d) => d > 0);
  if (!utiles.length) return MAX;
  const total = utiles.reduce((a, b) => a + b, 0);
  return Math.max(LISIBLE / Math.max(COURTE, Math.min(...utiles)), Math.min(MAX, largeur / total));
}

/** Début de chaque scène dans le film, en secondes. */
export function debuts(durees: number[]) {
  let t = 0;
  return durees.map((d) => {
    const debut = t;
    t += d || 0;
    return debut;
  });
}

/** Scène lue à l'instant `t`, et temps écoulé dans cette scène. La fin du film reste dans la dernière scène. */
export function positionA(durees: number[], t: number) {
  const starts = debuts(durees);
  const vise = Math.max(0, t);
  let index = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= vise) index = i;
  // Une image avant la fin : sinon la lecture reprendrait déjà à la scène suivante.
  return { index, temps: Math.max(0, Math.min(vise - (starts[index] ?? 0), (durees[index] ?? 0) - 1 / 30)) };
}

/** Repères de la règle, assez espacés pour que leurs heures ne se touchent pas. */
export function graduations(total: number, pixels: number) {
  const pas = [1, 2, 5, 10, 15, 30, 60].find((p) => p * pixels >= 72) ?? 120;
  return Array.from({ length: Math.floor(total / pas) + 1 }, (_, i) => i * pas);
}

export const horloge = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
