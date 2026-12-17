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

// Écarter un fondu au noir. À différence comparable, préférer le milieu
// de la tranche, comme pour les anciens films à plan fixe.
export function distinct(samples: Sample[], previous?: Sample) {
  function score(sample: Sample) {
    let light = 0,
      delta = 0;
    const p = sample.pixels;
    for (let i = 0; i < p.length; i++) {
      if (i % 4 === 3) continue;
      light += p[i];
      if (previous) delta += Math.abs(p[i] - previous.pixels[i]);
    }
    const count = p.length * 0.75;
    if (light / count < 10) return -Infinity;
    return delta / count;
  }
  return samples.reduce((best, s) => (score(s) > score(best) + 3 ? s : best));
}

export async function keyFrames(video: HTMLVideoElement, duration: number, n: number, check: () => void) {
  const thumbnail = document.createElement('canvas');
  thumbnail.width = 12;
  thumbnail.height = 16;
  const ctx = thumbnail.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Capture impossible. Redémarre le Studio.');
  const frames: Frame[] = [];
  let previous: Sample | undefined;
  for (let i = 0; i < n; i++) {
    const choices: Sample[] = [];
    for (const fraction of [0.2, 0.5, 0.8]) {
      check();
      await new Promise<void>((resolve, reject) => {
        const done = (ok: boolean) => {
          clearTimeout(timer);
          video.onseeked = null;
          video.onerror = null;
          if (ok) resolve();
          else reject(new Error('Lecture interrompue. Vérifie le MP4 et réessaie.'));
        };
        const timer = setTimeout(() => done(false), 4000);
        video.onseeked = () => done(true);
        video.onerror = () => done(false);
        video.currentTime = (duration * (i + fraction)) / n;
      });
      ctx.drawImage(video, 0, 0, 12, 16);
      choices.push({ ...capture(video), pixels: ctx.getImageData(0, 0, 12, 16).data });
    }
    previous = distinct([choices[1], choices[0], choices[2]], previous);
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
