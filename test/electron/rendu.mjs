import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { setTimeout as patienter } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

import { rendre } from '../../desktop/src/moteur/rendu.ts';
import { retirerAbandons } from '../../desktop/src/moteur/travail.ts';
import { buildAss, buildAssPhrases } from '../../src/lib/ass.ts';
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
    // Un ancien film pouvait intégrer une musique. Le son du MP4 vient maintenant des prises seules.
    const mix = { ...defaultMix, music: 'wav', volume: 50, duck: false, fade: false };
    assert.equal(await rendre(dossier, outils, { ...sources, mix }, controle.signal, () => {}, livrer, true), 'separes');
    assert.ok(son(0.3) > 100 && son(1.3) < 5 && son(2.3) > 100, 'Le plan sans voix doit rester muet');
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

test('déplacer les sous-titres d’une scène les monte dans cette scène, sans rien changer aux autres', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true, maxBuffer: 1e8 });
  const dossier = mkdtempSync(join(tmpdir(), 'studio-position-'));
  try {
    const clip = join(dossier, 'noir.mp4');
    ff('-f', 'lavfi', '-i', 'color=black:s=720x1280:r=30', '-t', '1', '-c:v', 'libx264', clip);
    const film = join(dossier, 'film.mp4');
    const texte = 'Bonjour toi, une phrase assez longue pour passer à la ligne';
    const cues = [0, 1].map((scene) => ({ start: scene + 0.1, end: scene + 0.9, text: texte, scene }));
    const srt = cues.map((c, i) => `${i + 1}\n00:00:0${i},100 --> 00:00:0${i},900\n${texte}\n\n`).join('');
    const phrase = { ...defaultMix, mots: false };
    const haute = { ...phrase, positions: { 5: 120 } };
    const image = async (mix, ass) => {
      await rendre(
        dossier,
        outils,
        { clips: [clip, clip], mix, srt, ass },
        new AbortController().signal,
        () => {},
        async (f) => {
          copyFileSync(f, film);
        },
      );
      return [0.5, 1.5].map((t) => ff('-ss', String(t), '-i', film, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-'));
    };
    // Première et dernière ligne claires de l’image
    const lignes = (gris) => [gris.findIndex((v) => v > 180), gris.findLastIndex((v) => v > 180)].map((i) => Math.floor(i / 1080));
    const avant = (await image(phrase)).map(lignes);
    assert.ok(avant[0][1] - avant[0][0] > 105, 'la phrase doit tenir sur plusieurs lignes pour comparer aussi les retours');
    const apres = (await image(haute, buildAssPhrases(cues, haute, [2, 5]))).map(lignes);
    assert.deepEqual(apres[0], avant[0], 'la scène 2 garde sa place et ses lignes');
    const ecart = ((120 - 70) * 1920) / 288;
    for (const bord of [0, 1]) assert.ok(Math.abs(avant[1][bord] - apres[1][bord] - ecart) <= 2, `${avant[1]} puis ${apres[1]}`);
    const mots = [0, 1].map((scene) => ({
      start: scene + 0.1,
      end: scene + 0.9,
      mots: [{ text: 'BONJOUR', start: scene + 0.1, end: scene + 0.9 }],
      couleur: '#ffffff',
      scene,
      echelle: 1,
    }));
    const [bas, haut] = (await image(defaultMix, buildAss(mots, { ...defaultMix, positions: { 5: 120 } }, [2, 5]))).map(lignes);
    assert.ok(Math.abs(bas[1] - haut[1] - ecart) <= 2, `${bas} puis ${haut}`);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test('une prise Grok remplit tout le cadre du film, une vidéo d’un autre format reste entière', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true, maxBuffer: 1e7 });
  const dossier = mkdtempSync(join(tmpdir(), 'studio-cadre-'));
  try {
    // Grok rend du 720 × 1264 : 8 lignes noires en haut et en bas se voient dans TikTok. Un 4:3 rogné perdrait un personnage.
    const clips = ['720x1264', '640x480'].map((taille, i) => {
      const chemin = join(dossier, i + '.mp4');
      ff('-f', 'lavfi', '-i', `color=white:s=${taille}:r=24`, '-frames:v', '24', '-c:v', 'libx264', chemin);
      return chemin;
    });
    const film = join(dossier, 'film.mp4');
    const sources = { clips, mix: defaultMix, srt: '' };
    await rendre(
      dossier,
      outils,
      sources,
      new AbortController().signal,
      () => {},
      async (f) => copyFileSync(f, film),
    );
    const clair = (t) => {
      const gris = ff('-ss', String(t), '-i', film, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', '-');
      const lignes = Array.from({ length: 1920 }, (_, y) => gris[y * 1080 + 540] > 200).filter(Boolean).length;
      const colonnes = Array.from({ length: 1080 }, (_, x) => gris[960 * 1080 + x] > 200).filter(Boolean).length;
      return [colonnes, lignes];
    };
    assert.deepEqual(clair(0.5), [1080, 1920]);
    assert.deepEqual(clair(1.5), [1080, 810]);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test('des prises de niveaux différents sortent au même volume, et une voix qui monte puis baisse garde son écart', {
  skip: !lot,
}, async () => {
  const outils = outilsDuLot();
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true, maxBuffer: 1e8 });
  const dossier = mkdtempSync(join(tmpdir(), 'studio-voix-'));
  try {
    // Cinq prises, de 34 dB d'écart, dont une mono. La quatrième dure 12 s : quatre secondes à voix basse au milieu, 12 dB
    // plus bas. La musique de TikTok a un volume constant : une scène plus faible passerait dessous.
    const prises = [
      ['volume=0.5', 2],
      ['volume=0.04', 2],
      ['volume=6dB,aformat=channel_layouts=mono', 3],
      ["volume='if(between(t,4,8),0.05,0.2)':eval=frame", 12],
      // Une plaque qui casse, 20 dB au-dessus de la voix pendant 5 ms : elle ne doit pas laisser toute la scène trop faible.
      ["asetnsamples=48,volume='if(between(t,1,1.005),1,0.1)':eval=frame", 3],
    ];
    const clips = prises.map(([filtre, duree], i) => {
      const chemin = join(dossier, i + '.mp4');
      const son = 'aevalsrc=0.5*sin(880*PI*t)|0.5*sin(880*PI*t):s=48000';
      const video = ['-f', 'lavfi', '-i', 'color=gray:s=144x256:r=30'];
      ff(...video, '-f', 'lavfi', '-i', son, '-af', filtre, '-t', String(duree), '-c:v', 'libx264', '-c:a', 'aac', chemin);
      return chemin;
    });
    const film = join(dossier, 'film.mp4');
    const sources = { clips, mix: defaultMix, srt: '' };
    await rendre(
      dossier,
      outils,
      sources,
      new AbortController().signal,
      () => {},
      async (f) => copyFileSync(f, film),
    );
    const pcm = ff('-i', film, '-ac', '1', '-ar', '8000', '-f', 's16le', '-');
    const niveau = (debut) => {
      let somme = 0;
      for (let i = debut * 8000; i < (debut + 1) * 8000; i++) somme += pcm.readInt16LE(i * 2) ** 2;
      return 10 * Math.log10(somme / 8000 / 32768 ** 2);
    };
    const courtes = [0.5, 2.5, 5].map(niveau);
    console.log('Niveaux des prises (dB)', courtes, 'voix qui baisse', [8, 12, 16].map(niveau));
    assert.ok(Math.max(...courtes) - Math.min(...courtes) < 1, 'Les scènes n’ont pas le même volume');
    const casse = niveau(20.5);
    console.log('Voix après un bruit bref (dB)', casse);
    assert.ok(Math.abs(casse - courtes[0]) < 1.5, 'Un bruit bref a empêché de monter la voix de sa scène');
    const [forte, basse, retour] = [8, 12, 16].map(niveau);
    assert.ok(Math.abs(forte - basse - 20 * Math.log10(4)) < 0.3, 'Le murmure a été remonté pendant la prise');
    assert.ok(Math.abs(forte - retour) < 0.3);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test('une scène coupée garde exactement ses images et son son, sans claquement aux raccords, scènes entières comprises', {
  skip: !lot,
}, async () => {
  const outils = outilsDuLot();
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true, maxBuffer: 1e8 });
  const dossier = mkdtempSync(join(tmpdir(), 'studio-coupe-'));
  try {
    // Le vert occupe exactement les images 25 à 100 : une image de trop de chaque côté se verrait en rouge ou en bleu.
    const couleurs = [
      ['red', 25],
      ['lime', 76],
      ['blue', 19],
    ].map(([c, n]) => ['-f', 'lavfi', '-i', `color=${c}:s=144x256:r=30,trim=end_frame=${n}`]);
    // Ni le début ni la fin des prises ne tombe sur un passage à zéro : un bord sans fondu se mesure toujours.
    const son = ['-f', 'lavfi', '-i', 'aevalsrc=0.1*sin(881.5*PI*t+1):s=48000'];
    const [parlee, entiere] = [join(dossier, 'parlee.mp4'), join(dossier, 'entiere.mp4')];
    const assembler = ['-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1[v]', '-map', '[v]', '-map', '3:a'];
    ff(...couleurs.flat(), ...son, ...assembler, '-c:v', 'libx264', '-c:a', 'aac', '-t', '4', parlee);
    ff('-f', 'lavfi', '-i', 'color=white:s=144x256:r=30', ...son, '-c:v', 'libx264', '-c:a', 'aac', '-t', '1', entiere);
    const film = join(dossier, 'film.mp4');
    const coupe = { debut: 25, fin: 101 };
    const sources = { clips: [parlee, entiere, parlee], mix: defaultMix, srt: '' };
    const monter = (coupes) =>
      rendre(
        dossier,
        outils,
        { ...sources, coupes },
        new AbortController().signal,
        () => {},
        async (f) => copyFileSync(f, film),
      );
    const sonde = () => {
      const json = execFileSync(outils.ffprobe, ['-v', 'error', '-show_entries', 'stream=nb_frames,duration', '-of', 'json', film]);
      const [video, audio] = JSON.parse(json).streams;
      assert.ok(Math.abs(audio.duration - video.nb_frames / 30) < 0.03, `Son ${audio.duration} s pour ${video.nb_frames} images`);
      return Number(video.nb_frames);
    };
    await monter([coupe, undefined, coupe]);
    assert.equal(sonde(), 76 + 30 + 76);
    const pixels = ff('-i', film, '-vf', 'scale=1:1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-');
    const vert = (i) => pixels[3 * i] < 90 && pixels[3 * i + 1] > 180 && pixels[3 * i + 2] < 90;
    assert.deepEqual(
      Array.from({ length: 182 }, (_, i) => vert(i)),
      Array.from({ length: 182 }, (_, i) => i < 76 || i >= 106),
    );
    // Le son continu est tranché loin de zéro aux deux raccords. Sans fondu, l’onde y fait une marche.
    const marche = (t) => {
      const pcm = ff('-i', film, '-ac', '1', '-ar', '48000', '-f', 's16le', '-');
      let max = 0;
      for (let i = Math.round((t - 0.03) * 48000); i < (t + 0.03) * 48000; i++)
        max = Math.max(max, Math.abs(pcm.readInt16LE(2 * i + 2) - pcm.readInt16LE(2 * i)));
      return max;
    };
    const normale = marche(1.5);
    const raccords = [76, 106].map((n) => marche(n / 30));
    console.log('Plus grand écart entre deux échantillons', { normale, raccords });
    assert.ok(normale > 200 && Math.max(...raccords) < 2 * normale, 'Claquement au raccord');
    await monter();
    assert.equal(sonde(), 120 + 30 + 120);
    // Une prise entière garde ses bords tels que l'IA les a rendus : même marche, même claquement sans fondu.
    // Celle-ci porte en plus un son plus court que l'image, comme Grok (4,00 s de son pour 4,04 s d'image).
    // En PCM : l'AAC complète son dernier paquet par du silence, et la marche serait dans la prise elle-même.
    const courte = join(dossier, 'courte.mov');
    ff(
      '-f',
      'lavfi',
      '-i',
      'color=white:s=144x256:r=30:d=1',
      ...son,
      '-af',
      'atrim=end=0.95',
      '-c:v',
      'libx264',
      '-c:a',
      'pcm_s16le',
      courte,
    );
    sources.clips = [courte, entiere, parlee];
    await monter();
    const bords = [0.95, 1, 2].map(marche);
    console.log('Prises entières', { normale, bords });
    assert.ok(Math.max(...bords) < 2 * normale, 'Claquement au bord d’une prise entière');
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

test('les sous-titres suivent les images réellement gardées, sans réencoder le film après assemblage', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const ff = (...args) => execFileSync(outils.ffmpeg, ['-v', 'error', ...args], { windowsHide: true });
  const dossier = mkdtempSync(join(tmpdir(), 'studio-incrustation-'));
  try {
    const plan = join(dossier, 'noir.mp4');
    ff('-f', 'lavfi', '-i', 'color=black:s=144x256:r=24', '-frames:v', '73', '-c:v', 'libx264', plan);
    // 73 images à 24 i/s donnent 91 images à 30 i/s. La deuxième scène en garde 61.
    // La phrase traverse le raccord à l’image 152, puis disparaît deux images plus tard.
    const srt = '1\n00:00:05,020 --> 00:00:05,120\nBONJOUR\n';
    const sources = { clips: [plan, plan, plan], coupes: [undefined, { debut: 15, fin: 76 }, undefined], mix: defaultMix, srt };
    await rendre(
      dossier,
      outils,
      sources,
      new AbortController().signal,
      () => {},
      async (film) => {
        const presence = (fichier, debut, nombre) => {
          const gris = ff(
            '-i',
            fichier,
            '-vf',
            `trim=start_frame=${debut}:end_frame=${debut + nombre},setpts=PTS-STARTPTS,scale=180:320`,
            '-pix_fmt',
            'gray',
            '-f',
            'rawvideo',
            '-',
          );
          const taille = 180 * 320;
          assert.equal(gris.length, taille * nombre);
          return Array.from({ length: nombre }, (_, i) => gris.subarray(i * taille, (i + 1) * taille).some((v) => v > 100));
        };
        assert.deepEqual(presence(film, 150, 5), [false, true, true, true, false]);
        // Les plans sont déjà sous-titrés quand l’assemblage les copie.
        assert.deepEqual(presence(join(dirname(film), '1.mp4'), 59, 2), [false, true]);
        assert.deepEqual(presence(join(dirname(film), '2.mp4'), 0, 3), [true, true, false]);
      },
    );
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
});

test('la progression avance pendant l’incrustation, sans reculer ni annoncer la fin avant la livraison', { skip: !lot }, async () => {
  const outils = outilsDuLot();
  const dossier = mkdtempSync(join(tmpdir(), 'studio-progression-'));
  try {
    const plan = join(dossier, 'plan.mp4');
    execFileSync(outils.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=720x1280:r=24', '-t', '6', '-c:v', 'libx264', plan], {
      windowsHide: true,
    });
    const etapes = [];
    await rendre(
      dossier,
      outils,
      { clips: [plan, plan], mix: defaultMix, srt: '1\n00:00:00,000 --> 00:00:09,000\nBonjour\n' },
      new AbortController().signal,
      (texte, p) => etapes.push([texte, p]),
      async (_, mode) => assert.equal(mode, 'incrustes'),
    );
    const valeurs = etapes.map(([, p]) => p);
    assert.deepEqual(
      valeurs,
      [...valeurs].sort((a, b) => a - b),
    );
    assert.equal(valeurs.at(-1), 99);
    // L’incrustation avance pendant chaque scène. L’assemblage ne doit plus réencoder le film.
    assert.ok(!etapes.some(([texte]) => texte === 'Ajout des sous-titres'));
    for (const nom of ['Préparation de la scène 1', 'Préparation de la scène 2']) {
      const vues = etapes.filter(([texte]) => texte.startsWith(nom)).map(([, p]) => p);
      assert.ok(vues.length >= 3, `${nom} : ${vues.join(', ')}`);
    }
    // Chaque envoi redessine la page et le menu de l'app : jamais deux fois la même chose.
    assert.equal(new Set(etapes.map(String)).size, etapes.length);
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
