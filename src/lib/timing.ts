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
  }
  if (cursor === tokens.length && fits(times, lines.length, duration)) return { times, approximate };
}
/** Répartit les répliques sur les seuls passages parlés, au prorata des mots, en changeant de réplique dans une pause
    si l'une est proche. Sert d'estimation tant qu'aucun temps n'est enregistré : les mots ne sont pas vérifiés. */
export function repartirVoix(lines: string[], voix: Timing[], duration: number) {
  const sons = voix.filter((p) => p.start < duration);
  if (!sons.length || !lines.length) return;
  // Positions en secondes parlées : pauses[i] suit le passage i.
  let parle = 0;
  const pauses = sons.map((p) => {
    parle += p.end - p.start;
    return parle;
  });
  const mots = lines.map((line) => spokenWords(line).length || 1);
  const total = mots.reduce((a, b) => a + b, 0);
  const coupes = [0];
  let dits = 0;
  for (const nombre of mots.slice(0, -1)) {
    dits += nombre;
    const min = coupes[coupes.length - 1] + 0.1;
    const cible = Math.max(min, (parle * dits) / total);
    const proche = pauses.slice(0, -1).reduce((a, b) => (b >= min && Math.abs(b - cible) < Math.abs(a - cible) ? b : a), Infinity);
    coupes.push(Math.abs(proche - cible) <= 0.5 ? proche : cible);
  }
  coupes.push(parle);
  const debut = (at: number) => {
    const i = pauses.findIndex((p) => p > at + 1e-9);
    return i < 0 ? duration : sons[i].end - (pauses[i] - at);
  };
  const fin = (at: number) => {
    const i = pauses.findIndex((p) => p >= at - 1e-9);
    return i < 0 ? duration : sons[i].end - (pauses[i] - at);
  };
  // Mêmes marges de scène que l'estimation sans son, pour ne jamais coller au raccord.
  const starts = lines.map((_, k) => Math.max(0.2, debut(coupes[k]) - 0.08));
  const times = starts.map((start, k) => ({
    start,
    end: Math.min(duration - 0.2, fin(coupes[k + 1]) + 0.18, starts[k + 1] ?? Infinity),
  }));
  return fits(times, lines.length, duration) ? times : undefined;
}
export function matchTiming(lines: string[], result: Recognition, duration: number) {
  return alignSpeech(lines, result, duration)?.times;
}
