import type { Input } from 'mediabunny';
import type { Dialogue } from './dialogues.svelte';
import { durationLabel } from './text';
import type { Alerte } from './visual';

export interface Clip {
  n: number;
  title: string;
  expected: number;
  line: string;
  url?: string;
  /** Changements de plan demandés par le prompt de cette vidéo, en secondes. */
  coupes?: number[];
}
export interface Report {
  warnings: string[];
  /** Défaut mesuré qu’aucun choix de réalisation n’explique : son absent ou écran noir. Les autres alertes demandent un regard. */
  refaire?: true;
  /** Ce qu’il faut voir à la place, prêt à entrer dans la consigne : sans elle, la nouvelle vidéo sortirait pareille. */
  corrections?: string[];
  noAudioTrack?: boolean;
  first?: string;
  last?: string;
}
export type Reviewed = Clip & {
  report?: Report;
  dialogue?: Dialogue;
  findings?: Alerte[];
  /** Alertes d’une prise que le créateur garde telle quelle : elles ne sont plus dans `report`. */
  gardees?: string[];
};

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

const NOIR = 'Écran noir pendant au moins 1 s.';
const IMMOBILE = 'Image presque immobile pendant au moins 3 s.';
const CORRECTIONS_VUES: Record<string, string> = {
  [NOIR]: 'Une image éclairée et lisible du début à la fin, sans passage au noir.',
  [IMMOBILE]: 'Un mouvement visible du début à la fin, par les gestes, les regards ou la caméra, sans image figée.',
};
/** Une mesure et ce qu’elle demande de changer. Sans `correction`, le contrôle n’a rien trouvé de précis. */
function signaler(report: Report, warning: string, correction?: string) {
  report.warnings.push(warning);
  if (correction) report.corrections = [...(report.corrections ?? []), correction];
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
    if (black && (i - dark) * step >= 1) warnings.add(NOIR);
    if (black || delta > (pixels.length / 4) * 3 * 2) {
      anchor = pixels;
      since = i;
    } else if ((i - since) * step >= 3) warnings.add(IMMOBILE);
  }
  return [...warnings];
}

/** Écart moyen par couleur entre deux vues, de 0 à 255. */
function ecart(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let total = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) total += Math.abs(a[i] - b[i]);
  return total / (a.length * 0.75);
}
/** Instants où l'image change d'un coup au milieu d'une prise. `ecarts[i]` sépare l'image i de la précédente.
    Un mouvement rapide ou un éclair s'étale sur plusieurs images : une coupe est seule à dépasser ses voisines.
    Réglé sur 22 vidéos locales : les coupes repérées valent 28 à 75 et au moins 2,8 fois leurs voisines, le reste ne réunit jamais 20 et 2. */
const VOISINES = 6;
export function sauts(ecarts: number[], instants: number[]) {
  return instants.filter((_, i) => {
    const autour = [...ecarts.slice(Math.max(0, i - VOISINES), i), ...ecarts.slice(i + 1, i + 1 + VOISINES)];
    return ecarts[i] >= 20 && ecarts[i] >= 2 * (Math.max(0, ...autour) + 1);
  });
}
/** Happy Wan coupe à moins de 0,1 s de l’instant demandé, mesuré sur les 25 changements de plan du « Garage de Tino ». */
const ECART_COUPE = 0.3;
/** Sauts qu’aucun plan demandé n’explique. Un plan demandé n’en explique qu’un, le plus proche. */
export function sautsImprevus(vus: number[], prevues: number[]) {
  const voulus = new Set(
    prevues.map(
      (prevue) =>
        vus.filter((vu) => Math.abs(vu - prevue) <= ECART_COUPE).toSorted((a, b) => Math.abs(a - prevue) - Math.abs(b - prevue))[0],
    ),
  );
  return vus.filter((vu) => !voulus.has(vu));
}
export function avisSauts(instants: number[]) {
  if (!instants.length) return;
  const temps = instants.map((t) => `${t.toFixed(1).replace('.', ',')} s`);
  const liste = temps.length > 1 ? `${temps.slice(0, -1).join(', ')} et ${temps.at(-1)}` : temps[0];
  return `L’image change d’un coup vers ${liste}. Vérifie les personnages, les objets et le décor.`;
}

async function checkSound(input: Input, end: number, report: Report) {
  const track = await input.getPrimaryAudioTrack();
  if (!track) {
    report.noAudioTrack = true;
    report.refaire = true;
    return 'Aucune piste sonore malgré le dialogue prévu.';
  }
  const { AudioBufferSink } = await import('mediabunny');
  for await (const { buffer } of new AudioBufferSink(track).buffers(0, end)) {
    for (let i = 0; i < buffer.numberOfChannels; i++) if (buffer.getChannelData(i).some((value) => Math.abs(value) > 0.003)) return;
  }
  report.refaire = true;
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
  if (warning)
    signaler(report, warning, `Le geste et les répliques remplissent les ${durationLabel(clip.expected)} prévues, sans être coupés.`);
  if (seconds > 90) {
    report.warnings.push('Vidéo de plus de 90 s. Vérifie l’image et le son à la main.');
    return;
  }
  if (clip.line) {
    const sound = await checkSound(input, end, report).catch(() => 'Son non vérifié. Écoute la scène.');
    if (sound) signaler(report, sound, report.refaire && 'Des voix claires et bien audibles, du premier au dernier mot.');
  }
  const { CanvasSink } = await import('mediabunny');
  const sink = new CanvasSink(video, { width: 216, height: 384, fit: 'contain', poolSize: 2 });
  const steps = Math.ceil(seconds * 2);
  const canvas = document.createElement('canvas');
  canvas.width = 216;
  canvas.height = 384;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error();
  const vue = () => canvas.toDataURL('image/jpeg', 0.85);
  const samples: Uint8ClampedArray[] = [];
  const ecarts: number[] = [];
  const instants: number[] = [];
  let avant: Uint8ClampedArray | undefined;
  // Une seule lecture de toutes les images : un saut entre deux prélèvements d'une demi-seconde passerait inaperçu.
  for await (const { canvas: image, timestamp } of sink.canvases(start, end)) {
    const t = timestamp - start;
    ctx.drawImage(image, 0, 0, 27, 48);
    const pixels = ctx.getImageData(0, 0, 27, 48).data;
    // Chaque prélèvement garde l'image affichée à son instant, donc la dernière reçue avant lui.
    while (avant && samples.length < steps && (samples.length * seconds) / steps < t) samples.push(avant);
    ecarts.push(avant ? ecart(avant, pixels) : 0);
    instants.push(t);
    ctx.drawImage(image, 0, 0);
    if (!avant) report.first = vue();
    avant = pixels;
  }
  if (!avant) throw new Error();
  report.last = vue();
  while (samples.length <= steps) samples.push(avant);
  const vues = visualWarnings(samples, seconds);
  if (vues.includes(NOIR)) report.refaire = true;
  for (const vue of vues) signaler(report, vue, CORRECTIONS_VUES[vue]);
  const saut = avisSauts(sautsImprevus(sauts(ecarts, instants), clip.coupes ?? []));
  if (saut)
    signaler(report, saut, 'Après chaque changement de plan, les mêmes personnages, tenues, objets et décor. Aucune coupe imprévue.');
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
