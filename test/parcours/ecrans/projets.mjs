import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm } from '../commun.mjs';

test('remplacer une planche ne doit pas relire tous les packages de la bibliothèque', async (page, _downloads, app) => {
  await importFilm(page, film);
  await page.locator('#tChars').waitFor();
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.scans = 0;
    w.webContents.ipc.handle('studio:projets:cles', (_e, nom) => {
      if (nom === 'pkgs') w.scans++;
      return [];
    });
  });
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const blob = await new Promise((r) => canvas.toBlob(r));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([blob], 'planche.png', { type: 'image/png' }));

    document
      .querySelector('#tChars')
      .closest('section')
      .querySelector('article [id^="thumb-"]')
      .dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true }));
  });
  await page.getByText('ajoutée à la main', { exact: true }).first().waitFor();
  assert.equal(await win.evaluate((w) => w.scans), 0);
});

test('deux imports au même titre et au même stade restent identifiables sans survol', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film);
  await ouvrirProjets(page);
  const labels = await page.locator('nav[aria-label=Projets] [data-project]').allInnerTexts();
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0], labels[1]);
  assert.doesNotMatch(labels.join(' '), /[0-9a-f]{8}/);
  assert.match(await page.locator('nav [data-project]').first().getAttribute('title'), /[0-9a-f]{8}/);
});

test('les repères de la liste vide expliquent le classement sans proposer de faux projets', async (page) => {
  const picker = page.getByRole('button', { name: 'Projets', exact: true });
  assert.equal(await page.locator('nav[aria-label=Projets]').isVisible(), false);
  assert.equal(await picker.evaluate((el) => getComputedStyle(el).cursor), 'pointer');
  await page.getByRole('button', { name: 'Adapter un lien TikTok' }).click();
  assert.notEqual(
    await page.getByRole('button', { name: 'Récupérer', exact: true }).evaluate((el) => getComputedStyle(el).cursor),
    'pointer',
  );
  const nav = await ouvrirProjets(page);
  assert.deepEqual(await nav.getByRole('heading').allTextContents(), ['À toi de jouer', 'En cours', 'Terminés']);
  assert.deepEqual(await nav.getByRole('button').allInnerTexts(), ['Nouveau projet']);
  assert.equal(await nav.locator('[data-project]').count(), 0);
  await importFilm(page, film);
  await ouvrirProjets(page);
  await nav.locator('[data-project]').waitFor();
  assert.doesNotMatch(await nav.innerText(), /En cours|Terminés/);
});

test('renommer puis supprimer un film préserve son homonyme et les médias de celui-ci', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film);
  const nav = page.locator('nav[aria-label=Projets]');
  const rows = nav.locator('[data-project]');
  const supprimer = nav.getByRole('button', { name: /^Supprimer/ });
  await ouvrirProjets(page);
  await nav
    .getByRole('button', { name: /^Renommer/ })
    .first()
    .click();
  await page.getByLabel('Nom du projet').fill('Ma version courte');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await rows.filter({ hasText: 'Ma version courte' }).waitFor();
  await page.evaluate(async () => {
    for (const id of await window.studio.projets.cles('pkgs')) await window.seed('media', id + ':video:1', new Blob(['clip']));
  });
  await page.reload();
  await ouvrirProjets(page);
  await rows.filter({ hasText: 'Ma version courte' }).click();
  await page.locator('h1', { hasText: 'Ma version courte' }).waitFor();
  for (const choice of ['Annuler', 'Supprimer']) {
    await ouvrirProjets(page);
    await supprimer.first().click();
    await page.locator('dialog[open]').getByRole('button', { name: choice }).click();
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    assert.equal(await rows.count(), choice === 'Annuler' ? 2 : 1);
  }
  await page.reload();
  await ouvrirProjets(page);
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /1\/3 vidéos/);
  await rows.first().click();
  await page.locator('#tFilm').waitFor();
  const media = await page.evaluate(() => window.studio.projets.cles('media'));
  assert.equal(media.length, 1);
});

// La suppression n’a pas de retour : la copie proposée juste avant doit exister vraiment, et lui survivre.
test('avant de supprimer un film, sa sauvegarde s’écrit dans son dossier et reste après la suppression', async (page, downloads) => {
  await importFilm(page, film);
  await importFilm(page, film.replace('La Robe Volée', 'Un autre film'));
  await page.evaluate(async () => {
    for (const id of await window.studio.projets.cles('pkgs')) {
      const { title } = JSON.parse(await window.studio.projets.lire('pkgs', id));
      if (title === 'La Robe Volée') await window.seed('state', id, { jobs: {}, exportFolder: 'Téléchargements/Studio/La Robe Volée' });
    }
  });
  await page.reload();
  const projets = await ouvrirProjets(page);
  await projets.getByRole('button', { name: 'Supprimer · La Robe Volée' }).click();
  const fenetre = page.getByRole('dialog', { name: 'Supprimer ce projet ?' });
  // Le dossier est celui de la dernière copie, pas une supposition.
  await fenetre.getByText('Téléchargements/Studio/La Robe Volée', { exact: true }).waitFor();
  await fenetre.getByRole('button', { name: 'Sauvegarder le projet' }).click();
  await fenetre.getByText('Projet sauvegardé dans le dossier du film', { exact: false }).waitFor();
  const copies = async () => (await readdir(downloads, { recursive: true })).filter((f) => f.endsWith('.studio'));
  assert.match((await copies()).join('|'), /^[^|]*Film - La Robe Volée[^|]*$/);
  await fenetre.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await fenetre.waitFor({ state: 'hidden' });
  assert.match((await projets.locator('[data-project]').allInnerTexts()).join('|'), /^[^|]*Un autre film[^|]*$/);
  assert.equal((await copies()).length, 1);
  // Le bouton mène au même endroit que l’image.
  await projets.getByRole('button', { name: 'Continuer · Un autre film' }).click();
  await page.getByRole('heading', { level: 1, name: 'Un autre film', exact: true }).waitFor();
});

test('créer la suite conserve les secrets après fermeture sans écraser le film précédent', async (page) => {
  await importFilm(page, await readFile('test/fixtures/realisation.md', 'utf8'), false);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    await window.seed('media', id + ':char:LINA', sheet);
    await window.seed('media', id + ':video:3', await window.studioDemo.video(undefined, undefined, 0.6));
    await window.seed('state', id, { jobs: {}, imagesApproved: true });
  });
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await ouvrirProjets(page);
  await bouton('Créer l’épisode suivant · La dernière place').click();
  await page.getByText('Dernier plan', { exact: true }).waitFor();
  await page.getByText('LINA', { exact: true }).first().waitFor();
  await page.getByRole('switch', { name: 'Reprendre les images de la série' }).click();
  await bouton('Ajouter un personnage').click();
  // Le champ prend le focus : on écrit sans viser.
  await page.keyboard.type('Bruno');
  await page.getByLabel('Rôle dans l’épisode').fill('Le nouveau patron');
  await bouton('Bible de série').click();
  const dialogue = page.getByRole('dialog', { name: 'Bible de série' });
  assert.match(await dialogue.getByLabel('Personnages, voix et relations').inputValue(), /timbre grave/);
  await dialogue.getByLabel('Secrets').fill('Ne pas dévoiler le billet.');
  await bouton('Enregistrer la bible').click();
  await dialogue.waitFor({ state: 'hidden' });
  await page.reload();
  // Les deux épisodes se rangent sur la ligne de leur série : elle garde l’ordre et mène à chacun.
  await ouvrirProjets(page);
  const serie = page.getByRole('region', { name: 'La dernière place', exact: true });
  assert.match((await serie.locator('[data-project]').allInnerTexts()).join('|'), /Épisode 1.*\|.*Épisode 2/s);
  await bouton('Reprendre l’épisode 2').click();
  await page.getByRole('switch', { name: 'Reprendre les images de la série', checked: false }).waitFor();
  assert.equal(await page.getByLabel('Nom', { exact: true }).inputValue(), 'Bruno');
  assert.equal(await page.getByLabel('Rôle dans l’épisode').inputValue(), 'Le nouveau patron');
  await bouton('Bible de série').click();
  assert.equal(await dialogue.getByLabel('Secrets').inputValue(), 'Ne pas dévoiler le billet.');
  await dialogue.getByLabel('Secrets').fill('Autre version');
  await bouton('Annuler').click();
  await bouton('Bible de série').click();
  assert.equal(await dialogue.getByLabel('Secrets').inputValue(), 'Ne pas dévoiler le billet.');
  await bouton('Annuler').click();
  await ouvrirProjets(page);
  assert.equal(await serie.locator('[data-project]').count(), 2);
});

test('relier deux films les range dans l’ordre choisi, le garde après réouverture, et l’un d’eux peut en sortir', async (page) => {
  await importFilm(page, film.replace('La Robe Volée', 'Le garage de Tino : Viré'), false);
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  const projets = await ouvrirProjets(page);
  // Seul, un film n’a personne à qui se relier : la raison se lit au survol.
  const relier = bouton('Relier à une autre vidéo · Le garage de Tino : Viré');
  assert.ok(await relier.isDisabled());
  assert.match(await relier.getAttribute('title'), /deuxième vidéo/);
  await importFilm(page, film.replace('La Robe Volée', 'Le garage de Tino : Embauché'), false);
  await ouvrirProjets(page);
  await relier.click();
  const fenetre = page.getByRole('dialog', { name: 'Relier à une autre vidéo' });
  const ordre = fenetre.getByRole('list', { name: 'Ordre des épisodes' }).getByRole('listitem');
  // Une seule autre vidéo possible : elle est déjà choisie, avec le plus ancien film en premier et leur nom commun.
  assert.match((await ordre.allInnerTexts()).join('|'), /Épisode 1\s+.*Viré\|Épisode 2\s+.*Embauché/s);
  assert.equal(await fenetre.getByLabel('Nom de la série').inputValue(), 'Le garage de Tino');
  await fenetre.getByRole('button', { name: 'Monter · Le garage de Tino : Embauché' }).click();
  await fenetre.getByRole('button', { name: 'Relier les vidéos' }).click();
  await fenetre.waitFor({ state: 'hidden' });
  await page.reload();
  await ouvrirProjets(page);
  const serie = page.getByRole('region', { name: 'Le garage de Tino', exact: true });
  assert.match((await serie.locator('[data-project]').allInnerTexts()).join('|'), /Épisode 1.*Embauché.*\|.*Épisode 2.*Viré/s);
  await bouton('Retirer de la série · Le garage de Tino : Viré').click();
  await serie.waitFor({ state: 'detached' });
  assert.equal(await projets.locator('[data-project]').count(), 2);
});
