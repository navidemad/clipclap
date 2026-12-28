import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm, seedImages } from '../commun.mjs';

test('la file ouverte sur place ne montre que les étapes de son film', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film.replace('La Robe Volée', 'Un autre film'));
  const file = page.getByRole('region', { name: 'Avancement' });
  const deplier = file.getByRole('button', { name: 'Déplier la file' });
  await deplier.press('Enter');
  const etapes = file.getByRole('region', { name: 'Étapes récentes' });
  assert.match(await etapes.innerText(), /Scénario importé : Un autre film/);
  assert.doesNotMatch(await etapes.innerText(), /La Robe Volée/);
  // La file s’ouvre en place : aucune fenêtre ne recouvre le film, et le même bouton la replie.
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.keyboard.press('Enter');
  await etapes.waitFor({ state: 'hidden' });
  assert.equal(await deplier.evaluate((el) => document.activeElement === el), true);
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').filter({ hasText: 'La Robe Volée' }).click();
  await page.getByRole('heading', { level: 1, name: 'La Robe Volée' }).waitFor();
  await deplier.click();
  assert.match(await etapes.innerText(), /Scénario importé : La Robe Volée/);
  assert.doesNotMatch(await etapes.innerText(), /Un autre film/);
});

test('au montage, la file et le bandeau signalent une miniature en échec et mènent à son remède', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3']) await window.seed('media', id + ':' + key, blob);
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: { mini: { st: 'err', err: 'Image non reçue. Réessaie la miniature.' } } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
  // Au montage aussi, la file de production reste en bas avec la cause : rien n’attend sans être vu.
  const file = page.getByRole('region', { name: 'Avancement' });
  await file.getByLabel('À régler', { exact: true }).getByText('Miniature TikTok').waitFor();
  await file.getByRole('button', { name: 'Replier la file' }).click();
  const badge = page.locator('header').getByRole('button', { name: '1 tâche attend ton intervention · Voir la première', exact: true });
  assert.equal(await badge.innerText(), '1 à régler');
  // Même repliée, la file se rouvre depuis le bandeau et le focus arrive sur le premier remède.
  await badge.click();
  await page.waitForFunction(() => !!document.activeElement?.closest('[aria-label="À régler"]'));
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Réessayer|Voir/);
  // Même au montage, « Voir » ouvre le studio de miniatures : la seule place où la régler. En sortir rend le montage.
  await file.getByRole('button', { name: 'Voir · Miniature TikTok' }).click();
  await page.locator('#job-mini').waitFor();
  await page.getByRole('button', { name: 'Retour au montage' }).click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
});

test('une copie vidéo absente laisse la relance payante au second plan sans renvoyer de demande', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('state', id, {
      imagesApproved: true,
      jobs: { 'vid:1': { st: 'err', pendingResult: true, request: { id: 'initiale' }, sent: 123 } },
    });
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push(q);
      reply({ error: 'Copie locale indisponible.' });
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /Récupérer la vidéo/ })
    .click();
  await page.getByText(/Dernière recherche/).waitFor();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /^Chercher à nouveau/ })
    .waitFor();
  await page.getByRole('button', { name: 'Ajouter le fichier à la main' }).waitFor();
  const paid = page.getByRole('button', { name: /Nouvelle vidéo · 1 génération/ });
  assert.equal(await paid.isVisible(), false);
  await page.getByText('Refaire cette vidéo · 1 génération de plus').click();
  await paid.click();
  await page.getByRole('dialog', { name: 'Nouvelle génération' }).waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => window.envois), [{ agent: 'grok', collect: 'initiale' }]);
  // La file s’est ouverte seule sur la demande à récupérer : la replier marque ses erreurs comme lues.
  await page.getByRole('button', { name: /^Replier la file.*erreurs? non lues?/ }).click();
  await page.getByRole('button', { name: 'Déplier la file', exact: true }).click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /^Chercher à nouveau/ })
    .waitFor();
});

test('le menu ne peut pas faire perdre la demande en attente sur un clic ou sur Échap', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2']) await window.seed('media', id + ':' + key, sheet);
    await window.seed('state', id, {
      jobs: {
        'vid:2': {
          st: 'err',
          err: 'Vidéo non reçue après 15 min. Récupère le résultat sans nouvelle génération.',
          pendingResult: true,
          request: { id: 'initiale' },
        },
        'img:3': { st: 'err', err: 'Compte déconnecté.' },
      },
    });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const top = page.getByRole('region', { name: 'Avancement' });
  await top.getByText('Compte déconnecté.').waitFor({ timeout: 3000 });
  assert.equal(await page.getByRole('button', { name: /^Récupérer la vidéo/ }).count(), 1);
  assert.equal(await top.locator('button.bg-drama').count(), 1);
  const menu = page.getByRole('button', { name: 'Plus d’actions · Vidéo, scène 2' });
  assert.equal(await menu.count(), 1);
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.focus();
  await page.keyboard.press('Enter');
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  const items = page.getByRole('menuitem');
  const focused = (el) => el === document.activeElement;
  assert.ok(await items.first().evaluate(focused));
  await page.keyboard.press('ArrowUp');
  const upload = page.getByRole('menuitem', { name: 'Ajouter un fichier' });
  assert.ok(await upload.evaluate(focused));
  await page.keyboard.press('ArrowDown');
  assert.ok(await items.first().evaluate(focused));
  await page.keyboard.press('End');
  await page.waitForFunction(
    () => {
      const el = document.querySelector('#detail [role=menuitem]:focus');
      if (!el) return false;
      const { left, right, bottom } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint((left + right) / 2, bottom - 2));
    },
    undefined,
    { timeout: 2000 },
  );
  await page.keyboard.press('Escape');
  assert.ok(await menu.evaluate((el) => el === document.activeElement));
  await menu.click();
  const action = page.getByRole('menuitem', { name: /Abandonner la demande de vidéo/ });
  await action.click();
  const dialog = page.getByRole('dialog', { name: /Abandonner la demande/ });
  assert.ok(await dialog.isVisible(), 'le menu doit demander confirmation');
  assert.match(await dialog.innerText(), /Vidéo, scène 2/);
  await page.keyboard.press('Escape');
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /Récupérer la vidéo/ })
    .waitFor();
  await menu.click();
  await action.click();
  await dialog.getByRole('button', { name: 'Confirmer l’abandon' }).click();
  await page.getByText('Générer 1 image et la miniature', { exact: true }).first().waitFor();
});

test('une vidéo sans copie ne bloque plus les images après abandon explicite, sans achat automatique', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'mini']) await window.seed('media', id + ':' + key, blob);
    await window.seed('state', id, {
      jobs: { 'vid:2': { st: 'err', pendingResult: true, request: { id: 'initiale' }, sent: 123, collectionFailed: true } },
    });
    window.envois = [];
    window.simuler = (q) => window.envois.push(q);
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const top = page.getByRole('region', { name: 'Avancement' });
  const current = page.getByRole('group', { name: 'Frise du film' }).getByRole('button', { pressed: true });
  assert.match(await current.getAttribute('aria-label'), /introuvable/);
  const badge = current.locator('.badge').filter({ hasText: 'Vidéo' });
  assert.equal(await badge.evaluate((el) => getComputedStyle(el).whiteSpace), 'nowrap');
  assert.ok(await badge.evaluate((el) => el.getBoundingClientRect().right <= el.closest('button').getBoundingClientRect().right));
  const missing = top.getByText('Image de départ, scène 3', { exact: true });
  assert.equal(await missing.isVisible(), false);
  const choose = page.waitForEvent('filechooser');
  await page
    .locator('#detail')
    .getByRole('button', { name: /^Ajouter la vidéo, scène 2/ })
    .click();
  const picker = await choose;
  assert.equal(await picker.element().getAttribute('accept'), 'video/*');
  await picker.setFiles([]);
  assert.equal(await top.locator('details').evaluate((el) => el.open), false);
  await top.getByText(/Refaire cette vidéo/).click();
  await missing.waitFor();
  await top.getByText('Voir l’image à ajouter').click();
  await page.waitForFunction(() => document.activeElement?.id === 'thumb-img:3');
  assert.equal(await top.locator('details').evaluate((el) => el.open), true);
  const resume = top.getByRole('button', { name: 'Abandonner la demande de vidéo' });
  await resume.click();
  assert.match(await page.getByRole('dialog').innerText(), /À faire/);
  await page.keyboard.press('Escape');
  await top.getByText(/Chercher à nouveau/).waitFor();
  await resume.click();
  await page.getByRole('button', { name: 'Confirmer l’abandon' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'action-img:3');
  await page.getByRole('region', { name: 'Étape en cours' }).getByText('Générer 1 image', { exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.envois), []);
});
