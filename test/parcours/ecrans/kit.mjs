import assert from 'node:assert/strict';
import { ouvrirProjets, verifierDiscretion } from '../../electron/lancement.mjs';
import { motifsKit } from '../../motifs-kit.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran, film, importFilm } from '../commun.mjs';

// Le Kit UI s'ouvre depuis Debug : un créateur n'en a pas l'usage dans la barre latérale.
async function lienKit(page) {
  await page.getByRole('button', { name: 'Debug', exact: true }).click();
  return page.getByRole('link', { name: 'ouvrir le Kit UI' });
}

test('un second studio ne peut écraser le film avec une copie périmée et reprend après fermeture', async (page) => {
  await importFilm(page, film);
  const [other] = await Promise.all([page.context().waitForEvent('page'), (await lienKit(page)).click()]);
  await other.waitForURL('studio://app/kit.html');
  // Un ancien contexte en cours de fermeture peut retenir brièvement le verrou.
  await other.evaluate(() => {
    void navigator.locks.request('clipclap', () => new Promise((ok) => setTimeout(ok, 500)));
  });
  await page.reload();
  await page.locator('nav [data-film]').first().waitFor({ state: 'attached', timeout: 3000 });
  // La seconde fenêtre partage la session sans recevoir le pont privilégié. Elle prend le verrou au rechargement.
  await other.evaluate(() => {
    void navigator.locks.request('clipclap', () => new Promise(() => {}));
  });
  await page.reload();
  assert.match(await page.getByRole('alert').innerText(), /autre fenêtre/);
  assert.equal(await page.locator('#departs').count(), 0);
  await other.close();
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#tChars').waitFor();
});

test('essayer les personnages du Kit UI dans une autre fenêtre préserve le brouillon du studio', async (page, _downloads, app) => {
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  await page.locator('#cTr').fill('Un train entre en gare.');
  const link = await lienKit(page);
  assert.equal(await link.count(), 1);
  const [kit] = await Promise.all([page.context().waitForEvent('page', { timeout: 5000 }), link.click()]);
  kit.setDefaultTimeout(5000);
  await kit.waitForURL(new URL('/kit.html', page.url()).href);
  assert.equal(await kit.evaluate(() => typeof window.studio), 'undefined');
  for (const screen of [page, kit]) {
    await screen.evaluate(() => document.fonts.ready);
    assert.ok(await screen.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), screen.url());
  }
  const toc = kit.getByRole('navigation', { name: 'Sommaire du Kit' });
  assert.equal(await toc.count(), 1);
  const subtitles = kit.getByRole('heading', { level: 3 });
  // Un fichier oublié dans l’assemblage contient encore les bons exemples, mais personne ne les voit.
  const titres = await subtitles.allTextContents();
  assert.deepEqual(
    motifsKit().filter((nom) => !titres.includes(nom)),
    [],
    'Motifs absents du Kit affiché',
  );
  assert.equal(await subtitles.filter({ hasText: 'Bibliothèque de personnages' }).count(), 1);
  assert.deepEqual(
    await subtitles.evaluateAll((titles) =>
      titles.filter((h) => !h.closest('section[aria-labelledby],section[aria-label]')).map((h) => h.textContent),
    ),
    [],
  );
  const links = toc.getByRole('link');
  assert.deepEqual(await links.allTextContents(), await kit.locator('main h2[id^=k]').allTextContents());
  await links.last().press('Enter');
  await kit.waitForFunction(() => document.activeElement === document.querySelector('main h2#kEdit'));
  assert.ok(await toc.evaluate((nav) => nav.getBoundingClientRect().top >= 0 && nav.getBoundingClientRect().bottom <= innerHeight));
  await links.first().press('Enter');
  await kit.waitForFunction(() => document.activeElement === document.getElementById('kAdapt'));
  const examples = kit.getByRole('region', { name: 'Adaptation' });
  const library = examples.getByRole('region', { name: 'Bibliothèque de personnages' });
  const selected = examples.getByRole('region', { name: 'Personnage choisi' });
  await library.getByRole('button', { name: 'Drama', exact: true }).click();
  assert.equal(await library.locator('button[aria-pressed] img').count(), 18);
  await library.getByRole('button', { name: 'Holographique', exact: true }).click();
  await examples.getByRole('checkbox', { name: 'Avec de l’humour' }).click();
  await library.getByRole('button', { name: 'Objets', exact: true }).click();
  assert.match(await selected.innerText(), /Holographique/);
  assert.equal(await library.locator('button[aria-pressed] img').count(), 4);
  await library.getByRole('searchbox').fill('recuperation');
  assert.equal(await library.locator('button[aria-pressed] img').count(), 1);
  await library.getByRole('button', { name: 'Robots de récupération', exact: true }).click();
  assert.match(await selected.locator('img').getAttribute('src'), /22-robots-recuperation\.jpg$/);
  assert.equal(await examples.getByRole('checkbox', { name: 'Avec de l’humour' }).getAttribute('aria-checked'), 'true');
  await library.getByRole('searchbox').fill('café');
  await library.getByRole('button', { name: 'Voir les 48 styles' }).click();
  assert.equal(await library.locator('button[aria-pressed] img').count(), 48);
  // La pastille dit le choix en toutes lettres : la bordure seule passait inaperçue.
  assert.equal(await library.locator('button[aria-pressed=true]:has(img)').innerText(), 'Choisi\nRobots de récupération');
  await verifierDiscretion(app, 2);
  await kit.close();
  // Le lien est dans Réglages : revenir au brouillon pour constater qu'il n'a pas bougé.
  await ouvrirProjets(page);
  await page.locator('[data-project]').first().click();
  assert.equal(await page.locator('#cTr').inputValue(), 'Un train entre en gare.');
  await allerEcran(page, 'Personnages');
  assert.equal(
    await page.locator('[aria-label="Styles de personnages"] button[aria-pressed=true]').innerText(),
    'Choisi\nFruits humanoïdes',
    'sans choix du créateur, la bibliothèque montre le style qui servira',
  );
  await allerEcran(page, 'Ton');
  assert.equal(await page.getByRole('checkbox', { name: 'Avec de l’humour' }).getAttribute('aria-checked'), 'false');
});
