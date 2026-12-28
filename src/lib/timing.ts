import type { Recognition } from './speech';
export interface Timing {
  start: number;
  end: number;
}
export function fits(times: Timing[], length: number, duration: number) {
  return (
    times.length === length &&
    times.every(
      (t, i) =>
        Number.isFinite(t?.start) &&
        Number.isFinite(t?.end) &&
        t.start >= (times[i - 1]?.end ?? 0) &&
        t.end <= duration &&
        t.end >= t.start + 0.1 - 1e-9,
    )
  );
}

// Comparer les sons courants de la dictée sans toucher au texte incrusté.
export function spokenWords(text: string) {
  return words(text.replace(/\bm['’]attache\b/gi, 'ma tache').replace(/\bregardes\b/gi, 'regarde'));
}
export const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .match(/[\p{L}\d]+/gu) ?? [];
// Un seul caractère ajouté, oublié ou remplacé sur un mot long.
// Ne jamais décaler les mots suivants ni accepter un chiffre différent.
function closeWord(a: string, b: string) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1 || /\d/.test(a + b)) return false;
  let i = 0;
  while (a[i] === b[i] && i < a.length) i++;
  return a.slice(i + Number(a.length >= b.length)) === b.slice(i + Number(b.length >= a.length));
}
export function alignSpeech(lines: string[], result: Recognition, duration: number) {
  if (!result.chunks?.length || !lines.length) return;
  const tokens: { word: string; start: number; end: number; first: boolean }[] = [];
  let previous = 0;
  for (const {
    text,
    timestamp: [start, stop],
  } of result.chunks) {
    const heard = spokenWords(text);
    if (!heard.length || stop === null || !Number.isFinite(stop) || !Number.isFinite(start) || start < previous) return;
    const end = Math.min(stop, duration);
    if (end <= start) return;
    previous = end;
    // Si deux personnages partagent un segment, seule la frontière est estimée.
    const at = (i: number) => (i === heard.length ? end : start + ((end - start) * i) / heard.length);
    heard.forEach((word, i) => {
      tokens.push({ word, start: at(i), end: at(i + 1), first: i === 0 });
    });
  }
  let cursor = 0;
  let approximate = false;
  const times: Timing[] = [];
  // Phrases qui ouvrent un segment : leur départ est entendu, celui des autres est estimé.
  const ouvre: boolean[] = [];
  for (const line of lines) {
    const target = spokenWords(line);
    const first = tokens[cursor];
    if (!first || !target.length) return;
    let edits = 0;
    for (const word of target) {
      const token = tokens[cursor++];
      if (!token) return;
      if (word !== token.word && (target.length < 4 || ++edits > 1 || !closeWord(word, token.word))) return;
    }
    approximate ||= edits > 0 || !first.first;
    times.push({ start: first.start, end: tokens[cursor - 1].end });
    ouvre.push(first.first);
  }
  if (cursor === tokens.length && fits(times, lines.length, duration)) return { times, approximate, ouvre };
}
/** Partage les passages parlés selon des poids, en changeant d'élément dans une pause si l'une est assez proche
    (`tolerance`, en secondes). Rend le début et la fin parlés de chaque élément. */
export function partagerVoix(poids: number[], sons: Timing[], tolerance: (i: number) => number): Timing[] {
  // Positions en secondes parlées : pauses[i] suit le passage i.
  let parle = 0;
  const pauses = sons.map((p) => {
    parle += p.end - p.start;
    return parle;
  });
  const total = poids.reduce((a, b) => a + b, 0);
  // Même serré, chaque élément garde sa place : au bout du son, les derniers mots duraient zéro seconde et manquaient au film.
  const pas = Math.min(0.1, parle / poids.length);
  const coupes = [0];
  let dits = 0;
  // À distance voisine, la pause la plus longue sépare mieux deux répliques qu'un souffle au milieu d'une phrase.
  const ecart = (i: number, cible: number) => Math.abs(pauses[i] - cible) - (sons[i + 1].start - sons[i].end) / 2;
  poids.slice(0, -1).forEach((nombre, i) => {
    dits += nombre;
    const min = coupes[coupes.length - 1] + pas;
    const max = parle - pas * (poids.length - 1 - i);
    const cible = Math.min(max, Math.max(min, (parle * dits) / total));
    let choix = -1;
    for (let k = 0; k < pauses.length - 1; k++)
      if (
        pauses[k] >= min &&
        pauses[k] <= max &&
        Math.abs(pauses[k] - cible) <= tolerance(i) &&
        (choix < 0 || ecart(k, cible) < ecart(choix, cible))
      )
        choix = k;
    coupes.push(choix < 0 ? cible : pauses[choix]);
  });
  coupes.push(parle);
  const fin = sons[sons.length - 1].end;
  const instant = (at: number, i: number) => (i < 0 ? fin : sons[i].end - (pauses[i] - at));
  return poids.map((_, k) => ({
    start: instant(
      coupes[k],
      pauses.findIndex((p) => p > coupes[k] + 1e-9),
    ),
    end: instant(
      coupes[k + 1],
      pauses.findIndex((p) => p >= coupes[k + 1] - 1e-9),
    ),
  }));
}
/** Partage les passages parlés entre des répliques, au prorata de leurs mots. */
export const partagerMots = (lines: string[], sons: Timing[]) =>
  partagerVoix(
    lines.map((line) => spokenWords(line).length || 1),
    sons,
    () => 0.5,
  );
/** Répartit les répliques sur les seuls passages parlés, au prorata des mots, en changeant de réplique dans une pause
    si l'une est proche. Sert d'estimation tant qu'aucun temps n'est enregistré : les mots ne sont pas vérifiés. */
export function repartirVoix(lines: string[], voix: Timing[], duration: number) {
  const sons = voix.filter((p) => p.start < duration);
  if (!sons.length || !lines.length) return;
  return avecMarges(partagerMots(lines, sons), duration);
}
/** Temps affichés autour de temps parlés. */
export function avecMarges(parts: Timing[], duration: number) {
  // Mêmes marges de scène que l'estimation sans son, pour ne jamais coller au raccord.
  const starts = parts.map((p) => Math.max(0.2, p.start - 0.08));
  const times = parts.map((p, k) => ({
    start: starts[k],
    end: Math.min(duration - 0.2, p.end + 0.18, starts[k + 1] ?? Infinity),
  }));
  return fits(times, parts.length, duration) ? times : undefined;
}
export function matchTiming(lines: string[], result: Recognition, duration: number) {
  return alignSpeech(lines, result, duration)?.times;
}
