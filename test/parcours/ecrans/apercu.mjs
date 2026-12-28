import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm } from '../commun.mjs';

test('la scène de l’aperçu survit à la fermeture mais ne passe pas dans un autre film', async (page) => {
  await importFilm(page, film);
  const preview = page.getByRole('button', { name: 'Aperçu TikTok', exact: true });
  await preview.click();
  await page.locator('[aria-label="Scènes du film"] button').last().click();
  const edit = page.getByText('Travailler sur la scène 3');
  await edit.click();
  await page.waitForFunction(() => document.querySelector('#detail')?.contains(document.activeElement));
  await preview.click();
  await edit.click();
  await importFilm(page, film.split('## SCÈNE 2')[0]);
  await preview.click();
  assert.match(await page.locator('dialog[open]').innerText(), /Travailler sur la scène 1/);
});

test('la lecture se poursuit entre deux clips consécutifs même si le premier lecteur est remplacé', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const n of [1, 2]) await window.seed('media', id + ':video:' + n, new Blob(['clip' + n]));
    window.played = [];
    HTMLMediaElement.prototype.play = function () {
      window.played.push(this.src);
      if (window.played.length === 1)
        return new Promise((_, reject) => {
          window.rejectPrevious = reject;
        });
      return Promise.resolve();
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#detail video').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Aperçu TikTok', exact: true }).click();
  const lecteur = page.locator('dialog[open]');
  await lecteur.getByRole('button', { name: 'Lire le film' }).click();
  await page.locator('dialog[open] video').dispatchEvent('ended');
  await page.getByText('Travailler sur la scène 2').waitFor();
  const distinct = await page.evaluate(() => new Set(window.played).size);
  await page.evaluate(async () => {
    window.rejectPrevious(new Error('interrompu'));
    await new Promise(requestAnimationFrame);
  });
  assert.equal(distinct, 2);
  await lecteur.getByRole('button', { name: 'Pause' }).click();
  await lecteur.getByRole('list', { name: 'Scènes du film' }).getByRole('button').first().click();
  assert.equal(await page.evaluate(() => window.played.length), 2);
});

test('avant toute génération, le storyboard suit les scènes et le titre provisoire reste modifiable sans créer de média', async (page) => {
  await importFilm(page, film);
  await page.getByRole('button', { name: 'Aperçu TikTok' }).click();
  const preview = page.getByRole('dialog', { name: 'Aperçu TikTok' });
  const phone = preview.locator('figure');
  assert.match(await phone.innerText(), /On découvre que la robe a disparu/);
  await preview.getByRole('list', { name: 'Scènes du film' }).getByRole('button').nth(1).click();
  assert.match(await phone.innerText(), /Le Témoin/);
  await preview.getByRole('button', { name: 'Voir la miniature' }).click();
  await page.getByLabel('Titre sur l’image').waitFor();
  assert.equal(await preview.isVisible(), false);
  await page.getByRole('group', { name: 'Miniature en grand' }).getByRole('img', { name: 'La Robe Volée' }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.studio.projets.cles('media')), []);
});

test('l’aperçu TikTok d’un film aux titres longs tient dans sa fenêtre, avec l’état de chaque scène', async (page) => {
  // Un titre long élargissait la liste : une barre de défilement apparaissait et l’état des scènes sortait de l’écran.
  await importFilm(page, await readFile('test/fixtures/pire-cas.md', 'utf8'));
  await page.getByRole('button', { name: 'Aperçu TikTok' }).click();
  const preview = page.getByRole('dialog', { name: 'Aperçu TikTok' });
  const etat = preview.getByRole('list', { name: 'Scènes du film' }).getByText('storyboard').first();
  await etat.waitFor();
  assert.ok(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth), 'aucun défilement horizontal');
  const [cadre, dernier] = [await preview.boundingBox(), await etat.boundingBox()];
  assert.ok(dernier.x + dernier.width <= cadre.x + cadre.width, 'l’état de la scène se lit en entier');
});
