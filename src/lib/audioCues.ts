import type { Recognition } from './speech';
import { alignSpeech, avecMarges, fits, partagerMots, partagerVoix, repartirVoix, spokenWords, type Timing } from './timing';
import { SAMPLE_RATE } from './whisperProgress';

// Enveloppe par fenêtre de 20 ms. Garder les respirations courtes dans la même phrase.
export function envelope(pcm: Float32Array) {
  const width = SAMPLE_RATE / 50;
  return Array.from({ length: Math.ceil(pcm.length / width) }, (_, i) => {
    let power = 0;
    for (let j = i * width; j < Math.min(pcm.length, (i + 1) * width); j++) power += pcm[j] * pcm[j];
    return Math.sqrt(power / width);
  });
}
function soundRegions(levels: number[], manual = false) {
  return regions(levels, manual ? 0.008 : Math.max(0.008, levels.reduce((a, b) => Math.max(a, b), 0) * 0.065), manual ? 0.22 : 0.36);
}
function regions(levels: number[], threshold: number, pause: number) {
  const parts: Timing[] = [];
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] < threshold) continue;
    const last = parts.at(-1);
    if (last && i / 50 - last.end < pause) last.end = (i + 1) / 50;
    else parts.push({ start: i / 50, end: (i + 1) / 50 });
  }
  return parts.filter((p) => p.end - p.start >= 0.15);
}
/** Passages parlés d'un clip, sans transcription. Le seuil suit le niveau courant de la voix : un claquement
    isolé ne la masque pas, le bruit de fond du décor et les froissements brefs ne passent pas pour elle. */
export function passagesParles(levels: number[]) {
  const fort = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.95)] ?? 0;
  return regions(levels, Math.max(0.008, fort * 0.15), 0.2);
}
/** Sons tombés dans les plans où une réplique est prévue : un trousseau de clés ou un marteau se mesure comme une voix.
    Marges du modèle, qui parle un peu avant ou après la coupe. Un plan prévu parlé mais silencieux dit que la vidéo
    n'a pas suivi ce découpage : tous les sons restent alors. */
export function dansPlans(sons: Timing[], plans: Timing[]) {
  const garder = (plan: Timing) => ({ start: plan.start - 0.15, end: plan.end + 0.35 });
  const fenetres: Timing[] = [];
  for (const plan of plans.map(garder)) {
    const derniere = fenetres.at(-1);
    if (derniere && plan.start <= derniere.end) derniere.end = plan.end;
    else fenetres.push(plan);
  }
  const communs = (f: Timing) =>
    sons.flatMap((s) => {
      const start = Math.max(s.start, f.start);
      const end = Math.min(s.end, f.end);
      // Coupé par un bord, un son doit durer plus longtemps : le reste d'un bruit passerait pour un début de phrase.
      const entier = start === s.start && end === s.end;
      return end - start >= (entier ? 0.15 : 0.3) ? [{ start, end }] : [];
    });
  if (!plans.length || plans.some((plan) => !communs(plan).length)) return sons;
  return fenetres.flatMap(communs);
}
export function pauseChoices(levels: number[], duration: number) {
  const sons = soundRegions(levels, true);
  return sons
    .slice(1)
    .map((region, i) => ({ end: sons[i].end, start: region.start }))
    .filter((p) => p.start < duration && p.end > 0);
}
export function phrasesBySound(levels: number[], duration: number) {
  return soundRegions(levels).map((p) => ({ start: Math.max(0, p.start - 0.08), end: Math.min(duration, p.end + 0.18) }));
}
export function acousticTiming(lines: string[], speech: Recognition, duration: number, accepted: boolean, plans: Timing[] = []) {
  if (!speech.levels?.length || !lines.length) return;
  if (!accepted && spokenWords(lines.join(' ')).join(' ') !== spokenWords(speech.text || '').join(' ')) return;
  // Avec les plans du prompt, un bruit collé à la voix se détache d'elle : les pauses n'ont plus à tomber juste.
  const times = plans.length
    ? (repartirVoix(lines, dansPlans(passagesParles(speech.levels), plans), duration) ?? [])
    : phrasesBySound(speech.levels, duration);
  if (fits(times, lines.length, duration)) return { times, approximate: true };
}
/** Erreur d'un repère de Whisper Base, qui arrondit souvent à la seconde. */
const ARRONDI = 0.5;
const commun = (a: Timing, b: Timing) => Math.min(a.end, b.end) - Math.max(a.start, b.start);
/** Temps des phrases reconnues : Whisper dit laquelle est dans quel segment, le son mesuré dit quand elle commence et finit.
    Rien si les mots ne correspondent pas, ou si le son ne sépare pas les segments. */
export function calerVoix(lines: string[], speech: Recognition, duration: number, plans: Timing[] = []) {
  const entendu = alignSpeech(lines, speech, duration);
  if (!entendu || !speech.levels?.length) return;
  const segments: (Timing & { lines: string[] })[] = [];
  lines.forEach((line, i) => {
    const { start, end } = entendu.times[i];
    const dernier = segments.at(-1);
    if (entendu.ouvre[i] || !dernier) segments.push({ start, end, lines: [line] });
    else {
      dernier.end = end;
      dernier.lines.push(line);
    }
  });
  const mesures = passagesParles(speech.levels).filter((p) => p.start < duration);
  const prevus = dansPlans(mesures, plans);
  // Sans plan prévu, un bruit loin de tout segment n'est pas une voix.
  const gardes = plans.length ? prevus : prevus.filter((p) => segments.some((s) => commun(p, s) > -ARRONDI));
  // Une phrase dite après la fin de son plan manque à l'appel : reprendre les sons qui suivent dans son segment.
  const retards = segments.flatMap((s) => {
    const siens = gardes.filter((p) => commun(p, s) > 0);
    if (!siens.length || siens.length >= s.lines.length) return [];
    return mesures.filter((p) => p.start > siens[0].start && p.end <= s.end && gardes.every((g) => commun(p, g) <= 0));
  });
  const sons = [...gardes, ...retards].sort((a, b) => a.start - b.start);
  if (sons.length < segments.length) return;
  // Le changement de segment tombe entre deux repères. `partagerVoix` le place ensuite dans la vraie pause.
  const limites = [0, ...segments.slice(1).map((s, i) => (segments[i].end + s.start) / 2), Infinity];
  const parle = segments.map((_, i) => sons.reduce((t, p) => t + Math.max(0, commun(p, { start: limites[i], end: limites[i + 1] })), 0));
  // Une voix trop faible pour être mesurée ne se place pas sur celle d'un autre.
  if (parle.some((t) => t < 0.15)) return;
  // Le partage au nombre de mots suffit si chaque phrase tombe dans le segment où elle a été entendue.
  const estimes = repartirVoix(lines, sons, duration);
  const segmentDe = segments.flatMap((s) => s.lines.map(() => s));
  const dansSegment = (t: Timing, s: Timing) => Math.abs(t.start + t.end - s.start - s.end) / 2 <= (s.end - s.start) / 2 + ARRONDI;
  if (estimes?.every((t, i) => dansSegment(t, segmentDe[i]))) return { times: estimes, approximate: entendu.approximate };
  const parts = partagerVoix(parle, sons, () => ARRONDI).flatMap((zone, i) =>
    partagerMots(
      segments[i].lines,
      sons.filter((p) => commun(p, zone) > 1e-9).map((p) => ({ start: Math.max(p.start, zone.start), end: Math.min(p.end, zone.end) })),
    ),
  );
  const times = avecMarges(parts, duration);
  return times && { times, approximate: entendu.approximate };
}
