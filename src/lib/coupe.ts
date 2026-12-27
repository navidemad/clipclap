// Le bureau charge aussi ce fichier : pas d'import, `Timing` de timing.ts a la même forme.
type Timing = { start: number; end: number };

/* Blancs au début et à la fin d'une scène. Les bornes se recalculent depuis les voix, rien n'est enregistré :
   la prise d'origine reste entière, et les temps saisis à la main restent exprimés dans cette prise. */
export const CADENCE = 30;
const AVANT = 0.15;
const APRES = 0.35;
const GAIN = 0.3 * CADENCE;
const RESTE = 2 * CADENCE;
/** Images gardées d'une prise à 30 i/s : `debut` comprise, `fin` exclue */
export interface Bornes {
  debut: number;
  fin: number;
}
/** Bornes reçues d'ailleurs, une par scène : elles deviennent des arguments de FFmpeg. Une scène sans bornes reste entière. */
export const bornesValides = (coupes: unknown, scenes: number): coupes is (Bornes | undefined)[] =>
  Array.isArray(coupes) &&
  coupes.length === scenes &&
  coupes.every(
    (c) => c === undefined || (Number.isSafeInteger(c?.debut) && Number.isSafeInteger(c.fin) && c.debut >= 0 && c.fin - c.debut >= RESTE),
  );
/** Bords à garder entiers : un geste muet y est prévu, ce n'est pas un blanc. */
export type Bords = { debut: boolean; fin: boolean };
/** Images à garder autour des voix et des répliques calées à la main, ou rien si la prise reste entière. */
export function bornes(voix: Timing[], repliques: Timing[], duree: number, garder?: Bords): Bornes | undefined {
  if (!voix.length || !(duree > 0)) return;
  const images = Math.round(duree * CADENCE);
  const premiere = Math.min(voix[0].start - AVANT, ...repliques.map((r) => r.start));
  const derniere = Math.max(voix[voix.length - 1].end + APRES, ...repliques.map((r) => r.end));
  const debut = garder?.debut ? 0 : Math.max(0, Math.floor(premiere * CADENCE));
  const fin = garder?.fin ? images : Math.min(images, Math.ceil(derniere * CADENCE));
  if (images - (fin - debut) < GAIN || fin - debut < RESTE) return;
  return { debut, fin };
}
/** Scène telle que le film la montre : durée gardée, voix et répliques décalées d'autant. */
export function couper<T extends { dur: number; voix?: Timing[]; timing?: Timing[] }>(scene: T, garder?: Bords): T & { coupe?: Bornes } {
  const coupe = bornes(scene.voix ?? [], scene.timing ?? [], scene.dur, garder);
  if (!coupe) return scene;
  const dur = (coupe.fin - coupe.debut) / CADENCE;
  const avant = coupe.debut / CADENCE;
  // Un repère posé sur le bord ne doit pas dépasser la durée gardée pour un arrondi.
  const decaler = (temps?: Timing[]) =>
    temps?.map((t) => ({ start: Math.max(0, t.start - avant), end: Math.min(dur, Math.max(0, t.end - avant)) }));
  return { ...scene, coupe, dur, voix: decaler(scene.voix), timing: decaler(scene.timing) };
}
/** Endroit de la prise où prendre la vue de raccord : vers la fin, sans dépasser la dernière image gardée. */
export const vueRaccord = (coupe: Bornes | undefined, duree: number) => (coupe ? Math.min(0.9, (coupe.fin - 1) / CADENCE / duree) : 0.9);
