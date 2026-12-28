import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ouvrirImport, ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm, seedImages } from '../commun.mjs';

test('la copie manuelle reste utilisable quand le presse-papiers est indisponible', async (page) => {
  await importFilm(page, film);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page
    .getByRole('button', { name: /Plus d’actions · Image de départ/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Copier la consigne' }).click();
  const zone = page.locator('#detail textarea[id^=prompt-]').first();
  await zone.waitFor();
  assert.ok(await zone.evaluate((el) => el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length));
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-copie.png' });
});

test('consulter la structure ne remplit pas le scénario et la reprise exige une planche du même nom', async (page) => {
  await ouvrirImport(page);
  await page.getByText('Voir un exemple de structure').click();
  assert.equal(await page.locator('#importText').inputValue(), '');
  assert.ok(await page.getByRole('button', { name: 'Analyser le texte' }).isDisabled());
  await page.keyboard.press('Escape');
  await importFilm(page, film);
  const reuse = page.getByText('Réutiliser les planches d’un autre film');
  assert.equal(await reuse.count(), 0);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    await window.seed('media', id + ':char:MAELLE', blob);
  });
  await importFilm(page, film);
  await reuse.click();
  const sources = page.getByLabel('Copier les planches manquantes depuis');
  assert.equal(await sources.locator('option').count(), 2);
  await sources.selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Copier les planches de même nom' }).click();
  await page.getByText('Tu pourras réutiliser ces planches', { exact: false }).waitFor();
  assert.equal(await reuse.count(), 0);
});

test('copier une planche qui retirerait une image du film demande l’accord', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  const premier = await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('media', id + ':char:MAELLE', await window.studioDemo.image('Maëlle'));
    return id;
  });
  await importFilm(page, film);
  await page.evaluate(async (premier) => {
    const second = (await window.studio.projets.cles('pkgs')).find((id) => id !== premier);
    await window.seed('media', second + ':scene:1', await window.studioDemo.image('Décor'));
  }, premier);
  // Changer de page puis rouvrir le film le plus récent relit ses médias. La page Projets, elle, n’a aucun film ouvert.
  await ouvrirProjets(page);
  await page.locator('nav [data-film]').first().click();
  await page.getByText('Réutiliser les planches d’un autre film').click();
  await page.getByLabel('Copier les planches manquantes depuis').selectOption({ index: 1 });
  const copier = page.getByRole('button', { name: 'Copier les planches de même nom' });
  const accord = page.getByRole('dialog', { name: 'Ajouter la planche' });
  const planche = () =>
    page.evaluate(async () => (await window.studio.projets.cles('media')).filter((cle) => cle.endsWith(':char:MAELLE')).length);
  await copier.click();
  assert.match(await accord.innerText(), /perdra l’image de la scène 1, faite sans cette planche/);
  assert.doesNotMatch(await accord.innerText(), /actuelle/);
  await accord.getByRole('button', { name: 'Annuler' }).click();
  await accord.waitFor({ state: 'hidden' });
  assert.equal(await planche(), 1);
  await copier.click();
  await accord.getByRole('button', { name: 'Ajouter la planche' }).click();
  await page.getByText('Tu pourras réutiliser ces planches', { exact: false }).waitFor();
  assert.equal(await planche(), 2);
});

test('remplacer une planche sur un film fini annonce ce qu’il perd, puis l’ancienne se reprend dans les prises', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3', 'mini'])
      await window.seed('media', id + ':' + key, await window.studioDemo.image(key));
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: {} });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
  await page.getByRole('button', { name: /3 Visuels/ }).click();
  await page.getByRole('button', { name: /^Inès/ }).click();
  const fiche = page.getByRole('region', { name: 'Visuel choisi' });
  const grand = fiche.locator('button[id^="thumb-"] img');
  const avant = await grand.evaluate((img) => img.src);
  const deposer = () =>
    fiche.locator('input[type=file]').evaluate(async (input) => {
      const data = new DataTransfer();
      data.items.add(await window.studioDemo.image('Nouvelle Inès', '#259984'));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await deposer();
  const accord = page.getByRole('dialog', { name: 'Remplacer cette image' });
  assert.match(await accord.innerText(), /les vidéos des scènes 2 et 3 et la miniature/);
  // Refuser ne touche à rien : le film garde sa planche et toutes ses vidéos.
  await page.keyboard.press('Escape');
  await accord.waitFor({ state: 'hidden' });
  assert.equal(await grand.evaluate((img) => img.src), avant);
  await page.getByRole('button', { name: 'Retour au montage' }).waitFor();
  await deposer();
  await accord.getByRole('button', { name: 'Remplacer l’image' }).click();
  await accord.waitFor({ state: 'hidden' });
  const onglets = page.getByRole('navigation', { name: 'Onglets : Visuels' });
  await onglets.getByRole('button', { name: /Planches/ }).waitFor();
  const prises = await page.evaluate(async () =>
    (await window.studio.projets.cles('media')).filter((cle) => cle.includes(':take:')).map((cle) => cle.split(':').slice(3).join(':')),
  );
  assert.deepEqual(prises.sort(), ['char:INES', 'mini', 'scene:2', 'scene:3', 'video:2', 'video:3']);
  // Le film repasse en production. C’est là qu’on regrette : l’ancienne planche doit se reprendre sans attendre la suite.
  await page
    .getByRole('navigation', { name: 'Onglets : Visuels' })
    .getByRole('button', { name: /Planches/ })
    .click();
  await page.getByRole('button', { name: /^Voir les prises.* · Planche d’Inès$/ }).click();
  await page.getByRole('button', { name: 'Retenir cette prise' }).click();
  await page.waitForFunction((url) => document.querySelector('[id="thumb-char:INES"] img')?.src === url, avant);
});

test('dans la galerie, le menu d’une image reste lisible en entier à côté du rail et au-dessus de la file', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  const galerie = page.getByRole('group', { name: 'Images du film' });
  const bouton = galerie.getByRole('button', { name: /^Plus d’actions/ }).first();
  // La première colonne touche le rail et le menu est plus large qu’elle : coupé, il cache le début de ses actions.
  const coupees = () =>
    page.getByRole('menuitem').evaluateAll((items) =>
      items
        .filter((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          const x = (left + right) / 2;
          const y = (top + bottom) / 2;
          // Le milieu de chaque bord : les coins arrondis ne reçoivent pas le clic.
          const bords = [
            [left + 2, y],
            [right - 2, y],
            [x, top + 2],
            [x, bottom - 2],
          ];
          return bords.some((bord) => !el.contains(document.elementFromPoint(...bord)));
        })
        .map((el) => el.textContent.trim()),
    );
  await bouton.click();
  assert.ok((await page.getByRole('menuitem').count()) >= 2);
  assert.deepEqual(await coupees(), []);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-menu-rail.png' });
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('menuitem').count(), 0);
  // Bouton amené juste au-dessus de la file, collée en bas : le menu s’ouvre là où il reste de la place.
  await bouton.evaluate((el) => {
    document.querySelector('main').style.paddingTop = '100vh';
    const file = document.querySelector('section[aria-label="Avancement"]').getBoundingClientRect().top;
    window.scrollBy(0, el.getBoundingClientRect().bottom - file + 8);
  });
  await bouton.click();
  assert.deepEqual(await coupees(), []);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-menu-file.png' });
});

test('les images à valider défilent sur une ligne, et l’accord reste visible en bas sans couvrir la file', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  const galerie = page.getByRole('group', { name: 'Images du film' });
  const accord = page.getByRole('button', { name: 'Valider les 3 images et la miniature' });
  // En haut puis en bas de la page : le créateur valide sans chercher le bouton, et lit toujours la file de production.
  for (const y of [0, 1e6]) {
    await page.evaluate((haut) => window.scrollTo(0, haut), y);
    const [bouton, file, bas] = [
      await accord.boundingBox(),
      await page.locator('section[aria-label="Avancement"]').boundingBox(),
      await page.evaluate(() => innerHeight),
    ];
    assert.ok(bouton.y >= 0 && bouton.y + bouton.height <= file.y, 'le bouton reste entre les images et la file');
    assert.ok(file.y + file.height <= bas + 1);
  }
  // La fenêtre « Vérifie les images », fermée, porte la même galerie : seule celle de la page a des fiches.
  const defile = (minimum) =>
    page.waitForFunction((n) => document.querySelector('[aria-label="Images du film"]:has(article)').scrollLeft > n, minimum, {
      timeout: 5000,
    });
  const remettre = () => galerie.evaluate((el) => (el.scrollLeft = 0));
  // Une bande étroite assure que les quatre images dépassent, quel que soit l’écran de la machine.
  await galerie.evaluate((el) => (el.style.width = '700px'));
  const suivantes = page.getByRole('button', { name: 'Suivantes' });
  await suivantes.waitFor();
  assert.ok(await page.getByRole('button', { name: 'Précédentes' }).isDisabled());
  // Le repère suit ce qui est entier à l’écran, et le lecteur d’écran l’entend avec la bande.
  const repere = page.locator('p', { hasText: /^Images? \d.* sur 4, miniature comprise$/ });
  assert.match(await repere.innerText(), /^Images? 1 /);
  assert.equal(await galerie.getAttribute('aria-describedby'), await repere.getAttribute('id'));
  await galerie.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await page.locator('p', { hasText: /^Images? (\d à )?4 sur 4, miniature comprise$/ }).waitFor();
  await galerie.evaluate((el) => (el.scrollLeft = 0));
  await galerie.hover();
  await page.mouse.wheel(0, 200);
  await defile(100);
  await remettre();
  await suivantes.click();
  await defile(300);
  await remettre();
  await galerie.focus();
  await page.keyboard.press('ArrowRight');
  await defile(0);
});

test('Le Studio ne copie que l’image de la scène demandée, après le clic sur Télécharger', async (page, downloads) => {
  await importFilm(page, film);
  await page.locator('button[aria-label^="Scène 2,"]').click();
  const image = await readFile('src/public/icon128.png');
  await page.locator('#detail input[accept="image/*"]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: image });
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 2', { exact: true }).waitFor({ state: 'attached' });
  assert.deepEqual(await readdir(downloads), []);
  await page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 2' }).click();
  // Un menu encore en mouvement a déjà fait perdre ce clic sur GitHub (testStudio, app.mjs) : seul le fondu doit rester.
  assert.equal(await page.locator('[role=menu]:popover-open').evaluate((el) => getComputedStyle(el).transitionProperty), 'opacity');
  await page.getByRole('menuitem', { name: 'Télécharger' }).click();
  await page.getByText(/Image téléchargée.*02-scene-image.png/).waitFor();
  const images = (await readdir(downloads, { recursive: true })).filter((name) => name.endsWith('.png'));
  assert.equal(images.length, 1);
  assert.match(images[0], /02-scene-image\.png$/);
  assert.deepEqual(await readFile(resolve(downloads, images[0])), image);
});

test('comparer une variante conserve l’image validée tant que le créateur ne choisit pas le remplacement', async (page) => {
  await importFilm(page, film);
  const input = page.locator('#detail input[accept="image/*"]');
  await input.setInputFiles('src/public/icon128.png');
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  const thumb = page.locator('#detail img').first();
  const original = await thumb.getAttribute('src');
  const menu = page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 1' });
  const comparer = async () => {
    await menu.click();
    await page.getByRole('menuitem', { name: 'Comparer une variante' }).click();
  };
  await comparer();
  // Les visages se jugent en grand : une fenêtre, où les deux images et les boutons tiennent sans défiler.
  const modal = page.getByRole('dialog', { name: 'Comparer une variante · image de départ' });
  const [actuelle, garder] = [
    await modal.getByAltText('Scène actuelle').boundingBox(),
    await modal.getByRole('button', { name: 'Garder l’image actuelle' }).boundingBox(),
  ];
  assert.ok(actuelle.height > (await page.evaluate(() => innerHeight)) / 2);
  assert.ok(garder.y + garder.height <= (await page.evaluate(() => innerHeight)));
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('128 × 128 px', { exact: false }).waitFor();
  await modal.getByText('48 × 48 px', { exact: false }).waitFor();
  await modal.getByText('Garder l’image actuelle').click();
  assert.equal(await thumb.getAttribute('src'), original);
  assert.ok(await menu.evaluate((el) => document.activeElement === el), 'le focus revient au menu');
  // Échap garde aussi l’image actuelle, même avec une variante prête.
  await comparer();
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('48 × 48 px', { exact: false }).waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  assert.equal(await thumb.getAttribute('src'), original);
  // Depuis l’image ouverte en grand, Échap ne ferme que la comparaison.
  await thumb.click();
  const grande = page.getByRole('dialog', { name: 'Image de départ, scène 1', exact: true });
  await grande.getByRole('button', { name: 'Comparer une variante' }).click();
  await modal.waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  assert.ok(await grande.isVisible());
  await page.keyboard.press('Escape');
  await grande.waitFor({ state: 'hidden' });
  await comparer();
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('Utiliser la variante').click();
  await page.waitForFunction(() => document.querySelector('#detail img')?.naturalWidth === 48);
  assert.notEqual(await thumb.getAttribute('src'), original);
});
