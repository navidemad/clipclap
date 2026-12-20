export interface Frame {
  t: number;
  data: string;
}
type Sample = Frame & { pixels: Uint8ClampedArray };

export function capture(video: HTMLVideoElement): Frame {
  if (video.readyState < 2 || video.seeking || !video.videoWidth) throw new Error('Attends que la vidéo s’affiche et réessaie.');
  const canvas = document.createElement('canvas');
  canvas.width = 432;
  canvas.height = Math.round((432 * video.videoHeight) / video.videoWidth);
  canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height);
  return { t: Math.round(video.currentTime * 10) / 10, data: canvas.toDataURL('image/jpeg', 0.82) };
}

function sombre({ pixels }: Sample) {
  let total = 0;
  for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3) total += pixels[i];
  return total / (pixels.length * 0.75) < 10;
}

// Écarter un fondu au noir. À différence comparable, préférer le milieu
// de la tranche, comme pour les anciens films à plan fixe.
export function distinct(samples: Sample[], previous?: Sample) {
  function score(sample: Sample) {
    if (sombre(sample)) return -Infinity;
    if (!previous) return 0;
    let delta = 0;
    const p = sample.pixels;
    for (let i = 0; i < p.length; i++) if (i % 4 !== 3) delta += Math.abs(p[i] - previous.pixels[i]);
    return delta / (p.length * 0.75);
  }
  return samples.reduce((best, s) => (score(s) > score(best) + 3 ? s : best));
}

export async function keyFrames(video: HTMLVideoElement, duration: number, n: number, check: () => void) {
  const thumbnail = document.createElement('canvas');
  thumbnail.width = 12;
  thumbnail.height = 16;
  const ctx = thumbnail.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Capture impossible. Redémarre le Studio.');

  const choisir = async (debut: number, fin: number, previous?: Sample) => {
    const choices: Sample[] = [];
    for (const fraction of [0.2, 0.5, 0.8]) {
      check();
      const time = await new Promise<number | undefined>((resolve, reject) => {
        let presented: number | undefined;
        let seeked = false;
        let fallback: ReturnType<typeof setTimeout>;
        const done = (ok: boolean) => {
          clearTimeout(timer);
          clearTimeout(fallback);
          if (callback != null) video.cancelVideoFrameCallback(callback);
          video.onseeked = null;
          video.onerror = null;
          if (ok) resolve(presented);
          else reject(new Error('Lecture interrompue. Vérifie le MP4 et réessaie.'));
        };
        const timer = setTimeout(() => done(false), 4000);
        const callback = video.requestVideoFrameCallback?.((_now, { mediaTime }) => {
          presented = mediaTime;
          if (seeked) done(true);
        });
        video.onseeked = () => {
          seeked = true;
          if (callback == null || presented != null) done(true);
          else fallback = setTimeout(() => done(true), 200);
        };
        video.onerror = () => done(false);
        video.currentTime = debut + (fin - debut) * fraction;
      });
      ctx.drawImage(video, 0, 0, 12, 16);
      const frame = capture(video);
      // Le décodeur affiche parfois l’image précédente à l’instant demandé.
      // Donner sa position réelle, à la milliseconde, quand Chromium la fournit.
      if (time != null) frame.t = Math.round(time * 1000) / 1000;
      choices.push({ ...frame, pixels: ctx.getImageData(0, 0, 12, 16).data });
    }
    return distinct([choices[1], choices[0], choices[2]], previous);
  };

  const frames: Frame[] = [];
  let bornes = Array.from({ length: n + 1 }, (_, i) => (duration * i) / n);
  let previous: Sample | undefined;
  if (duration > 30 && n >= 4) {
    const accroche = await choisir(1, 2.5);
    // Garder des vues distinctes pour le résultat et la suite immédiate.
    // Si l’ouverture reste noire, revenir à la répartition sur tout le film.
    if (!sombre(accroche)) {
      previous = accroche;
      frames.push({ t: accroche.t, data: accroche.data });
      const recit = Array.from({ length: n - 2 }, (_, i) => 2.5 + ((duration * 0.75 - 2.5) * i) / (n - 3));
      bornes = [...recit, duration * 0.9, duration];
    }
  }
  for (let i = 1; i < bornes.length; i++) {
    previous = await choisir(bornes[i - 1], bornes[i], previous);
    frames.push({ t: previous.t, data: previous.data });
  }
  return frames;
}
/** Extraire localement une seule image vers la fin du clip, avant un éventuel fondu.
 * Un média sans durée ou illisible ne doit jamais bloquer les autres plans. */
export async function continuityFrame(blob: Blob | string, fraction = 0.9): Promise<string | undefined> {
  const video = document.createElement('video');
  const url = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
  try {
    return await new Promise<string | undefined>((resolve) => {
      const done = (value?: string) => {
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => done(), 5000);
      video.muted = true;
      video.preload = 'auto';
      video.onerror = () => done();
      video.onloadedmetadata = () => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return done();
        // Chercher juste avant la fin pour décoder la dernière image plutôt que l'état ended.
        video.currentTime = fraction === 1 ? Math.max(0, video.duration - 0.001) : video.duration * fraction;
      };
      video.onseeked = () => {
        try {
          const { data } = capture(video);
          done(data.startsWith('data:image/jpeg;') ? data : undefined);
        } catch {
          done();
        }
      };
      video.src = url;
    });
  } finally {
    video.onloadedmetadata = video.onseeked = video.onerror = null;
    video.removeAttribute('src');
    video.load();
    if (typeof blob !== 'string') URL.revokeObjectURL(url);
  }
}
