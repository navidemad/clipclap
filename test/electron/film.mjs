import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { lancer } from '../parcours/app.mjs';
import { ouvrirImport, ouvrirProjets, verifierDiscretion } from './lancement.mjs';

const lot = process.env.STUDIO_OUTILS_REELS;
test('créer, regarder puis interrompre un nouveau MP4 conserve le dernier film contrôlé', { skip: !lot, timeout: 120000 }, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-montage-'));
  const { app, downloads } = await lancer(dir, lot);
  try {
    const ffmpeg = join(lot, JSON.parse(await readFile(join(lot, 'outils.json'), 'utf8')).chemins.ffmpeg);
    let page = await app.firstWindow();
    let win = await app.browserWindow(page);
    const capture = async (nom) => {
      if (!process.env.STUDIO_CAPTURES) return;
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-' + nom + '.png', scale: 'css' });
    };
    page.setDefaultTimeout(16000);
    const choisi = join(downloads, 'Mes films');
    await mkdir(choisi, { recursive: true });
    await app.evaluate(({ dialog }, chemin) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chemin] });
    }, choisi);
    await page.evaluate(() => window.studio.dossier.choisir());
    await page.reload();
    await ouvrirImport(page);
    await page.locator('dialog input[type=file]').setInputFiles('test/fixtures/conforme.md');
    await page.getByText('Importer ce scénario').click();
    // Les vignettes de scène sont dans la vue de tout le film, repliée selon l’étape ouverte après l’import.
    const tout = page.getByRole('button', { name: 'Voir tout le film' });
    await tout
      .or(page.getByRole('button', { name: 'Aperçu TikTok', exact: true }))
      .first()
      .waitFor();
    if (await tout.isVisible()) await tout.click();
    for (let i = 1; i <= 3; i++) {
      const chemin = join(dir, i + '.mp4');
      execFileSync(ffmpeg, [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=' + ['red', 'green', 'blue'][i - 1] + ':s=144x256:r=30',
        '-f',
        'lavfi',
        '-i',
        'sine=frequency=440',
        // Dernière scène de 4 s : une voix entre 1 et 3 s, des blancs autour.
        ...(i === 3 ? ['-af', "volume='between(t,1,3)':eval=frame"] : []),
        '-c:v',
        'libx264',
        '-c:a',
        'aac',
        '-t',
        i === 3 ? '4' : '2',
        chemin,
      ]);
      await page.locator(`button[aria-label^="Scène ${i},"]`).click();
      await page.locator('#detail input[accept="video/*"]').setInputFiles(chemin);
      await page.getByText(`Fichier ajouté à la main : Vidéo, scène ${i}`, { exact: true }).waitFor({ state: 'attached' });
    }
    await assert.rejects(
      page.evaluate(() => window.studio.montage.lancer({ projet: 'autre', repertoire: '../sortie', scenes: [1], srt: '' })),
      /invalide/,
    );
    await assert.rejects(
      page.evaluate(() => {
        const demande = { projet: 'autre', repertoire: 'Studio/film', scenes: [1], srt: '', coupes: [{ debut: 0, fin: '90;' }] };
        return window.studio.montage.lancer(demande);
      }),
      /Vérifie les scènes/,
    );
    // L’aperçu applique le gain du film. Web Audio rend un média muet, sans erreur, si l’origine studio:// lui est refusée.
    await assert.rejects(
      page.evaluate(() => window.studio.montage.gains('autre', [1])),
      /vidéo manque/,
    );
    for (const scenes of [[], [1, 1], ['1'], '../film.mp4'])
      await assert.rejects(
        page.evaluate((s) => window.studio.montage.gains('autre', s), scenes),
        /Vérifie les scènes/,
      );
    await page.evaluate(() => {
      const creer = AudioContext.prototype.createGain;
      AudioContext.prototype.createGain = function () {
        window.volume = creer.call(this);
        window.sortie = this.createAnalyser();
        window.volume.connect(window.sortie);
        return window.volume;
      };
      // Position de chaque vidéo à sa première image. L’événement la donne même sur une machine lente, là où un relevé
      // image par image manque le départ. Les événements de média ne remontent pas : écouter à la capture.
      window.departs = new Map();
      document.addEventListener('loadeddata', ({ target }) => window.departs.set(target, target.currentTime), true);
    });
    // Le lecteur est déjà ouvert : le rouvrir, pour que ses sorties passent par la mesure posée ci-dessus.
    await page.getByRole('button', { name: 'Passer à l’export' }).click();
    await page.getByRole('button', { name: 'Retour au montage' }).click();
    // Au montage, le film se lit sur place dans l’habillage de TikTok, sans fenêtre.
    const apercu = page.getByRole('region', { name: 'Lecture du montage' });
    // La dernière scène ajoutée est restée choisie : reprendre le film à son début.
    await page.getByRole('slider', { name: 'Instant du film' }).press('Home');
    await page.waitForFunction(() => window.volume?.gain.value > 1);
    await apercu.getByRole('button', { name: 'Lire le film' }).click();
    // Chaque scène a sa propre balise : la suivante doit démarrer seule, avec du son elle aussi.
    for (let scene = 1; scene <= 2; scene++) {
      const sortie = await page.waitForFunction(() => {
        const son = new Float32Array(window.sortie.fftSize);
        window.sortie.getFloatTimeDomainData(son);
        const video = document.querySelector('[aria-label="Lecture du montage"] video');
        const pic = Math.max(...son);
        if (window.volume === window.precedent || !(video?.currentTime > 0.5) || pic < 0.01) return;
        window.precedent = window.volume;
        return { pic, gain: window.volume.gain.value, etat: window.volume.context.state };
      });
      const { pic, gain, etat } = await sortie.jsonValue();
      assert.equal(etat, 'running');
      // La source culmine à 1/8 : ce rapport se retrouve à la sortie si le gain, et lui seul, est appliqué.
      assert.ok(Math.abs(pic / gain - 0.125) < 0.05, `Scène ${scene} : pic ${pic}, gain ${gain}`);
    }
    // La dernière scène commence sur sa première image gardée et la lecture s’arrête avant le blanc de la fin.
    await page.evaluate(() => {
      (function garder() {
        const video = document.querySelector('[aria-label="Lecture du montage"] video');
        if (video && !video.paused) window.lue = video;
        requestAnimationFrame(garder);
      })();
    });
    await page.getByText('Scène 3 sur 3', { exact: false }).first().waitFor();
    await apercu.getByRole('button', { name: 'Lire le film' }).waitFor();
    const lue = await page.evaluate(() => {
      const { played } = window.lue;
      return { debut: window.departs.get(window.lue), fin: played.end(played.length - 1) };
    });
    assert.ok(lue.debut > 0.8 && lue.debut < 1.1, `La scène coupée commence à ${lue.debut} s`);
    // Une machine lente s’arrête un peu après 3,35 s, mais jamais au bout des 4 s de la vidéo.
    assert.ok(lue.fin > 3.2 && lue.fin < 3.7, `La scène coupée finit à ${lue.fin} s`);
    await page.getByRole('button', { name: 'Passer à l’export' }).click();
    await page.getByRole('button', { name: 'Créer le MP4', exact: true }).waitFor();
    await capture('pret');
    await page.getByRole('button', { name: 'Créer le MP4', exact: true }).click();
    await page.getByText(/Montage · \d+ %/).waitFor();
    await capture('cours');
    // Le montage doit continuer même si le contexte JavaScript visible disparaît complètement.
    await win.evaluate((b) => b.destroy());
    const nouvelle = app.waitForEvent('window', { timeout: 15000 });
    await app.evaluate(({ app }) => app.emit('second-instance', {}, [], process.cwd(), {}));
    page = await nouvelle;
    win = await app.browserWindow(page);
    await ouvrirProjets(page);
    const projet = page.locator('nav [data-project]').first();
    await projet.or(page.getByRole('alert')).first().waitFor();
    assert.ok(await projet.isVisible(), (await page.locator('body').innerText()).slice(0, 200));
    await projet.click();
    const montage = page.getByRole('region', { name: 'Dernier montage' });
    await montage.getByRole('heading', { name: 'Fichier MP4 vérifié' }).waitFor({ timeout: 60000 });
    // Durée lue dans le fichier rendu : 60 + 60 images, puis 2,5 s.
    await montage.getByText(/^6,5\d? s · 1\s080 × 1\s920/).waitFor();
    await verifierDiscretion(app, 1);
    await capture('resultat');
    // Le MP4 attend un clic sur l’image, puis se lit à sa place, sans fenêtre.
    const video = montage.locator('figure video');
    assert.ok(await video.evaluate((v) => v.paused && !v.currentTime), 'la lecture ne démarre jamais seule');
    await montage.getByRole('button', { name: 'Lire le film' }).click();
    await page.waitForFunction((v) => v.currentTime > 0.3, await video.elementHandle());
    await montage.getByRole('button', { name: 'Pause' }).click();
    assert.equal(await page.locator('dialog[open]').count(), 0);
    // 60 + 60 images, puis 2 s de voix précédées de 0,15 s et suivies de 0,35 s : 2,5 s à une ou deux images près.
    const [largeur, hauteur, duree] = await video.evaluate((v) => [v.videoWidth, v.videoHeight, v.duration]);
    // TikTok demande au moins 1080p pour sa récompense additionnelle.
    assert.deepEqual([largeur, hauteur], [1080, 1920]);
    assert.ok(Math.abs(duree - 6.5) < 0.1, `Le film dure ${duree} s`);
    await app.evaluate(({ shell }) => {
      globalThis.selection = new Promise((ok) => {
        shell.showItemInFolder = ok;
      });
    });
    await page.getByText('Montrer le fichier', { exact: true }).click();
    const fichier = await app.evaluate(() => globalThis.selection);
    assert.ok((await realpath(fichier)).startsWith(await realpath(downloads)) && fichier.endsWith('film.mp4'));
    const original = await readFile(fichier);
    // La publication est un onglet à part : le code s’y affiche sur place, et quitter l’onglet coupe l’accès au film.
    const telephone = page.getByRole('region', { name: 'Publie depuis ton téléphone' });
    await telephone.getByText(/un QR code s’affiche ici, valable 30\s?minutes/).waitFor();
    await capture('publication');
    await telephone.getByRole('button', { name: 'Envoyer vers mon téléphone' }).click();
    const code = telephone.getByRole('img', { name: 'QR code vers ton film' });
    const refus = telephone.getByRole('alert');
    await code.or(refus).first().waitFor();
    // Une machine sans réseau local, comme la CI, reçoit la phrase qui dit quoi faire.
    if (await code.count()) {
      assert.match(await telephone.getByRole('timer').innerText(), /(30:00|29:\d\d)/);
      assert.equal(await page.locator('dialog[open]').count(), 0);
      await capture('telephone');
    } else assert.match(await refus.innerText(), /réseau local/);
    // Revenir sur les vidéos d’un film exporté : le montage est coché et le MP4 se regarde sans repasser par l’export.
    const etapes = page.getByRole('list', { name: 'Étapes du film' });
    await etapes.getByRole('button', { name: /4 Animation/ }).click();
    await etapes.getByRole('button', { name: /terminée 5 Montage/ }).waitFor();
    await montage.getByRole('button', { name: 'Regarder le film' }).waitFor();
    await montage.getByText(/^6,5\d? s · 1\s080 × 1\s920/).waitFor();
    await capture('animation');
    await etapes.getByRole('button', { name: /5 Montage/ }).click();
    await page.getByText('Recréer le MP4', { exact: true }).click();
    // Sur ce film court, le rendu peut finir avant que le bouton cesse de bouger sous la souris.
    const arret = page.getByRole('button', { name: 'Arrêter le montage', exact: true });
    await arret.waitFor({ state: 'visible' });
    await arret.press('Enter');
    await page.getByText(/Montage arrêté/).waitFor();
    await capture('arret');
    assert.deepEqual(await readFile(fichier), original);
    // Changer de dossier laisse le MP4 où il est : il se lit encore dans ClipClap, jusqu’à la prochaine création.
    assert.ok((await realpath(fichier)).startsWith(await realpath(choisi)));
    await page.evaluate(() => window.studio.dossier.oublier());
    // Sans `no-store`, Chromium rend le film déjà lu depuis son cache et l’essai ne prouve rien.
    const relu = await page.evaluate(async () => {
      const { projets, montage } = window.studio;
      const [id] = await projets.cles('pkgs');
      const { film } = await montage.etat(id);
      const reponse = await fetch(`/films/${film.jeton}`, { cache: 'no-store' });
      return { statut: reponse.status, octets: (await reponse.arrayBuffer()).byteLength };
    });
    assert.deepEqual(relu, { statut: 200, octets: original.byteLength }, 'le film reste lisible après un changement de dossier');
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
