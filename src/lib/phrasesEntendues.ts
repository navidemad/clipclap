import { motsDits } from './nombres';
import type { Recognition } from './speech';
import type { Timing } from './timing';

/** Ce qui s’entend, à peu près : les finales muettes et « ai » ou « ei » pour « e » ne changent pas la voix. */
export const sons = (mots: string[]) => mots.map((m) => m.replace(/[ae]i/g, 'e').replace(/(?<=.{2})(?:ent|[estdxz])+$/, '')).join('');

/** Whisper décrit un bruit entre astérisques, crochets ou parenthèses : « *bruits de trompe* ». */
const BRUIT = /^\s*[*[(♪].*[*\])♪]\s*$/;

/** Une phrase du scénario et le moment, approché, où Whisper l’a entendue. */
export interface Phrase extends Timing {
  line: string;
}

/** Range les phrases du scénario dans les segments de Whisper, même s’il a mal compris des mots : « Nous vrons pas » reste « N’ouvre pas ».
    Rien si moins de deux sons sur trois correspondent, ou si une phrase ne se retrouve nulle part. */
export function rangerPhrases(lines: string[], { chunks = [] }: Recognition, duration: number) {
  const segments = chunks.map(({ text, timestamp: [start, fin] }, i) => ({
    text,
    start,
    end: Math.min(duration, fin ?? chunks[i + 1]?.timestamp[0] ?? duration),
  }));
  if (!lines.length || segments.some((s, i) => !(s.end > s.start) || s.start < (segments[i - 1]?.end ?? 0))) return;
  const bruits = segments.filter((s) => BRUIT.test(s.text));
  const paroles = segments.filter((s) => !BRUIT.test(s.text));
  // Chaque son garde le rang de sa phrase ou de son segment.
  const sonsDe = (textes: string[]) => textes.flatMap((t, rang) => [...sons(motsDits(t))].map((son) => ({ son, rang })));
  const [prevus, dits] = [sonsDe(lines), sonsDe(paroles.map((s) => s.text))];
  const communs = alignes(prevus, dits);
  if (communs.length * 3 < Math.max(prevus.length, dits.length) * 2) return;

  const phrases: Phrase[] = [];
  for (const [i, line] of lines.entries()) {
    const siens = communs.filter(([p]) => p.rang === i).map(([, d]) => d.rang);
    const longueur = prevus.filter((p) => p.rang === i).length;
    if (!siens.length || siens.length * 3 < longueur) return;
    // Quelques sons égarés dans le segment voisin ne déplacent pas la phrase.
    const rangs = siens.filter((r) => siens.filter((s) => s === r).length * 4 >= siens.length);
    phrases.push({ line, start: paroles[rangs[0]].start, end: paroles[rangs[rangs.length - 1]].end });
  }
  return { phrases, paroles, bruits };
}

/** Paires de sons identiques dans le meilleur alignement des deux suites. */
function alignes<T extends { son: string }>(a: T[], b: T[]) {
  const cout = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? 0 : j)));
  for (let i = 1; i <= a.length; i++) {
    cout[i][0] = i;
    for (let j = 1; j <= b.length; j++)
      cout[i][j] = Math.min(cout[i - 1][j] + 1, cout[i][j - 1] + 1, cout[i - 1][j - 1] + Number(a[i - 1].son !== b[j - 1].son));
  }
  const paires: [T, T][] = [];
  for (let [i, j] = [a.length, b.length]; i && j; ) {
    const egal = a[i - 1].son === b[j - 1].son;
    if (cout[i][j] === cout[i - 1][j - 1] + Number(!egal)) {
      if (egal) paires.unshift([a[i - 1], b[j - 1]]);
      i--;
      j--;
    } else if (cout[i][j] === cout[i - 1][j] + 1) i--;
    else j--;
  }
  return paires;
}
