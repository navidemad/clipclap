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
  const threshold = manual ? 0.008 : Math.max(0.008, levels.reduce((a, b) => Math.max(a, b), 0) * 0.065);
  const parts: Timing[] = [];
  for (let i = 0; i < levels.length; i++) {
    if (levels[i] < threshold) continue;
    const last = parts.at(-1);
    if (last && i / 50 - last.end < (manual ? 0.22 : 0.36)) last.end = (i + 1) / 50;
    else parts.push({ start: i / 50, end: (i + 1) / 50 });
  }
  return parts.filter((p) => p.end - p.start >= 0.15);
}
export function pauseChoices(levels: number[], duration: number) {
  const regions = soundRegions(levels, true);
  return regions
    .slice(1)
    .map((region, i) => ({ end: regions[i].end, start: region.start }))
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
