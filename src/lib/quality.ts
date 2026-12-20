import type { Input } from 'mediabunny';
import type { Dialogue } from './dialogues.svelte';
import { durationLabel } from './text';

export interface Clip {
  n: number;
  title: string;
  expected: number;
  line: string;
  url?: string;
}
export interface Report {
  warnings: string[];
  noAudioTrack?: boolean;
  first?: string;
  last?: string;
}
export type Reviewed = Clip & { report?: Report; dialogue?: Dialogue; findings?: string[] };

/** Les scènes sans vidéo ne font pas partie de l’analyse en cours. */
export function qualitySummary(clips: Reviewed[]) {
  const received = clips.filter((clip) => clip.url);
  return {
    total: received.length,
    pending: received.filter((clip) => !clip.report).length,
    flagged: received.filter((clip) => clip.report?.warnings.length).length,
  };
}

export function durationWarning(seconds: number, expected: number) {
  if (expected && Math.abs(seconds - expected) >= 0.5)
    return `Durée reçue : ${durationLabel(seconds)} au lieu de ${durationLabel(expected)}.`;
}

// Deux prélèvements par seconde. Comparer à l'image de départ de la série
// pour ne pas assimiler un déplacement lent à un arrêt sur image.
export function visualWarnings(samples: Uint8ClampedArray[], seconds: number) {
  const warnings = new Set<string>();
  let anchor = samples[0];
  let since = 0,
    dark = 0;
  const step = seconds / (samples.length - 1);
  for (const [i, pixels] of samples.entries()) {
    let delta = 0,
      bright = 0;
    for (let j = 0; j < pixels.length; j += 4) {
      if (Math.max(pixels[j], pixels[j + 1], pixels[j + 2]) > 18) bright++;
      for (let c = j; c < j + 3; c++) delta += Math.abs(pixels[c] - anchor[c]);
    }
    const black = bright <= (pixels.length / 4) * 0.02;
    if (!black) dark = i + 1;
    if (black && (i - dark) * step >= 1) warnings.add('Écran noir pendant au moins 1 s.');
    if (black || delta > (pixels.length / 4) * 3 * 2) {
      anchor = pixels;
      since = i;
    } else if ((i - since) * step >= 3) warnings.add('Image presque immobile pendant au moins 3 s.');
  }
  return [...warnings];
}

async function checkSound(input: Input, end: number, report: Report) {
  const track = await input.getPrimaryAudioTrack();
  if (!track) {
    report.noAudioTrack = true;
    return 'Aucune piste sonore malgré le dialogue prévu.';
  }
  const { AudioBufferSink } = await import('mediabunny');
  for await (const { buffer } of new AudioBufferSink(track).buffers(0, end)) {
    for (let i = 0; i < buffer.numberOfChannels; i++) if (buffer.getChannelData(i).some((value) => Math.abs(value) > 0.003)) return;
  }
  return 'Son absent ou très faible malgré le dialogue prévu.';
}

async function inspect(input: Input, clip: Clip, report: Report) {
  const video = await input.getPrimaryVideoTrack();
  if (!video) throw new Error();
  const start = await video.getFirstTimestamp();
  const end = await video.computeDuration();
  const seconds = end - start;
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error();
  const warning = durationWarning(seconds, clip.expected);
  if (warning) report.warnings.push(warning);
  if (seconds > 90) {
    report.warnings.push('Vidéo de plus de 90 s. Vérifie l’image et le son à la main.');
    return;
  }
  if (clip.line) {
    const sound = await checkSound(input, end, report).catch(() => 'Son non vérifié. Écoute la scène.');
    if (sound) report.warnings.push(sound);
  }
  const { CanvasSink } = await import('mediabunny');
  const sink = new CanvasSink(video, { width: 216, height: 384, fit: 'contain', poolSize: 2 });
  const steps = Math.ceil(seconds * 2);
  const times = Array.from({ length: steps + 1 }, (_, i) => start + Math.min((i * seconds) / steps, seconds * 0.999));
  const canvas = document.createElement('canvas');
  canvas.width = 216;
  canvas.height = 384;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error();
  const samples: Uint8ClampedArray[] = [];
  for await (const frame of sink.canvasesAtTimestamps(times)) {
    if (!frame) throw new Error();
    if (!samples.length || samples.length === steps) {
      ctx.drawImage(frame.canvas, 0, 0);
      report[samples.length ? 'last' : 'first'] = canvas.toDataURL('image/jpeg', 0.85);
    }
    ctx.drawImage(frame.canvas, 0, 0, 27, 48);
    samples.push(ctx.getImageData(0, 0, 27, 48).data);
  }
  if (samples.length !== times.length) throw new Error();
  report.warnings.push(...visualWarnings(samples, seconds));
}

export async function inspectClip(clip: Clip & { url: string }, signal: AbortSignal): Promise<Report> {
  const report: Report = { warnings: [] };
  const { Input, ALL_FORMATS, BlobSource } = await import('mediabunny');
  const blob = await (await fetch(clip.url, { signal })).blob();
  signal.throwIfAborted();
  const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS });
  const dispose = () => input.dispose();
  signal.addEventListener('abort', dispose, { once: true });
  try {
    await inspect(input, clip, report).catch(() => report.warnings.push('Contrôle incomplet. Regarde et écoute la scène.'));
    return report;
  } finally {
    signal.removeEventListener('abort', dispose);
    if (!signal.aborted) input.dispose();
  }
}
