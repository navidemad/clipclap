import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ouvrirImport, ouvrirProjets } from '../electron/lancement.mjs';

export const film = await readFile('test/fixtures/conforme.md', 'utf8');

/** Ouvre directement un écran de la création, comme un clic dans la suite d’écrans sous le titre. */
export const allerEcran = (page, nom) =>
  page.getByRole('list', { name: 'Écrans de la création' }).getByRole('button', { name: nom, exact: true }).click();

/** Attend qu’une condition lue dans la page soit vraie. `page.waitForFunction` rend la main sur une condition async, même fausse. */
export async function attendre(page, condition) {
  const fin = Date.now() + (process.env.CI ? 16000 : 7500);
  while (!(await page.evaluate(condition))) {
    assert.ok(Date.now() < fin, `Condition jamais remplie : ${condition}`);
    await page.waitForTimeout(50);
  }
}

/** Recharge la page comme au lancement suivant : l’app la laisse d’abord finir ses écritures, un rechargement seul les coupe. */
export async function relancer(page, app) {
  const win = await app.browserWindow(page);
  await win.evaluate(
    (w) =>
      new Promise((ok) => {
        w.webContents.ipc.handleOnce('studio:fermeture:prete', () => ok());
        w.webContents.send('studio:fermeture');
      }),
  );
  await page.reload();
}

export async function importFilm(page, text, expand = true) {
  await ouvrirImport(page);
  await page.locator('#importText').fill(text);
  await page.getByText('Analyser le texte').click();
  await page.getByText('Importer ce scénario').click();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Voir tout le film' })
    .or(page.getByRole('button', { name: 'Aperçu TikTok', exact: true }))
    .first()
    .waitFor();
  const tools = page.getByRole('button', { name: 'Voir tout le film' });
  if (!expand) return;
  if (await tools.isVisible()) await tools.click();
  await page.getByRole('button', { name: 'Aperçu TikTok', exact: true }).waitFor();
}

// La miniature se règle dans son studio, onglet de Visuels ouvert dès les planches.
export async function ouvrirMiniature(page) {
  await page
    .getByRole('navigation', { name: 'Onglets : Visuels' })
    .getByRole('button', { name: /^Miniature/ })
    .click();
  await page.locator('#job-mini').waitFor();
}

/** `validees` : sans elle, l’app relit aussitôt les images qui attendent la validation, avec la réponse simulée à ce moment-là. */
export async function seedImages(page, { validees = false } = {}) {
  await page.evaluate(async (validees) => {
    const [id] = await window.studio.projets.cles('pkgs');
    if (validees) await window.seed('state', id, { imagesApproved: true, jobs: {} });
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3', 'mini'])
      await window.seed('media', id + ':' + key, blob);
  }, validees);
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  // L’ancien écran reste cliquable pendant la relecture du film, qui choisit ensuite l’onglet. Sur une machine lente,
  // un clic donné avant serait annulé : attendre que l’étape Visuels compte les six images ajoutées, miniature comprise.
  await page.getByRole('list', { name: 'Étapes du film' }).getByText('6/6', { exact: true }).waitFor();
}
