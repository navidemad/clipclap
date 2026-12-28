import assert from 'node:assert/strict';
import { readdir, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ouvrirImport, ouvrirProjets } from '../../electron/lancement.mjs';
import { comptes, lancer, testStudio as test } from '../app.mjs';
import { attendre, film, importFilm } from '../commun.mjs';

async function saveStudio(page, downloads) {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
  await page.getByRole('button', { name: 'Tout sauvegarder' }).click();
  await page.getByText(/Sauvegarde créée ✓/).waitFor();
  await page.locator('dialog[open]').getByText('Fermer').click();
  return resolve(
    downloads,
    (await readdir(downloads)).find((name) => name.endsWith('.clipclap')),
  );
}

async function studioData(page) {
  return page.evaluate(async () => {
    const data = { pkgs: {}, state: {}, media: {} };
    for (const [store, key, value] of await window.studio.projets.instantane()) {
      if (key === '__restoreSettings' && value === 'null') continue;
      data[store][key] =
        store === 'media'
          ? {
              name: value.nom,
              lastModified: value.modifie,
              type: value.type,
              bytes: [...new Uint8Array(await (await fetch('/media/' + value.id)).arrayBuffer())],
            }
          : JSON.parse(value);
    }
    data.local = await window.studio.stockage.lire(null);
    return data;
  });
}

test('restaurer une sauvegarde recrée les médias dans un nouveau film sans relancer les IA', async (page, downloads) => {
  await importFilm(page, film);
  const image = await readFile('src/public/icon128.png');
  await page.locator('#detail input[accept="image/*"]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: image });
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  await page.locator('#detail input[accept="image/*"]').setInputFiles('src/public/icon48.png');
  const menuImage = page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 1' });
  await page.getByRole('menuitem', { name: 'Voir les prises (2)', includeHidden: true }).waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Sous-titres et coupe' }).click();
  // Le réglage s’ouvre sur place, dans la colonne de l’inspecteur : la frise reste visible, aucune fenêtre ne la couvre.
  const mixage = page.getByRole('region', { name: 'Sous-titres et coupe' });
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.ok(await page.getByRole('group', { name: 'Frise du film' }).isVisible());
  await mixage.getByRole('radio', { name: 'Maximum' }).press('Space');
  await page.getByText('Enregistrer les réglages').click();
  await mixage.waitFor({ state: 'hidden' });
  await page.getByText('Sauvegarder le projet (.studio)', { exact: true }).click();
  await page
    .getByText(/Sauvegarde créée/)
    .first()
    .waitFor();
  const file = (await readdir(downloads, { recursive: true })).find((f) => f.endsWith('.studio'));
  assert.match(file, /Film - La Robe Volée - \d{4}-\d\d-\d\d \d\d-\d\d-\d\d - [a-f0-9]{8}\.studio$/);
  // Même depuis les réglages, un film isolé reste une copie à confirmer, sans remplacer le studio.
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
  await page.locator('input[accept=".clipclap,.studio-local,.studio"]').setInputFiles(resolve(downloads, file));
  await page.getByText('Restaurer une copie', { exact: true }).waitFor();
  assert.equal(await page.locator('nav [data-film]').count(), 1);
  await page.getByText('Restaurer une copie', { exact: true }).click();
  await page.locator('nav [data-film]').nth(1).waitFor({ state: 'attached' });
  const restored = await page.evaluate(async () => {
    const all = (store) => window.studio.projets.cles(store);
    const [media, pkgs] = await Promise.all([all('media'), all('pkgs')]);
    return pkgs.map((id) => media.includes(id + ':scene:1'));
  });
  // La copie rouverte retrouve le style choisi avant la sauvegarde.
  await attendre(page, async () => {
    const ids = await window.studio.projets.cles('pkgs');
    const etats = await Promise.all(ids.map((id) => window.studio.projets.lire('state', id)));
    return ids.length === 2 && etats.every((etat) => JSON.parse(etat).mix?.font === 14);
  });
  await menuImage.click();
  // Sous Xvfb, le menu ancré se déplace encore pendant le clic. Activer au clavier la commande du menu ouvert.
  const voirPrises = page.getByRole('menuitem', { name: 'Voir les prises (2)' });
  await voirPrises.waitFor();
  await voirPrises.press('Enter');
  // Les prises s’ouvrent dans l’inspecteur : la frise reste visible, aucune fenêtre ne recouvre le film.
  const prises = page.getByRole('region', { name: 'Prises · image de départ' });
  const images = prises.locator('img');
  await images.nth(1).waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.ok(await page.getByRole('group', { name: 'Frise du film' }).isVisible());
  await images.evaluateAll((nodes) => Promise.all(nodes.map((img) => img.decode())));
  assert.deepEqual(await images.evaluateAll((nodes) => nodes.map((img) => img.naturalWidth)), [48, 128]);
  // Échap rend la fiche de la scène et le focus au menu qui a ouvert les prises.
  await page.keyboard.press('Escape');
  await prises.waitFor({ state: 'detached' });
  assert.ok(await menuImage.evaluate((el) => document.activeElement === el));
  assert.deepEqual(restored, [true, true]);
});

test('la sauvegarde complète se vérifie dans le studio source sans dupliquer le film', async (page, downloads) => {
  await importFilm(page, film);
  const archive = await saveStudio(page, downloads);
  // Un fichier tronqué ne doit ni écraser le film ni obliger à quitter le dialogue pour reprendre.
  await page
    .locator('input[accept=".clipclap,.studio-local,.studio"]')
    .setInputFiles({ name: 'cassé.studio-local', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  const dialog = page.getByRole('dialog', { name: 'Sauvegarde illisible' });
  await dialog.getByRole('alert').waitFor();
  assert.match(await dialog.innerText(), /cassé\.studio-local/);
  assert.match(await dialog.innerText(), /refais la sauvegarde/i);
  assert.match(await dialog.innerText(), /Un seul film.*\.studio/);
  assert.match(await dialog.innerText(), /Sauvegarde complète.*\.clipclap.*\.studio-local/);
  const next = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choisir un autre fichier' }).click();
  await (await next).setFiles(archive);
  await page.getByText(/Sauvegarde vérifiée ✓ 1 film/).waitFor();
  await page
    .getByRole('dialog')
    .getByText(/autre session.*ordinateur/)
    .waitFor();
  assert.match(await page.getByRole('dialog').innerText(), /Importer un film ou un scénario IA/);
  assert.doesNotMatch(await page.getByRole('dialog').innerText(), /cassé\.studio-local/);
  // Une autre archive ne rendrait pas cette installation vide.
  assert.deepEqual(await page.getByRole('dialog').getByRole('button').allInnerTexts(), ['Fermer']);
  await page.keyboard.press('Escape');
  await ouvrirImport(page);
  await page.locator('dialog[open] input[type=file]').setInputFiles(archive);
  await page
    .getByRole('dialog')
    .getByText(/autre session.*ordinateur/)
    .waitFor();
  assert.match(await page.getByRole('dialog').innerText(), /Importer un film ou un scénario IA/);
  assert.equal(await page.locator('dialog[open]').count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Tout restaurer' }).count(), 0);
  assert.equal(await page.locator('nav [data-film]').count(), 1);
});

test('migration entre deux profils distincts avec interruption de la copie puis des réglages', async (page, downloads) => {
  await importFilm(page, film);
  await page.locator('#detail input[accept="image/*"]').setInputFiles('src/public/icon128.png');
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  await importFilm(page, film);
  await page.evaluate(async () => {
    await window.seed('state', '__name:draft:ancien', 'Titre personnalisé');
    await window.seed('state', 'draft:ancien', {
      id: 'ancien',
      desc: 'Montagne',
      transcript: 'Bonjour',
      turns: [],
      frames: [],
      phase: 'source',
    });
    await window.seed('media', 'draft:ancien:video', new File(['vidéo'], 'Ma vidéo.mp4', { type: 'video/mp4', lastModified: 42 }));
    await window.seed('media', 'partagée', new Blob(['planche'], { type: 'image/png' }));
    await window.studio.stockage.ecrire({
      settings: { folder: 'Travail', imgTimeout: 14, botTemplate: 'Test {prompt}' },
      cal_gpt: { composer: '#abc' },
      cal_grok: { send: '.test' },
      cal_claude: { reply: 'p' },
    });
  });
  const archive = await saveStudio(page, downloads);
  const source = await studioData(page);
  const { app } = await lancer(resolve(downloads, 'nouveau'));
  try {
    const fresh = await app.firstWindow();
    fresh.setDefaultTimeout(7500);
    assert.equal(fresh.url(), page.url());
    await fresh.getByRole('heading', { name: 'Nouveau projet' }).waitFor();
    assert.deepEqual(await studioData(fresh), { pkgs: {}, state: {}, media: {}, local: { comptes } });
    await fresh.getByRole('button', { name: 'Réglages', exact: true }).click();
    await fresh.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
    const picker = fresh.locator('input[accept=".clipclap,.studio-local,.studio"]');
    await picker.setInputFiles(archive);
    await fresh.getByText(/Sauvegarde vérifiée ✓ 2 films · 1 brouillon · 3 médias/).waitFor();
    const restore = fresh.getByRole('button', { name: 'Tout restaurer' });
    // Un réglage enregistré après l’aperçu doit aussi bloquer la restauration.
    await fresh.evaluate(() => window.studio.stockage.ecrire({ settings: { folder: 'Ne pas remplacer' } }));
    await restore.click();
    await fresh.getByText(/ClipClap contient déjà des données/).waitFor();
    assert.equal((await studioData(fresh)).local.settings.folder, 'Ne pas remplacer');
    await fresh.evaluate(() => window.studio.stockage.retirer('settings'));
    const win = await app.browserWindow(fresh);
    await win.evaluate((w) =>
      w.webContents.ipc.handleOnce('studio:projets:bloc', () => {
        throw new Error('ENOSPC');
      }),
    );
    await restore.click();
    await fresh.getByText('Espace disque insuffisant. Libère de la place puis réessaie.', { exact: true }).waitFor();
    assert.deepEqual(await studioData(fresh), { pkgs: {}, state: {}, media: {}, local: { comptes } });
    // Le premier redémarrage ne peut pas écrire les réglages. Le suivant doit les reprendre sans l’archive.

    await win.evaluate((w) => {
      w.webContents.ipc.handleOnce('studio:stockage:ecrire', () => {
        throw new Error('Indisponible');
      });
    });
    await restore.click();
    await fresh.getByText(/terminer la restauration des réglages/).waitFor();
    await rm(archive);
    await fresh.reload();
    await fresh.getByText(/Sauvegarde restaurée ✓ 2 films · 1 brouillon · 3 médias/).waitFor();
    const projets = await ouvrirProjets(fresh);
    assert.equal(await projets.locator('[data-project]').count(), 3);
    await projets.locator('[data-project]').filter({ hasText: 'Titre personnalisé' }).waitFor();
    const expected = structuredClone(source);
    // Une sauvegarde antérieure reste lisible, mais le Studio ne pilote plus la page Grok.
    delete expected.local.cal_grok;
    // Un compte vérifié sur l’ancien ordinateur n’est pas connecté sur le nouveau : chacun garde les siens.
    expected.local.comptes = comptes;
    assert.deepEqual(await studioData(fresh), expected);
    assert.deepEqual(await studioData(page), source);
    await fresh.reload();
    await fresh.getByRole('button', { name: 'Réglages', exact: true }).click();
    await fresh.getByRole('button', { name: 'Dossier des films' }).click();
    await fresh.getByRole('definition').getByText('Téléchargements/Travail', { exact: true }).waitFor();
    assert.equal(await fresh.getByText(/Sauvegarde restaurée/).count(), 0);
  } finally {
    await app.close();
  }
});

test('arrêter la vérification d’une archive laisse le film intact et permet de réessayer', async (page, downloads) => {
  await importFilm(page, film);
  const archive = await saveStudio(page, downloads);
  // Retenir le premier calcul pour essayer le bouton même sur un petit film.
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (...args) => {
      crypto.subtle.digest = digest;
      return new Promise((resolve) => {
        window.continuer = () => resolve(digest(...args));
      });
    };
  });
  const picker = page.locator('input[accept=".clipclap,.studio-local,.studio"]');
  await picker.setInputFiles(archive);
  await page.waitForFunction(() => !!window.continuer);
  const dialog = page.getByRole('dialog');
  assert.doesNotMatch(await dialog.getByRole('status').innerText(), /%/);
  assert.ok(await dialog.getByRole('button', { name: 'Fermer' }).isDisabled());
  await dialog.getByRole('button', { name: 'Arrêter' }).click();
  await page.evaluate(() => window.continuer());
  await dialog.getByText(/Opération arrêtée/).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Tout restaurer' }).count(), 0);
  assert.equal(await page.locator('nav [data-film]').count(), 1);
  await picker.setInputFiles(archive);
  await dialog.getByText(/Sauvegarde vérifiée ✓ 1 film/).waitFor();
});
