import type { Recognition } from './speech';
import { fits, spokenWords, type Timing } from './timing';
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
export function acousticTiming(lines: string[], speech: Recognition, duration: number, accepted: boolean) {
  if (!speech.levels?.length || !lines.length) return;
  if (!accepted && spokenWords(lines.join(' ')).join(' ') !== spokenWords(speech.text || '').join(' ')) return;
  const times = phrasesBySound(speech.levels, duration);
  if (fits(times, lines.length, duration)) return { times, approximate: true };
}
