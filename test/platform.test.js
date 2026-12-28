import { describe, expect, test } from 'vitest';
import { defaultMix } from '../src/lib/mix';
import { montage } from '../src/lib/montage';
import { detectOS, exampleDir, modKey } from '../src/lib/platform';

// L'extension sert sur Mac et sur Windows : un film produit sur l'un doit pouvoir être monté sur l'autre
describe('scripts de montage', () => {
  const { BAT, SH } = montage(['01-scene.mp4', '02-scene.webm', '100-scene.mp4']);
  test('montage.sh garde des fins de ligne LF : un \\r casse chaque commande dans bash', () => {
    expect(SH).not.toContain('\r');
    expect(SH.startsWith('#!/bin/bash\n')).toBe(true);
  });
  test('montage.bat est en CRLF : cmd.exe lit mal un script en LF', () => {
    expect(BAT.split('\n').every((l, i, a) => i === a.length - 1 || l.endsWith('\r'))).toBe(true);
  });
  test('les deux assemblent les mêmes fichiers et incrustent les mêmes sous-titres', () => {
    for (const s of [SH, BAT]) {
      expect(s).not.toContain('??-scene.mp4');
      expect(s).toContain('02-scene.webm');
      expect(s).toContain('100-scene.mp4');
      expect(s).toContain('ass=sous-titres.ass');
      expect(s).toContain('film.mp4');
    }
    // Même encodage des deux côtés : le rendu ne dépend pas de l'ordinateur qui monte
    const enc = (s) => s.match(/-c:v libx264 -crf \d+ -preset \w+/g);
    expect(enc(SH)).toHaveLength(2);
    expect(enc(SH)).toEqual(enc(BAT));
  });
  test('les deux scripts calent chaque piste sur la vidéo normalisée et encodent un seul flux AAC pour éviter les chevauchements', () => {
    for (const script of [SH, BAT]) {
      expect(script).toContain('-show_entries stream=duration');
      expect(script).toMatch(/-af apad -t "\$duration"|-af apad -t "%duration%"/);
      expect(script.match(/-c:a aac/g)).toHaveLength(1);
      expect(script).toMatch(/-f concat .* -c:v copy -c:a aac -b:a 192k "(?:\$tmp|%work%)\/film-sans-sous-titres\.mp4"/);
    }
  });
  test('sans libass (cas du FFmpeg de Homebrew), le montage livre quand même le film et le dit', () => {
    // Sinon le script s'arrête sur une erreur de filtre et l'utilisateur n'a aucun film
    for (const s of [SH, BAT]) {
      expect(s).toContain(' subtitles ');
      expect(s).toMatch(/-c:s mov_text "(?:\$tmp|%work%)\/film-sous-titres-separes\.mp4"/);
      expect(s).toMatch(/TikTok ne les affichera pas/);
    }
  });
  test("chaque script dit comment installer FFmpeg sur son système s'il manque", () => {
    expect(SH).toContain('brew install ffmpeg');
    expect(BAT).toContain('winget install Gyan.FFmpeg');
  });
});

describe('système', () => {
  const mac = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/131', platform: 'MacIntel' };
  const win = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131', platform: 'Win32' };
  test('raccourcis et chemins suivent le système : ⌘ et / sur Mac, Ctrl et \\ sous Windows', () => {
    expect(detectOS(mac)).toBe('mac');
    expect(detectOS(win)).toBe('windows');
    expect(modKey('mac')).toBe('⌘');
    expect(modKey('windows')).toBe('Ctrl');
    expect(modKey('other')).toBe('Ctrl');
    expect(exampleDir('mac')).not.toContain('\\');
    expect(exampleDir('windows')).toMatch(/^[A-Z]:\\/);
  });
  test("l'interface n'écrit plus « Ctrl » ni un chemin Windows en dur", async () => {
    const { readFileSync, readdirSync } = await import('node:fs');
    const dir = `${process.cwd()}/src/components`;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.svelte'))) {
      const src = readFileSync(`${dir}/${f}`, 'utf8');
      expect(src, f).not.toMatch(/\bCtrl\b/);
      expect(src, f).not.toMatch(/[A-Z]:\\\\/);
    }
  });
});

test('chaque scène reçoit le gain mesuré par l’app, le même sur Mac et Windows, et un autre gain refait son plan', () => {
  const { SH, BAT } = montage(['01-scene.mp4', '02-scene.webm'], true, defaultMix, [-3.2, 7.45]);
  expect(SH).toMatch(/01-scene\.mp4\) gain=-3\.2 .* ;;\n +02-scene\.webm\) gain=7\.45 .* ;;/);
  expect(BAT).toContain('call :scene 01-scene.mp4 1 -3.2 entiere ||');
  expect(BAT).toContain('call :scene 02-scene.webm 2 7.45 entiere ||');
  expect(SH).toContain(
    '-af "$' +
      '{avant}volume=$' +
      '{gain}dB,aresample=48000,alimiter=limit=0.8:level=0:latency=1,asetpts=N/SR/TB,atrim=end=$duration,afade=t=in:d=0.01,areverse,afade=t=in:d=0.01,areverse,apad" -t',
  );
  expect(BAT).toContain(
    '-af "%avant%volume=%3dB,aresample=48000,alimiter=limit=0.8:level=0:latency=1,asetpts=N/SR/TB,atrim=end=%duration%,afade=t=in:d=0.01,areverse,afade=t=in:d=0.01,areverse,apad" -t',
  );
  // Le gain entre dans la signature du plan. Sinon un son préparé avec l’ancien niveau serait repris.
  expect(SH).toMatch(/echo "gain \$gain images \$bornes" >> "\$tmp\/source\.txt"/);
  // Sous cmd.exe, un chiffre collé avant >> désigne un canal et disparaît du fichier.
  expect(BAT).toMatch(/^>>"%work%\\source\.txt" echo gain %3 images %4\r$/m);
  for (const gains of [[1], [1, Number.NaN]]) expect(() => montage(['01-scene.mp4', '02-scene.webm'], true, defaultMix, gains)).toThrow();
});

test('les scripts coupent les mêmes images que l’app, sans toucher aux clips ni aux scènes entières', () => {
  const files = ['01-scene.mp4', '02-scene.webm'];
  const { SH, BAT } = montage(files, true, defaultMix, [1, 2], [{ debut: 25, fin: 131 }, undefined]);
  const image = 'trim=start_frame=25:end_frame=131,setpts=PTS-STARTPTS,';
  const avant = 'atrim=start=0.833333:end=4.366667,';
  expect(SH).toContain(`01-scene.mp4) gain=1 bornes=25-131 image="${image}" avant="${avant}" ;;`);
  // Une variable gardée de la scène précédente couperait une scène muette.
  expect(SH).toContain('02-scene.webm) gain=2 bornes=entiere image="" avant="" ;;');
  expect(BAT).toContain(`set "image=${image}"\r\nset "avant=${avant}"\r\ncall :scene 01-scene.mp4 1 1 25-131 || goto erreur`);
  expect(BAT).toContain('set "image="\r\nset "avant="\r\ncall :scene 02-scene.webm 2 2 entiere || goto erreur');
  expect(SH).toContain('fps=30,$' + '{image}format=yuv420p"');
  expect(BAT).toContain('fps=30,%image%format=yuv420p"');
  for (const coupes of [[undefined], [{ debut: 0, fin: '9; rm' }, undefined], [{ debut: 30, fin: 60 }, undefined]])
    expect(() => montage(files, true, defaultMix, [1, 2], coupes)).toThrow('Coupe des scènes');
});

test('la qualité de la seconde compression reste comparable sur Mac et Windows', () => {
  const { SH, BAT } = montage(['01-scene.mp4']);
  for (const script of [SH, BAT]) {
    expect(script).toMatch(/ass=sous-titres.ass.*-crf 18/);
    expect(script.indexOf(' -filters')).toBeLessThan(script.indexOf('-vf "scale='));
  }
});

test('le Terminal reçoit le chemin exact du script, même si le dossier contient une apostrophe ou des caractères spéciaux', async () => {
  const { montageCommand } = await import('../desktop/src/commande.ts');
  expect(montageCommand("/Users/L'été/Films $2026/montage.sh")).toBe("bash '/Users/L'\\''été/Films $2026/montage.sh'");
  for (const path of ['montage.sh', '/tmp/montage.bat', '/tmp/film\n/montage.sh', '/tmp/film/montage.sh.txt'])
    expect(montageCommand(path)).toBeUndefined();
});

test('le terminal numérote les plans dans leur ordre de montage et distingue les trois sorties possibles', () => {
  const files = ['01-scene.mp4', '100-scene.webm'];
  const { SH, BAT } = montage(files);
  for (const script of [SH, BAT]) {
    expect(script).toMatch(/\[2\/4\] Scène .* sur 2/);
    expect(script).toContain('[3/4] Assemblage');
    expect(script).toContain('[4/4] Incrustation');
    expect(script).toMatch(/echo .*film-sous-titres-separes\.mp4/);
  }
  expect(BAT).toContain('call :scene 100-scene.webm 2');
  const silent = montage(files, false);
  for (const script of [silent.SH, silent.BAT]) {
    expect(script).toContain('[4/4] Copie du film sans sous-titres');
    expect(script).not.toContain('Incrustation');
  }
});

test('les trois sorties doivent passer par le contrôle vidéo et audio avant le remplacement du dernier film', () => {
  for (const subtitles of [true, false]) {
    const { SH, BAT } = montage(['01-scene.mp4'], subtitles);
    for (const [script, move] of [
      [SH, 'mv -f'],
      [BAT, 'move /y'],
    ]) {
      const verify = script.indexOf('-abort_on empty_output_stream');
      expect(verify).toBeGreaterThan(script.lastIndexOf('[4/4]'));
      expect(script.slice(verify)).toContain('-map 0:v:0 -map 0:a:0 -f null');
      expect(script.indexOf(move)).toBeGreaterThan(verify);
      expect(script).not.toMatch(/(?:-c:a copy|mov_text|cp|copy \/y) [^\n]* (film|film-sous-titres-separes)\.mp4/);
    }
  }
});

test('le style choisi arrive dans les deux scripts, et l’ancienne musique d’un film n’y entre jamais', () => {
  // La musique s’ajoute dans TikTok. Un MP4 qui en contient une expose le créateur à une réclamation de droits.
  const options = { ...defaultMix, mots: false, font: 13, marginV: 100, outline: 2, yellow: true };
  const ancien = { ...options, music: 'wav', volume: 20, duck: true, fade: true };
  const scripts = montage(['01-scene.mp4'], true, ancien);
  for (const script of Object.values(scripts)) {
    expect(script).toContain('FontSize=16.29');
    expect(script).toContain('MarginV=100');
    expect(script).toContain('PrimaryColour=&H0000FFFF');
    expect(script).toContain('-map 0:v:0 -map 1:a:0 -c:v copy');
    expect(script).not.toMatch(/musique|amix|sidechain/);
  }
  expect(scripts).toEqual(montage(['01-scene.mp4'], true, options));
});

test('les scripts vérifient le contenu des deux intermédiaires avant de les reprendre', () => {
  for (const script of Object.values(montage(['01-scene.mp4']))) {
    expect(script.match(/-f hash -hash sha256/g)).toHaveLength(4);
    expect(script).toContain('Plan repris');
    expect(script).toContain('Assemblage repris');
  }
});

test('chaque scène compte une seule fois dans le total d’images attendu, sinon le montage manuel ne peut jamais finir', () => {
  // Le script compare ce total aux images du film avant de le livrer. Une scène comptée deux fois
  // fait échouer ce contrôle à chaque lancement, même avec un film correct.
  const files = ['01-scene.mp4', '02-scene.webm'];
  const { SH, BAT } = montage(files);
  const boucle = SH.slice(SH.indexOf('\nfor f in', SH.indexOf('expected=0')), SH.indexOf('\ndone', SH.indexOf('expected=0')));
  const scene = BAT.slice(BAT.indexOf('\r\n:scene\r\n'), BAT.indexOf('\r\n:installer\r\n'));
  expect(BAT.match(/^call :scene /gm)).toHaveLength(files.length);
  expect(boucle.match(/expected=\$\(\(expected \+ count\)\)/g)).toHaveLength(1);
  expect(scene.match(/set \/a expected\+=count/g)).toHaveLength(1);
  expect(scene.match(/call :compter /g)).toHaveLength(1);
  expect(BAT).toContain('if not "%count%"=="%expected%" goto erreur');
});

test('sous Windows, un plan est signé après la création de son image et de son son, et un plan repris n’est pas recalculé', () => {
  // La signature lit le MP4 et le WAV. Placée avant le WAV, elle échoue sur un fichier absent
  // et le premier montage s’arrête à la première scène.
  const { BAT } = montage(['01-scene.mp4']);
  const scene = BAT.slice(BAT.indexOf('\r\n:scene\r\n'), BAT.indexOf('\r\n:installer\r\n'));
  const [nouveau, ajout] = scene.split('\r\n:ajouter\r\n');
  const sorties = (texte, type) => [...texte.matchAll(new RegExp(`^.*ffmpeg .*"%work%/%1\\.${type}" \\|\\|`, 'gm'))].map((m) => m.index);
  const signature = nouveau.indexOf('call :signature %1');
  expect(sorties(nouveau, 'mp4')).toHaveLength(1);
  expect(sorties(nouveau, 'wav')).toHaveLength(2);
  for (const sortie of [...sorties(nouveau, 'mp4'), ...sorties(nouveau, 'wav')]) expect(signature).toBeGreaterThan(sortie);
  // Le repère .neuf autorise la mise en cache : il ne vient qu’après une signature réussie.
  expect(nouveau.indexOf('%1.neuf')).toBeGreaterThan(signature);
  // Un plan repris saute à :ajouter. Recalculer son WAV ici le séparerait de la signature contrôlée.
  expect(ajout).not.toContain('ffmpeg');
});

test('une touche tapée pendant le montage ne coupe pas la scène en cours', () => {
  // Sans -nostdin, « q » arrête FFmpeg avec un code de réussite. Le film sort raccourci, annoncé comme terminé,
  // et la scène tronquée reste reprise aux montages suivants. ffprobe ne lit pas le clavier et refuse cette option.
  for (const script of Object.values(montage(['01-scene.mp4', '02-scene.webm']))) {
    const travaux = script.split(/\r?\n/).filter((l) => /\bffmpeg -/.test(l) && !/-version|-filters/.test(l));
    expect(travaux).toHaveLength(11);
    for (const ligne of travaux) expect(ligne).toContain(' -nostdin ');
    expect(script).not.toMatch(/ffprobe [^\n]*-nostdin/);
  }
});

test('le film sort en 1080p, et une prise 720p est agrandie une seule fois, avant les sous-titres', async () => {
  // TikTok réserve sa récompense additionnelle aux vidéos d'au moins 1080p. Agrandir après coup rendrait le texte flou.
  const { planMontage } = await import('../src/lib/planMontage');
  const args = planMontage(defaultMix).image('SCENE', { image: '', avant: '' }, 'sortie.mp4', 0);
  const filtre = args[args.indexOf('-vf') + 1];
  expect(filtre.match(/scale=/g)).toHaveLength(1);
  expect(filtre).toContain('pad=1080:1920:');
  expect(filtre.indexOf('pad=1080:1920:')).toBeLessThan(filtre.indexOf('ass=sous-titres.ass'));
  expect(filtre.indexOf('ass=sous-titres.ass')).toBeGreaterThan(0);
});

test('Mac et Windows reçoivent les mêmes commandes FFmpeg que l’app, aux chemins près', async () => {
  // Une commande corrigée d'un seul côté donnerait un autre film selon l'ordinateur, ou aucun film.
  const { planMontage } = await import('../src/lib/planMontage');
  const { SH, BAT } = montage(['01-scene.mp4']);
  const commandes = (script) =>
    script
      .split(/\r?\n/)
      .filter((l) => /ffmpeg -(v|hide_banner -loglevel) error/.test(l))
      .map((l) =>
        l
          .slice(l.indexOf('ffmpeg'))
          .split(/ (?:\|\||&&|>>?) /)[0]
          .replaceAll('"', '')
          .replace(/%work%[\\/]|\$tmp\//g, 'T/')
          .replace(/%3|\$\{gain\}/g, 'GAIN')
          .replace(/%1|\$f/g, 'SCENE')
          .replace(/%(\w+)%|\$\{?(\w+)\}?/g, (_, bat, sh) => bat ?? sh),
      )
      .sort();
  expect(commandes(SH)).toEqual(commandes(BAT));
  const plan = planMontage(defaultMix);
  const coupe = { image: 'image', avant: 'avant', apres: 'apres' };
  const brut = 'T/film-sans-sous-titres.mp4';
  const app = [
    plan.image('SCENE', coupe, 'T/SCENE.mp4'),
    plan.son('SCENE', 'GAIN', coupe, 'duration', 'T/SCENE.wav'),
    plan.silence('duration', 'T/SCENE.wav'),
    plan.assembler('T/liste.txt', 'T/son.txt', brut),
    plan.incruster(brut, 'T/film.mp4'),
    plan.separer(brut, 'sous-titres.srt', 'T/film-sous-titres-separes.mp4'),
    plan.controler('T/output'),
  ].map((args) => args.join(' '));
  // Le hachage des plans repris n'existe que dans les scripts.
  const scripts = commandes(SH).filter((c) => !c.includes('-f hash'));
  expect(scripts.map((c) => c.replace(/^ffmpeg .*? -nostdin -xerror /, '')).sort()).toEqual(app.sort());
});
