import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ouvrirImport, ouvrirProjets } from '../electron/lancement.mjs';
import { installerSeed, lancer } from './app.mjs';

const clips = ['01-scene.mp4', '02-scene.webm', '03-scene.mp4'];

// Les scripts ne mesurent rien : l’app doit pouvoir le faire à leur place, avec le même FFmpeg système.
function videoSysteme() {
  const chercher = process.platform === 'win32' ? 'where' : 'which';
  const chemin = (outil) => execFileSync(chercher, [outil], { encoding: 'utf8' }).split(/\r?\n/)[0];
  return { ffmpeg: chemin('ffmpeg'), ffprobe: chemin('ffprobe') };
}

function makeClips(dir) {
  // La première scène dure 4 s au lieu des 6 s demandées. Le WebM muet impose de compléter le son.
  for (const [i, name] of clips.entries()) {
    const color = ['red', 'green', 'blue'][i];
    const args = ['-v', 'error', '-f', 'lavfi', '-i', `color=${color}:s=144x256:r=30`];
    if (i === 1) args.push('-c:v', 'libvpx-vp9');
    else args.push('-f', 'lavfi', '-i', 'sine=frequency=440', '-c:v', 'libx264', '-c:a', 'aac');
    // La troisième change de plan à mi-parcours, comme une prise où l’IA coupe sans qu’on le demande.
    if (i === 2) args.push('-af', 'volume=0.15', '-vf', "drawbox=c=navy:t=fill:enable='gte(t,5)'");
    execFileSync('ffmpeg', [...args, '-t', ['4', '6', '10'][i], join(dir, name)]);
  }
}

async function exportFilm(dir, ancien = false) {
  const { app, downloads } = await lancer(dir, undefined, videoSysteme());
  try {
    const page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await ouvrirImport(page);
    await page.locator('dialog input[type=file]').setInputFiles('test/fixtures/conforme.md');
    await page.getByText('Importer ce scénario').click();
    await page.getByRole('button', { name: 'Voir tout le film' }).click();
    for (const [i, file] of clips.entries()) {
      await page.locator(`button[aria-label^="Scène ${i + 1},"]`).click();
      await page.locator('#detail input[accept="video/*"]').setInputFiles(join(dir, file));
      // La vignette apparaît avant la fin de la copie. Attendre la fin de la commande avant la suivante.
      await page.getByText(`Fichier ajouté à la main : Vidéo, scène ${i + 1}`, { exact: true }).waitFor({ state: 'attached' });
    }
    // Avec les clips seuls, le bandeau doit proposer l’export et chaque scène conserver son cadre vertical.
    const action = page.locator('#nextStep');
    assert.equal((await action.innerText()).trim(), 'Passer à l’export');
    const strip = page.locator('[aria-label="Scènes"]');
    const video = strip.locator('video').first();
    const box = await video.boundingBox();
    assert.ok(Math.abs(box.width / box.height - 9 / 16) < 0.001);
    assert.equal(await video.evaluate((el) => getComputedStyle(el).objectPosition), '50% 0%');
    await strip.locator('button').first().focus();
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#tScene').innerText(), /Scène 2/);
    await page.keyboard.press('ArrowRight');
    assert.match(await page.locator('#tScene').innerText(), /Scène 3/);
    const last = await strip.locator('button').last().boundingBox();
    const viewport = await page.locator('[aria-label="Frise du film"]').boundingBox();
    assert.ok(
      last.x + last.width <= viewport.x + viewport.width,
      'le dernier plan doit être entièrement visible après la navigation au clavier',
    );
    {
      // Un appui dans la frise place la lecture à cet instant, dans la bonne scène, pas à son début.
      const milieu = await strip.locator('button').nth(1).boundingBox();
      await page.mouse.click(milieu.x + milieu.width / 2, milieu.y + milieu.height / 2);
      assert.match(await page.locator('#tScene').innerText(), /Scène 2/);
      const instant = page.getByRole('slider', { name: 'Instant du film' });
      const durees = (await strip.locator('button').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).map((nom) =>
        Number(/, ([\d,]+) s/.exec(nom)[1].replace(',', '.')),
      );
      const vise = durees[0] + durees[1] / 2;
      await page.waitForFunction(
        ([el, t]) => Math.abs(Number(el.getAttribute('aria-valuenow')) - t) < 0.3,
        [await instant.elementHandle(), vise],
      );
      await strip.locator('button').last().press('Enter');
      assert.match(await page.locator('#tScene').innerText(), /Scène 3/);
    }
    {
      // Contrôler les prises avant que le remplissage audio masque la scène muette.
      await page.getByRole('region', { name: 'À vérifier' }).getByText('Régler moi-même', { exact: true }).click();
      await page.getByRole('button', { name: /^Contrôle qualité/ }).click();
      const review = page.getByRole('dialog', { name: 'Contrôle qualité' });
      await review.getByText('Analyse en cours…').first().waitFor({ state: 'hidden' });
      const rows = await review.locator('article').allTextContents();
      assert.match(rows[0], /4 s au lieu de 6 s/);
      assert.match(rows[1], /Aucune piste sonore/);
      assert.doesNotMatch(rows[2], /sonore|Son /);
      for (const row of rows) assert.match(row, /immobile/);
      assert.match(rows[2], /change d’un coup vers 5,0 s\./);
      for (const row of rows.slice(0, 2)) assert.doesNotMatch(row, /d’un coup/);
      // Ne pas envoyer une scène sans piste au moteur de transcription.
      await review.getByText('Dialogues', { exact: true }).click();
      assert.match(await review.locator('article').nth(1).innerText(), /pas de piste sonore/);
      assert.equal(await review.locator('audio').count(), 2);
      assert.match(await review.getByText(/Vérifier les dialogues restants/).innerText(), /\(2\)/);
      await review.getByText('Raccords', { exact: true }).click();
      for (const label of ['Fin · Scène 1', 'Début · Scène 2', 'Fin · Scène 2', 'Début · Scène 3']) {
        const button = review.getByRole('button', { name: label + ' Voir la scène', exact: true });
        await button.locator('img').waitFor();
      }
      await review.locator('article button').last().click();
    }
    // Une correction de la dernière scène doit être décalée de la durée réelle des deux premières.
    await page.getByText('Sous-titres · calés sur la voix').click();
    const handle = page.getByRole('slider', { name: 'Déplacer le repère sélectionné' });
    await page.locator('#detail input[name="end0"]').focus();
    assert.equal(await page.getByRole('combobox', { name: 'Repère', exact: true }).inputValue(), '1');
    await page.locator('#detail input[name="start0"]').focus();
    await handle.press('Home');
    await handle.press('ArrowRight');
    await page.getByText('Modifications non enregistrées.').waitFor();
    assert.equal(await page.locator('#detail input[name="start0"]').inputValue(), '0.01');
    await page.locator('#detail input[name="start0"]').fill('0.75');
    assert.equal(await page.locator('#detail input[name="start0"]').inputValue(), '0.75');
    await page.getByRole('button', { name: 'Écouter autour du repère' }).click();
    await page.getByRole('button', { name: 'Arrêter la boucle' }).click();
    await page.getByText('Enregistrer les temps', { exact: true }).click();
    await page.getByText('Sous-titres · temps enregistrés').waitFor();
    let titre;
    if (!ancien) {
      // La suggestion doit survivre au changement d’écran sans devenir un fichier du montage.
      const musique = page.getByRole('region', { name: 'Musique TikTok' });
      assert.equal(await musique.getByRole('list', { name: 'Autres musiques proposées' }).getByRole('listitem').count(), 2);
      titre = await musique.getByRole('group', { name: 'Musique proposée' }).getByRole('link').innerText();
      await musique.getByRole('button', { name: 'Choisir cette musique' }).click();
      await musique.getByRole('group', { name: 'Musique du film' }).waitFor();
    }
    if (ancien) {
      // Un film réglé avant décembre 2026 : une musique très audible, enregistrée avec lui.
      await installerSeed(page);
      const wav = (await readFile(join(dir, 'court.wav'))).toString('base64');
      await page.evaluate(async (wav) => {
        const [id] = await window.studio.projets.cles('pkgs');
        const etat = JSON.parse(await window.studio.projets.lire('state', id));
        const mix = { font: 10, marginV: 70, outline: 2, yellow: false, music: 'wav', volume: 100, duck: false, fade: false };
        await window.seed('media', id + ':music', new File([Uint8Array.fromBase64(wav)], 'court.wav'));
        await window.seed('state', id, { ...etat, mix, musicTitle: 'court.wav' });
      }, wav);
      await page.reload();
      await ouvrirProjets(page);
      await page.locator('nav[aria-label=Projets] [data-project]').click();
      await page.getByRole('button', { name: 'Modifier les sous-titres et la coupe' }).click();
      const editor = page.getByRole('region', { name: 'Sous-titres et coupe', exact: true }).filter({ has: page.locator('form') });
      const choix = (groupe, nom) => editor.getByRole('group', { name: groupe }).getByRole('radio', { name: nom });
      await choix('Couleur', 'Jaune').press('Space');
      // Le lecteur du film sert de témoin : il s’ouvre sur la réplique la plus longue, dans le style en cours de réglage.
      const texte = page.getByRole('region', { name: 'Lecture du montage' }).locator('p[aria-live]');
      assert.equal(await texte.textContent(), "C'était toi. Depuis le début.");
      assert.equal(await texte.locator('..').evaluate((el) => getComputedStyle(el).color), 'rgb(255, 255, 0)');
      // Au clavier, les flèches passent d’une vignette à l’autre et Tab au réglage suivant.
      await choix('Taille', 'Standard').focus();
      await page.keyboard.press('ArrowRight');
      assert.ok(await choix('Taille', 'Grand').isChecked());
      await page.keyboard.press('Tab');
      assert.ok(await choix('Contour', 'Épais').evaluate((el) => el === document.activeElement && el.checked));
      await editor.getByText('Enregistrer les réglages').click();
      await editor.waitFor({ state: 'hidden' });
    }
    await action.click();
    assert.equal((await action.innerText()).trim(), 'Créer le MP4');
    // La vidéo 2 n’a pas de voix : c’est la seule scène à nommer.
    const alerte = page.getByRole('group', { name: 'À corriger au montage' });
    assert.match(await alerte.innerText(), /voix non repérée dans la scène 2$/m);
    if (!ancien) {
      // La musique choisie se retrouve au montage, où elle se change.
      await page.getByRole('button', { name: 'Retour au montage' }).click();
      const musique = page.getByRole('region', { name: 'Musique TikTok' });
      await musique.getByText('Choisie pour ce film').waitFor();
      assert.equal(await musique.getByRole('link', { name: titre, exact: true }).innerText(), titre);
      assert.match(await musique.innerText(), /Temps fort · Scène/);
      await action.click();
    }
    const exporter = page.getByText('Exporter les fichiers pour un montage manuel', { exact: true });
    assert.equal(await exporter.isVisible(), false, 'la voie manuelle attend derrière sa ligne');
    await page.getByText('Une autre façon de monter le film', { exact: true }).click();
    await exporter.click();
    // Le volet reste ouvert pendant la préparation : les étapes arrivent là où le créateur a cliqué.
    await page.getByRole('button', { name: 'Afficher sous-titres.srt' }).click();
    assert.match(await page.locator('#tMontage ~ pre').innerText(), /-->/);
    await page.locator('#tMontage').waitFor();
    // Intercepter uniquement l'affichage dans le Finder. Le registre et sa validation sont réels.
    await app.evaluate(({ shell }) => {
      globalThis.selection = new Promise((resolve) => {
        shell.showItemInFolder = resolve;
      });
    });
    await page.getByRole('button', { name: /Montrer montage/ }).click();
    const selected = await app.evaluate(() =>
      Promise.race([globalThis.selection, new Promise((_, reject) => setTimeout(() => reject(new Error('Script non retrouvé')), 5000))]),
    );
    assert.ok(selected.endsWith(process.platform === 'win32' ? 'montage.bat' : 'montage.sh'), selected);
    if (process.platform === 'darwin') {
      await page.evaluate(() => {
        navigator.clipboard.writeText = async (text) => {
          window.command = text;
        };
      });
      await page.getByText('Copier la commande de montage').click();
      await page.waitForFunction(() => window.command, null, { timeout: 3000 });
      assert.equal(await page.evaluate(() => window.command), `bash '${selected}'`);
    }
    assert.equal(
      await page.locator('section[aria-label="Montage manuel"] ol li').count(),
      3,
      'les consignes sont visibles une fois les fichiers prêts',
    );
  } catch (error) {
    console.error('Fichiers reçus', await readdir(downloads, { recursive: true }));
    throw error;
  } finally {
    await app.close();
  }
  const root = join(downloads, 'Studio');
  const folders = await readdir(root);
  assert.equal(folders.length, 1);
  return join(root, folders[0]);
}

function verifyRender(cwd) {
  const burn = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).includes(' subtitles ');
  const windows = process.platform === 'win32';
  const result = spawnSync(windows ? 'cmd.exe' : 'bash', windows ? ['/d', '/c', 'montage.bat'] : ['montage.sh'], {
    cwd,
    input: '\n',
    encoding: 'utf8',
    timeout: 90000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, burn ? 0 : 2, result.stdout + result.stderr.slice(-2500));
  const file = burn ? 'film.mp4' : 'film-sous-titres-separes.mp4';
  {
    const steps = result.stdout.split(/\r?\n/).filter((line) => line.startsWith('['));
    assert.deepEqual(
      steps.map((line) => line.slice(0, 5)),
      ['[1/4]', '[2/4]', '[2/4]', '[2/4]', '[3/4]', '[4/4]'],
    );
    for (const [i, name] of clips.entries()) {
      assert.ok(steps[i + 1].includes(`${i + 1} sur 3`) && steps[i + 1].includes(name), steps[i + 1]);
    }
    assert.match(result.stdout, /Ajout de silence/);
    assert.ok(result.stdout.includes(file));
    if (!burn) assert.ok(!result.stdout.includes('film.mp4'));
  }
  const { streams } = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-of', 'json', file], { cwd }));
  console.log(execFileSync('ffmpeg', ['-version'], { encoding: 'utf8' }).split('\n')[0]);
  console.table(streams.map(({ codec_name, start_time, duration, nb_frames }) => ({ codec_name, start_time, duration, nb_frames })));
  console.log(
    result.stderr
      .split('\n')
      .filter((l) => /Duration:|anullsrc|FINDSTR|Audio:|Error/i.test(l))
      .join('\n'),
  );
  const video = streams.find((s) => s.codec_type === 'video');
  assert.deepEqual([video.width, video.height, video.nb_frames], [1080, 1920, '600']);
  assert.ok(Math.abs(Number(video.duration) - 20) < 0.04);
  assert.ok(streams.some((s) => s.codec_name === 'aac' && Math.abs(Number(s.duration) - 20) < 0.05));
  if (!burn) assert.ok(streams.some((s) => s.codec_name === 'mov_text'));
  // Une piste AAC silencieuse ou décalée peut très bien se décoder. Contrôler les deux raccords.
  const pcm = execFileSync(
    'ffmpeg',
    [
      '-v',
      'error',
      '-xerror',
      '-i',
      file,
      '-map',
      '0:v:0',
      '-f',
      'null',
      '-',
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      '8000',
      '-f',
      's16le',
      'pipe:1',
    ],
    { cwd },
  );
  const audible = (seconds) => {
    const start = Math.round(seconds * 8000) * 2;
    for (let i = start; i < start + 1600; i += 2) if (Math.abs(pcm.readInt16LE(i)) > 500) return true;
    return false;
  };

  // Un écart de 16 dB entre les prises ne doit pas obliger à remonter le volume.
  const rms = (seconds) => {
    let sum = 0;
    for (let i = seconds * 8000; i < (seconds + 1) * 8000; i++) sum += pcm.readInt16LE(i * 2) ** 2;
    return Math.sqrt(sum / 8000);
  };
  console.log('Niveaux PCM', [1, 3, 5, 11, 15, 18].map(rms));
  assert.deepEqual([3.8, 4.1, 9.8, 10.1].map(audible), [true, false, false, true]);
  assert.ok(Math.abs(20 * Math.log10(rms(1) / rms(12))) < 1, 'Écart de volume supérieur à 1 dB');
  if (burn) {
    // Une image rouge unie ne contient du blanc que si la première réplique est incrustée.
    const frame = execFileSync(
      'ffmpeg',
      ['-v', 'error', '-ss', '1', '-i', file, '-frames:v', '1', '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1'],
      { cwd },
    );
    assert.ok(
      frame.some((pixel) => pixel > 200),
      'Première réplique invisible',
    );
  }
  console.log(file, 'décodé avec 600 images et une piste AAC');
  return file;
}

// Simuler un encodeur qui rend un MP4 lisible, mais s'arrête après la première seconde.
// Le script doit le refuser même si FFmpeg a quitté avec succès.
async function rejectShortRender(cwd, file) {
  const windows = process.platform === 'win32';
  const path = join(cwd, windows ? 'montage.bat' : 'montage.sh');
  const script = await readFile(path, 'utf8');
  // Forcer le réassemblage, sinon le rendu valide masquerait l’encodeur fautif.
  await rm(join(cwd, '.studio-cache', 'assemblage.txt'), { force: true });
  const short = script.replace('-b:a 192k ', '-b:a 192k -t 1 ');
  assert.notEqual(short, script);
  await writeFile(path, short);
  const original = await readFile(join(cwd, file));
  const raw = join(cwd, 'film-sans-sous-titres.mp4');
  const previous = await readFile(raw);
  const result = spawnSync(windows ? 'cmd.exe' : 'bash', windows ? ['/d', '/c', 'montage.bat'] : ['montage.sh'], {
    cwd,
    input: '\n',
    encoding: 'utf8',
    timeout: 90000,
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 1, result.stdout + result.stderr.slice(-1000));
  assert.match(result.stdout, /Vérification des images et du son/);
  assert.deepEqual(await readFile(join(cwd, file)), original);
  assert.deepEqual(await readFile(raw), previous);
  assert.deepEqual(
    (await readdir(cwd)).filter((f) => f.startsWith('studio-')),
    [],
  );
}

function rerun(cwd, count, assembly) {
  const windows = process.platform === 'win32';

  const run = spawnSync(windows ? 'cmd.exe' : 'bash', windows ? ['/d', '/c', 'montage.bat'] : ['montage.sh'], {
    cwd,
    input: '\n',
    encoding: 'utf8',
    timeout: 90000,
  });
  assert.ok([0, 2].includes(run.status), run.stdout + run.stderr.slice(-1000));
  assert.equal(run.stdout.match(/Plan repris/g)?.length ?? 0, count, run.stdout);
  assert.equal(run.stdout.includes('Assemblage repris'), assembly, run.stdout);
}
async function checkReuse(cwd) {
  // Un changement de texte seul doit éviter les trois encodages et l’assemblage.
  const path = join(cwd, 'sous-titres.srt');
  await writeFile(path, (await readFile(path, 'utf8')).replace('Ma robe', 'La robe'));
  rerun(cwd, 3, true);
  // Même nom et même durée, autres pixels. Ne refaire que ce plan et le raccord.
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=yellow:s=144x256:r=30',
    '-t',
    '6',
    '-c:v',
    'libvpx-vp9',
    join(cwd, clips[1]),
  ]);
  rerun(cwd, 2, false);
  // Même taille, mais cache illisible. Le plan doit redevenir utilisable.
  const wav = join(cwd, '.studio-cache', clips[0] + '.wav');
  const bytes = await readFile(wav);
  await writeFile(wav, Buffer.alloc(bytes.length));
  rerun(cwd, 2, true);
  assert.deepEqual(await readFile(wav), bytes);
}

test('le montage téléchargé conserve les clips, cale les répliques et produit un film lisible', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-montage-'));
  try {
    makeClips(dir);
    const folder = await exportFilm(dir);
    for (const name of clips) assert.deepEqual(await readFile(join(folder, name)), await readFile(join(dir, name)));
    assert.match(await readFile(join(folder, 'montage.bat'), 'utf8'), /02-scene\.webm/);
    // Sans la police intacte à côté du script, FFmpeg en choisit une autre sans le dire.
    const police = 'polices/Poppins-ExtraBold.ttf';
    assert.deepEqual(await readFile(join(folder, police)), await readFile(join('src/public', police)));
    const srt = await readFile(join(folder, 'sous-titres.srt'), 'utf8');
    assert.match(srt, /00:00:04,200 --> 00:00:09,800/);
    assert.match(srt, /00:00:10,750 --> 00:00:19,800/);
    const file = verifyRender(folder);
    await checkReuse(folder);
    await rejectShortRender(folder, file);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('le son du MP4 vient des prises seules, même pour un ancien film avec musique, et le texte choisi est jaune', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-musique-'));
  try {
    makeClips(dir);
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=1', join(dir, 'court.wav')]);
    const cwd = await exportFilm(dir, true);
    assert.ok(!(await readdir(cwd)).some((f) => f.startsWith('musique')));
    const windows = process.platform === 'win32';
    const burn = execFileSync('ffmpeg', ['-hide_banner', '-filters'], { encoding: 'utf8' }).includes(' subtitles ');
    const run = spawnSync(windows ? 'cmd.exe' : 'bash', windows ? ['/d', '/c', 'montage.bat'] : ['montage.sh'], {
      cwd,
      input: '\n',
      encoding: 'utf8',
      timeout: 90000,
    });
    assert.equal(run.status, burn ? 0 : 2, run.stdout + run.stderr.slice(-1000));
    const file = burn ? 'film.mp4' : 'film-sous-titres-separes.mp4';
    const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'], { cwd });
    assert.ok(Math.abs(pcm.length / 16000 - 20) < 0.05);
    // Mesurer le 880 Hz de l’ancienne musique indépendamment du 440 Hz des voix.
    function tone(time, hz) {
      let x = 0,
        y = 0;
      for (let i = 0; i < 2000; i++) {
        const sample = pcm.readInt16LE(2 * (time * 8000 + i));
        const angle = (i * 2 * Math.PI * hz) / 8000;
        x += sample * Math.cos(angle);
        y += sample * Math.sin(angle);
      }
      return Math.hypot(x, y) / 1000;
    }
    const musique = [2, 7, 12].map((t) => tone(t, 880));
    console.log('Musique à 880 Hz', musique);
    assert.ok(Math.max(...musique) < 5, 'Le MP4 contient encore la musique');
    assert.ok(tone(2, 440) > 100 && tone(7, 440) < 5 && tone(12, 440) > 100);
    if (burn) {
      const rgb = execFileSync(
        'ffmpeg',
        ['-v', 'error', '-ss', '1', '-i', file, '-frames:v', '1', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
        { cwd, maxBuffer: 4000000 },
      );
      assert.ok(
        rgb.some((r, i) => i % 3 === 0 && r > 190 && rgb[i + 1] > 190 && rgb[i + 2] < 60),
        'Sous-titre jaune absent',
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
