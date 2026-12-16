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
export function matchTiming(lines: string[], result: Recognition, duration: number) {
  return alignSpeech(lines, result, duration)?.times;
}
