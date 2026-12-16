import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { rendre } from '../../desktop/src/moteur/rendu.ts';
import { defaultMix } from '../../src/lib/mix.ts';

const lot = process.env.STUDIO_OUTILS_REELS;
test('le lot du Studio monte des voix séparées par un WebM muet, même sans incrustation disponible', { skip: !lot }, async () => {
  const chemins = JSON.parse(readFileSync(join(lot, 'outils.json'), 'utf8')).chemins;
  const outils = { ffmpeg: join(lot, chemins.ffmpeg), ffprobe: join(lot, chemins.ffprobe) };
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true });
  const dossier = mkdtempSync(join(tmpdir(), "studio d'essai "));
  const film = join(dossier, 'film.mp4');
  const son = (t) => {
    const pcm = ff('-ss', String(t), '-i', film, '-t', '0.3', '-ac', '1', '-ar', '16000', '-f', 's16le', '-');
    assert.ok(pcm.length > 8000);
    let puissance = 0;
    for (let i = 0; i < pcm.length; i += 2) puissance += pcm.readInt16LE(i) ** 2;
    return Math.sqrt((2 * puissance) / pcm.length);
  };
  const scene = (t) => ff('-ss', String(t), '-i', film, '-frames:v', '1', '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
  try {
    const clips = ['red', 'green', 'blue'].map((couleur, i) => {
      const chemin = join(dossier, String(i));
      const args =
        i === 1
          ? ['-c:v', 'libvpx-vp9', '-f', 'webm']
          : ['-f', 'lavfi', '-i', 'sine=frequency=440', '-c:v', 'libx264', '-c:a', 'aac', '-f', 'mp4'];
      ff('-f', 'lavfi', '-i', `color=${couleur}:s=144x256:r=30`, ...args, '-t', '1', chemin);
      return chemin;
    });
    const srt = '1\n00:00:00,000 --> 00:00:00,900\nBonjour\n';
    const sources = { clips, mix: defaultMix, srt };
    const etapes = [];
    const controle = new AbortController();
    const livrer = async (f, mode) => {
      copyFileSync(f, film);
      return mode;
    };
    assert.equal(await rendre(dossier, outils, sources, controle.signal, (_, p) => etapes.push(p), livrer), 'incrustes');
    assert.deepEqual(
      etapes,
      [...etapes].sort((a, b) => a - b),
    );
    // La première scène rouge ne contient de blanc que si libass a dessiné le dialogue.
    const image = ff('-ss', '0.3', '-i', film, '-frames:v', '1', '-vf', 'scale=360:640', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
    assert.ok(image.some((v, i) => i % 3 === 0 && v > 180 && image[i + 1] > 180 && image[i + 2] > 180));
    assert.ok(son(0.3) > 100 && son(1.3) < 5 && son(2.3) > 100);
    assert.ok(scene(0.95)[0] > 160 && scene(1.05)[1] > 70 && scene(2.05)[2] > 160);
    const musique = join(dossier, 'musique.wav');
    ff('-f', 'lavfi', '-i', 'sine=frequency=220', '-t', '0.4', musique);
    const mix = { ...defaultMix, music: 'wav', volume: 50 };
    assert.equal(await rendre(dossier, outils, { ...sources, mix, musique }, controle.signal, () => {}, livrer, true), 'separes');
    assert.ok(son(1.3) > 100, 'La musique doit continuer sur le plan sans voix');
    const valide = readFileSync(film);
    await assert.rejects(
      rendre(
        dossier,
        outils,
        sources,
        controle.signal,
        (_, p) => {
          if (p > 0) controle.abort();
        },
        livrer,
      ),
      { name: 'AbortError' },
    );
    await assert.rejects(
      rendre(
        dossier,
        outils,
        { clips: clips.slice(0, 1), mix: defaultMix, srt: '' },
        new AbortController().signal,
        () => {},
        async () => {
          throw Object.assign(new Error('Disque plein'), { code: 'ENOSPC' });
        },
      ),
      { code: 'ENOSPC' },
    );
    assert.deepEqual(readFileSync(film), valide);
    assert.ok(!readdirSync(dossier).some((n) => n.startsWith('rendu-')));
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});
