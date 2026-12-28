import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { ouvrirImport, ouvrirProjets } from '../../electron/lancement.mjs';
import { filmLong } from '../../fixtures/film-long.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm, ouvrirMiniature } from '../commun.mjs';

test('un film à une scène reste au singulier de l’import à la frise', async (page) => {
  await ouvrirImport(page);
  await page.locator('dialog input[type=file]').setInputFiles('test/fixtures/claude-decembre.html');
  const confirm = page.getByText('Importer ce scénario');
  await confirm.waitFor();
  assert.match(await page.locator('dialog[open]').innerText(), /1 scène, 6 s/);
  await confirm.click();
  await page.getByRole('button', { name: 'Voir tout le film' }).click();
  await page.locator('#tFilm').waitFor();
  assert.match(await page.locator('body').innerText(), /Importé : 1 scène, 1 personnage\b/);
  assert.match(await page.locator('#tFilm + span').innerText(), /1 scène · Durée prévue : 6 s/);
});

test('la frise et le détail suivent le clip reçu après réouverture, les scènes restantes gardent la durée prévue', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('media', id + ':video:1', new Blob(['clip']));
    await window.seed('state', id, { jobs: {}, exported: true, clipSeconds: { 'video:1': 4.25 } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#detail video').first().waitFor({ state: 'attached' });
  assert.match(await page.locator('#tFilm + span').innerText(), /3 scènes · Durée prévue : 22 s · Estimée : 20,25 s/);
  // Le dossier d’un export précédent reste sur disque mais lancer son script assemblerait un film incomplet.
  // Tant qu’une vidéo manque, l’export reste fermé et aucun écran ne propose ce script.
  assert.equal(await page.getByText(/montage\.(sh|bat)|montage manuel/).count(), 0);
  assert.equal(
    await page
      .getByRole('list', { name: 'Étapes du film' })
      .getByRole('button', { name: /Montage/ })
      .count(),
    0,
  );
  assert.equal(await page.locator('#tScene + span').innerText(), '4,25 s');
  assert.match(await page.locator('[aria-label="Scènes"] button').first().getAttribute('aria-label'), /Scène 1, 4,25 s/);
});

test('la durée et les deux états restent lisibles même pour la scène la plus courte', async (page) => {
  await importFilm(page, film);
  const scene = page.getByRole('group', { name: 'Scènes', exact: true }).getByRole('button').first();
  const image = await scene.getByText('Image', { exact: true }).boundingBox();
  const video = await scene.getByText('Vidéo', { exact: true }).boundingBox();
  const duration = await scene.getByText(/^6 s$/).boundingBox();
  assert.equal(image.y, video.y, 'les états se comparent sur la même ligne');
  assert.ok(duration.y + duration.height <= video.y, 'la durée reste au-dessus des états');
  const filmTitle = await page.locator('#tFilm').boundingBox();
  const preview = await page.getByRole('button', { name: 'Aperçu TikTok' }).boundingBox();
  assert.ok(preview.y <= filmTitle.y + filmTitle.height, 'un chemin long ne repousse pas l’aperçu à la ligne');
  assert.match(await page.locator('section[aria-labelledby=tFiles]').innerText(), /Téléchargements/);
});

test('sur un film long le choix depuis une tâche rend la scène visible dans la frise sans prendre le focus', async (page) => {
  await importFilm(page, filmLong(film));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const who of ['MAELLE', 'INES']) await window.seed('media', id + ':char:' + who, sheet);
    await window.seed('state', id, { jobs: { 'img:9': { st: 'err', err: 'Image non reçue.' } } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const strip = page.getByRole('group', { name: 'Frise du film' });
  assert.equal(await strip.getByRole('button').count(), 12);
  await page.getByRole('button', { name: 'Voir la scène · Image de départ, scène 9' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'thumb-img:9' || document.activeElement?.id === 'action-img:9');
  const shot = strip.getByRole('button', { pressed: true });
  assert.match(await shot.getAttribute('aria-label'), /^Scène 9,/);
  assert.match(await shot.getAttribute('aria-label'), /Image : échec/i);
  assert.ok(await shot.locator('.badge svg').count());
  await page.getByRole('button', { name: 'À régler (1)', exact: true }).press('Enter', { timeout: 3000 });
  assert.equal(await strip.getByRole('button').count(), 1);
  await shot.press('Home');
  assert.match(await shot.getAttribute('aria-label'), /^Scène 9,/);
  await page.getByRole('button', { name: 'Toutes (12)' }).click();
  assert.equal(await strip.getByRole('button').count(), 12);
  const retry = 'Réessayer l’image 9';
  assert.equal(await page.locator('[aria-label="À régler"]').getByRole('button', { name: retry }).count(), 1);
  assert.equal(await page.locator('#detail').getByRole('button', { name: 'Réessayer · Image de départ, scène 9' }).count(), 1);
  const group = page.getByRole('button', { name: 'Générer 12 images et la miniature' });
  const hint = await group.getAttribute('aria-describedby');
  assert.ok(hint);
  assert.match(await page.locator('#' + hint).innerText(), /scène 9/);
  const bounds = await strip.boundingBox(),
    box = await shot.boundingBox();
  assert.ok(box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width, 'la scène en panne doit être entièrement visible');
});

test('les actions restent dans leur carte et le menu de scène reste dans la fenêtre', async (page) => {
  await importFilm(page, film);
  await page.locator('#detail [aria-haspopup=menu]').first().click();
  const menu = await page.locator('#detail [role=menu]:visible').boundingBox();
  assert.ok(menu.x + menu.width <= (await page.evaluate(() => innerWidth)), 'le menu ne doit pas obliger à faire défiler la page de côté');
  await page.keyboard.press('Escape');
  const strip = page.getByRole('group', { name: 'Frise du film' });
  const first = strip.getByRole('button').first();
  await first.focus();
  await page.keyboard.press('End');
  assert.equal(await strip.getByRole('button').last().getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Tab');
  assert.ok(await strip.evaluate((el) => !el.contains(document.activeElement)));
  await page.keyboard.press('Shift+Tab');
  assert.ok(
    await strip
      .getByRole('button')
      .last()
      .evaluate((el) => el === document.activeElement),
  );
  assert.ok(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth), 'les trois scènes tiennent côte à côte');
  await ouvrirMiniature(page);
  const mini = page.locator('#job-mini');
  const edge = await mini.boundingBox();
  const dessiner = await mini.locator('#action-mini').boundingBox();
  assert.ok(dessiner.x + dessiner.width <= edge.x + edge.width, 'l’action de la miniature ne doit pas déborder du studio');
  assert.ok(dessiner.y + dessiner.height <= (await page.evaluate(() => innerHeight)), 'l’action principale se voit sans défiler');
});

test('une vidéo qui arrive sans pouvoir être copiée ne déplace ni la frise ni la scène choisie', async (page, downloads) => {
  // Une vidéo se reçoit pendant que le créateur vise une autre scène : le rappel de copie poussait la frise de 36 px sous sa souris.
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2'])
      await window.seed('media', id + ':' + key, await window.studioDemo.image(key));
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('navigation', { name: 'Onglets : Visuels' }).getByText('2/3', { exact: true }).waitFor();
  await page.getByRole('button', { name: /^Scène 1,/ }).click();
  const video = page.locator('#detail').getByRole('button', { name: /^Ajouter la vidéo, scène 1/ });
  await video.waitFor();
  const hauteurs = () =>
    page.evaluate(() =>
      ['[aria-label="Frise du film"]', '#detail'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY)),
    );
  const avant = await hauteurs();
  // Un fichier à la place du dossier de sortie : la copie échoue comme sur un disque refusé.
  await rm(downloads, { recursive: true });
  await writeFile(downloads, '');
  await video.evaluate(async (el) => {
    window.studioDemo.drop(el, await window.studioDemo.video(undefined, undefined, 0.5));
  });
  const etape = page.getByRole('region', { name: 'Étape en cours' });
  await etape.getByText('Copie à terminer', { exact: true }).waitFor();
  assert.deepEqual(await hauteurs(), avant);
});
