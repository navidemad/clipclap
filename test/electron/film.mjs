import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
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
    const capture = async (nom, w = 1440) => {
      if (!process.env.STUDIO_CAPTURES) return;
      await win.evaluate((b, w) => b.setContentSize(w, 1000), w);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-' + nom + '.png', scale: 'css' });
    };
    page.setDefaultTimeout(16000);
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
        '-c:v',
        'libx264',
        '-c:a',
        'aac',
        '-t',
        '2',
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
    await montage.getByRole('heading', { name: 'Dernier MP4 vérifié' }).waitFor({ timeout: 60000 });
    assert.match(await montage.getByRole('status').innerText(), /film\.mp4/);
    await verifierDiscretion(app, 1);
    await capture('resultat', 1180);
    await page.getByText('Regarder le film', { exact: true }).click();
    const video = page.getByRole('dialog', { name: 'Aperçu' }).locator('video');
    await video.waitFor();
    await page.waitForFunction(() => document.querySelector('dialog[open] video')?.readyState >= 2);
    assert.deepEqual(await video.evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)]), [720, 1280, 6]);
    await page.keyboard.press('Escape');
    await app.evaluate(({ shell }) => {
      globalThis.selection = new Promise((ok) => {
        shell.showItemInFolder = ok;
      });
    });
    await page.getByText('Montrer le fichier', { exact: true }).click();
    const fichier = await app.evaluate(() => globalThis.selection);
    assert.ok((await realpath(fichier)).startsWith(await realpath(downloads)) && fichier.endsWith('film.mp4'));
    const original = await readFile(fichier);
    assert.equal(await page.locator('#nextStep').innerText(), 'Regarder le film');
    await page.getByText('Recréer le MP4', { exact: true }).click();
    // Sur ce film court, le rendu peut finir avant que le bouton cesse de bouger sous la souris.
    const arret = page.getByRole('button', { name: 'Arrêter le montage', exact: true });
    await arret.waitFor({ state: 'visible' });
    await arret.press('Enter');
    await page.getByText(/Montage arrêté/).waitFor();
    await capture('arret');
    assert.deepEqual(await readFile(fichier), original);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
