import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setTimeout as patienter } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

import { rendre } from '../../desktop/src/moteur/rendu.ts';
import { retirerAbandons } from '../../desktop/src/moteur/travail.ts';
import { buildAss } from '../../src/lib/ass.ts';
import { defaultMix } from '../../src/lib/mix.ts';
import { POLICE } from '../../src/lib/planMontage.ts';

const lot = process.env.STUDIO_OUTILS_REELS;
function outilsDuLot() {
  const chemins = JSON.parse(readFileSync(join(lot, 'outils.json'), 'utf8')).chemins;
  return { ffmpeg: join(lot, chemins.ffmpeg), ffprobe: join(lot, chemins.ffprobe), police: join('src/public', POLICE.fichier) };
}

test('le lot du Studio monte des voix séparées par un WebM muet, même sans incrustation disponible', { skip: !lot }, async () => {
  const outils = outilsDuLot();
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
    // Mot par mot : la couleur du personnage n'apparaît que si le FFmpeg livré lit le fichier animé avec notre police.
    const vert = (t) => {
      const pixels = ff('-ss', String(t), '-i', film, '-frames:v', '1', '-vf', 'scale=360:640', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
      let n = 0;
      for (let i = 0; i < pixels.length; i += 3) if (pixels[i] < 110 && pixels[i + 1] > 190 && pixels[i + 2] < 110) n++;
      return n;
    };
    assert.equal(vert(0.3), 0);
    const mots = [
      { text: 'BONJOUR', start: 0, end: 0.4 },
      { text: 'TOI', start: 0.4, end: 0.8 },
    ];
    const ass = buildAss([{ start: 0, end: 0.8, mots, couleur: '#20f030', scene: 0, echelle: 1 }], defaultMix);
    assert.equal(await rendre(dossier, outils, { ...sources, ass }, controle.signal, () => {}, livrer), 'incrustes');
    assert.ok(vert(0.3) > 1.5 * vert(0.7) && vert(0.7) > 50, `Mots colorés : ${vert(0.3)} puis ${vert(0.7)} pixels`);
    assert.equal(vert(0.9), 0);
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

test('le montage sans incrustation conserve 30 i/s quand les plans durent une fraction de seconde de plus', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const dossier = mkdtempSync(join(tmpdir(), 'studio-cadence-'));
  try {
    // Comme les 145 images de Grok, 25 images à 24 i/s donnent un plan dont la durée n'est pas entière en ms.
    // Sur un aplat fixe, l'arrondi du MP4 ne reproduit pas le défaut observé sur les plans en mouvement.
    const plan = join(dossier, 'plan.mp4');
    const mire = "testsrc2=s=144x256:r=24,negate=enable='mod(n,2)'";
    execFileSync(outils.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', mire, '-frames:v', '25', '-c:v', 'libx264', plan], {
      windowsHide: true,
    });
    const sources = { clips: [plan, plan, plan], mix: defaultMix, srt: '' };
    await rendre(
      dossier,
      outils,
      sources,
      new AbortController().signal,
      () => {},
      async (film) => {
        const probe = execFileSync(outils.ffprobe, [
          '-v',
          'error',
          '-select_streams',
          'v',
          '-show_entries',
          'stream=nb_frames,avg_frame_rate',
          '-of',
          'json',
          film,
        ]);
        assert.deepEqual(JSON.parse(probe).streams, [{ nb_frames: '93', avg_frame_rate: '30/1' }]);
      },
    );
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test('un rendu tué laisse son dossier, que le démarrage suivant retire sans toucher au reste', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const dossier = mkdtempSync(join(tmpdir(), 'studio-abandon-'));
  const attendre = async (condition) => {
    const fin = Date.now() + 15000;
    while (!(await condition())) {
      if (Date.now() > fin) throw new Error('Délai dépassé');
      await patienter(20);
    }
  };
  const rendus = () => readdirSync(dossier).filter((n) => n.startsWith('rendu-'));
  try {
    const plan = join(dossier, 'plan.mp4');
    execFileSync(outils.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=24', '-t', '4', '-c:v', 'libx264', plan], {
      windowsHide: true,
    });
    mkdirSync(join(dossier, 'originaux'));
    const module = pathToFileURL(join(import.meta.dirname, '../../desktop/src/moteur/rendu.ts')).href;
    const sources = { clips: [plan, plan, plan], mix: defaultMix, srt: '' };
    const code = `import { rendre } from ${JSON.stringify(module)};
      await rendre(${JSON.stringify(dossier)}, ${JSON.stringify(outils)}, ${JSON.stringify(sources)}, new AbortController().signal, () => {}, async () => {});`;
    const app = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: 'ignore', windowsHide: true });
    const sortie = once(app, 'exit');
    // Tué en plein travail, une scène déjà préparée : le « finally » du rendu ne s'exécute pas.
    await attendre(() => rendus().some((n) => existsSync(join(dossier, n, '0.wav'))));
    app.kill('SIGKILL');
    await sortie;
    assert.equal(rendus().length, 1);
    // Sous Windows, le FFmpeg orphelin retient son fichier quelques instants : un démarrage suivant finit le travail.
    await attendre(async () => {
      await retirerAbandons(dossier);
      return !rendus().length;
    });
    assert.deepEqual(readdirSync(dossier).sort(), ['originaux', 'plan.mp4']);
  } finally {
    rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
  }
});
