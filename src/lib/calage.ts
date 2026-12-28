import { dansPlans, passagesParles } from './audioCues';
import { syllabes } from './motsSousTitres';
import { motsDits } from './nombres';
import { type Phrase, rangerPhrases } from './phrasesEntendues';
import type { Recognition } from './speech';
import { alignSpeech, avecMarges, partagerMots, type Timing } from './timing';

/** Erreur courante d'un repère de Whisper Base, qui arrondit souvent à la seconde. */
const ARRONDI = 0.5;
/** Un souffle reste au moins quatre fois sous le niveau fort de la voix. En moyenne sur le passage, sur seize vraies prises
    (29 décembre 2026) : 0,22 au plus pour les souffles, 0,31 au moins pour les voix. */
const SOUFFLE = 0.25;
/** Changer de phrase sans pause, ou prendre un son hors des plans parlés, reste possible mais doit se justifier. */
const SANS_PAUSE = 1;
const HORS_PLAN = 0.3;

const commun = (a: Timing, b: Timing) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
const duree = (sons: Timing[]) => sons.reduce((t, s) => t + s.end - s.start, 0);
/** Durée relative d'une phrase : ses syllabes, nombres dits en lettres, et la dernière qui s'allonge. */
const longueur = (phrases: Phrase[]) => phrases.reduce((t, { line }) => motsDits(line).reduce((n, mot) => n + syllabes(mot), t + 0.5), 0);
type Son = Timing & { prevu: boolean };

/** Temps des phrases d'une scène écoutée : Whisper dit à peu près où chacune se trouve, le son mesuré dit quand elle commence et finit.
    Rien si les phrases ne se retrouvent pas dans l'écoute, ou si le son ne sépare pas les voix. */
export function calerVoix(lines: string[], speech: Recognition, duration: number, plans: Timing[] = []) {
  const { levels } = speech;
  const ecoute = levels?.length ? rangerPhrases(lines, speech, duration) : undefined;
  if (!levels || !ecoute) return;
  const { phrases, paroles, bruits } = ecoute;
  const sons = voixMesurees(levels, duration, plans, paroles, bruits);
  // Une musique couvre les pauses. Une voix trop faible pour être mesurée ne se place pas sur celle d'un autre.
  const muet = paroles.some((p, i) => {
    const zone = {
      start: i ? (paroles[i - 1].end + p.start) / 2 : 0,
      end: i + 1 < paroles.length ? (p.end + paroles[i + 1].start) / 2 : duration,
    };
    return sons.reduce((t, s) => t + Math.max(0, commun(s, zone)), 0) < 0.15;
  });
  if (muet || sons.length < paroles.length) return;
  const parts = placer(phrases, sons);
  const times = parts && avecMarges(parts, duration);
  return times && { times, approximate: alignSpeech(lines, speech, duration)?.approximate ?? true };
}

/** Passages du son qui peuvent être une voix, sans les souffles ni les bruits que Whisper a reconnus. */
function voixMesurees(levels: number[], duration: number, plans: Timing[], paroles: Timing[], bruits: Timing[]): Son[] {
  const fort = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)];
  const moyenne = ({ start, end }: Timing) => {
    const siens = levels.slice(Math.round(start * 50), Math.round(end * 50));
    return siens.reduce((a, b) => a + b, 0) / siens.length;
  };
  const mesures = passagesParles(levels).filter((p) => p.start < duration);
  const prevus = dansPlans(mesures, plans);
  return mesures.flatMap((m) => {
    const proche = paroles.reduce((a, b) => (commun(m, b) > commun(m, a) ? b : a));
    if (moyenne(m) < fort * SOUFFLE || bruits.some((b) => commun(m, b) > commun(m, proche))) return [];
    // Sans plan prévu, un bruit loin de toute parole n'est pas une voix.
    if (!plans.length && commun(m, proche) < -ARRONDI) return [];
    const parts = prevus.filter((p) => commun(m, p) > 0);
    // Une voix en avance ou en retard sur son plan reste entière si Whisper l'a entendue d'un bloc.
    const entier = !parts.length || (m.start > proche.start - ARRONDI && m.end < proche.end + ARRONDI);
    return (entier ? [m] : parts).map(({ start, end }) => ({ start, end, prevu: parts.length > 0 }));
  });
}

/** Meilleur partage des sons entre les phrases, dans l'ordre. Chaque phrase doit durer à peu près le temps de ses mots,
    changer dans une pause et rester près du moment où Whisper l'a entendue. */
function placer(phrases: Phrase[], sons: Son[]): Timing[] | undefined {
  const debit = duree(sons.filter((s) => s.prevu)) / longueur(phrases);
  if (!debit) return;
  // meilleurs[i][j] : les `i` premières phrases placées sur les `j` premiers sons.
  const meilleurs: ({ cout: number; parts: Timing[] } | undefined)[][] = Array.from({ length: phrases.length + 1 }, () => []);
  meilleurs[0][0] = { cout: 0, parts: [] };
  for (let i = 0; i <= phrases.length; i++)
    for (let j = 0; j <= sons.length; j++) {
      const ici = meilleurs[i][j];
      if (!ici) continue;
      const proposer = (a: number, b: number, cout: number, parts: Timing[]) => {
        const total = ici.cout + cout;
        if (total < (meilleurs[a][b]?.cout ?? Infinity)) meilleurs[a][b] = { cout: total, parts: [...ici.parts, ...parts] };
      };
      if (j < sons.length && !sons[j].prevu) proposer(i, j + 1, 0, []);
      for (let a = i + 1; a <= phrases.length; a++)
        for (let b = j + 1; b <= sons.length; b++) {
          const dites = phrases.slice(i, a);
          const pris = sons.slice(j, b);
          const parts = partagerMots(
            dites.map((p) => p.line),
            pris,
          );
          const rythme = Math.log(duree(pris) / (debit * longueur(dites)));
          const loin = parts.reduce((t, { start, end }, k) => {
            const hors = Math.max(0, dites[k].start - ARRONDI - start, end - dites[k].end - ARRONDI);
            return t + hors * hors;
          }, 0);
          proposer(a, b, rythme * rythme + loin + (dites.length - 1) * SANS_PAUSE + pris.filter((s) => !s.prevu).length * HORS_PLAN, parts);
        }
    }
  return meilleurs[phrases.length][sons.length]?.parts;
}
