import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { lancer } from '../parcours/app.mjs';
import { ouvrirProjets } from './lancement.mjs';

const lot = process.env.STUDIO_OUTILS_REELS;
test('dix minutes de vidéo, six images clés et le raccord lus aux mêmes instants dans Chromium et FFmpeg', {
  skip: !lot,
  timeout: 120000,
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-dix-minutes-'));
  const { app } = await lancer(dir, lot);
  try {
    const ffmpeg = join(lot, JSON.parse(await readFile(join(lot, 'outils.json'), 'utf8')).chemins.ffmpeg);
    const source = join(dir, 'dix-minutes.mp4');
    const lancerFF = (args) => execFileSync(ffmpeg, ['-v', 'error', '-nostdin', ...args], { timeout: 45000 });
    // Le gris change à chaque image, y compris au dernier dixième. Un décalage d'une image modifie le niveau d'au moins 7.
    lancerFF([
      '-f',
      'lavfi',
      '-i',
      "nullsrc=s=180x320:r=5:d=600,geq=lum='40+mod(N*7,160)':cb=128:cr=128",
      '-an',
      '-vcodec',
      'libx264',
      '-preset',
      'ultrafast',
      '-g',
      '20',
      '-movflags',
      '+faststart',
      source,
    ]);
    const page = await app.firstWindow();
    await page.locator('input[accept="video/*"]').first().setInputFiles(source);
    await page.getByText('Images clés', { exact: true }).first().waitFor();
    await page.reload();
    await page.evaluate(() => {
      const f = window.fetch;
      window.fetch = (u, ...args) => {
        if (String(u).includes('/media/')) throw Error('Copie intégrale dans la page');
        return f(u, ...args);
      };
    });
    await ouvrirProjets(page);
    await page.locator('nav [data-project]').click();
    await page.locator('video[src^="/media/"]').first().waitFor({ timeout: 8000 });
    const entree = join(dir, 'mesure.ts');
    await writeFile(
      entree,
      `import { keyFrames,continuityFrame } from ${JSON.stringify(resolve('src/lib/frames.ts'))}; window.mesure={keyFrames,continuityFrame};`,
    );
    const script = execFileSync('bun', ['build', entree, '--target=browser', '--format=iife'], { encoding: 'utf8' });
    await page.evaluate(script);
    const donnees = await page.evaluate(async () => {
      const lire = async (data) => {
        const image = new Image();
        image.src = data;
        await image.decode();
        const ctx = new OffscreenCanvas(1, 1).getContext('2d');
        ctx.drawImage(image, 0, 0, 1, 1);
        return ctx.getImageData(0, 0, 1, 1).data[0];
      };
      const video = document.querySelector('video[src^="/media/"]');
      if (!video.readyState) await new Promise((ok) => video.addEventListener('loadedmetadata', ok, { once: true }));
      // La même URL locale sans copier dix minutes dans le tas JS de la page.
      const debut = performance.now();
      const images = await window.mesure.keyFrames(video, video.duration, 6, () => {});
      const raccord = await window.mesure.continuityFrame(video.src);
      const ms = Math.round(performance.now() - debut);
      return {
        ms,
        duree: video.duration,
        images: await Promise.all(
          [...images, { t: video.duration * 0.9, data: raccord }].map(async ({ t, data }) => ({ t, gris: await lire(data) })),
        ),
      };
    });
    assert.equal(donnees.duree, 600);
    assert.equal(donnees.images.length, 7);
    const debut = Date.now();
    for (const image of donnees.images) {
      const pixel = lancerFF([
        '-ss',
        String(image.t),
        '-i',
        source,
        '-frames:v',
        '1',
        '-vf',
        'scale=1:1',
        '-pix_fmt',
        'rgb24',
        '-f',
        'rawvideo',
        '-',
      ]);
      image.ffmpeg = pixel[0];
      assert.ok(Math.abs(image.ffmpeg - image.gris) <= 4, JSON.stringify(image));
    }
    console.log(JSON.stringify({ os: process.platform, msFFmpeg: Date.now() - debut, ...donnees }));
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
