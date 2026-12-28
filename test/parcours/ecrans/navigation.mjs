import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { nouveauProjet, ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm } from '../commun.mjs';

// La largeur par défaut dépend de l’écran : un essai qui la contrôle la choisit d’abord.
async function largeurRail(page, action) {
  const bouton = page.getByRole('button', { name: `${action} la barre latérale`, exact: true });
  if (await bouton.count()) await bouton.click();
}

test('consulter les étapes d’un import ne rouvre pas le brouillon en mémoire et ne relance rien', async (page) => {
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  await page.locator('#cTr').fill('Ce brouillon est différent');
  await page.locator('#cTr').blur();
  await page.locator('nav [data-film]').waitFor();
  await importFilm(page, film);
  const steps = page.getByRole('list', { name: 'Étapes du film' });
  const modal = page.locator('dialog[open]');
  // La source a sa page : le film importé montre son scénario, jamais le brouillon ouvert avant lui.
  await steps.getByRole('button', { name: /Source/ }).click();
  await page.getByRole('heading', { level: 2, name: 'Scénario importé' }).waitFor();
  assert.equal(await modal.count(), 0);
  const contenu = page.locator('#main');
  assert.match(await contenu.innerText(), /Maëlle veut sa robe/);
  // Les scènes se lisent dans Histoire : la source dit d’où vient le film et qui y joue.
  assert.equal(await contenu.getByRole('region', { name: 'Personnages' }).getByRole('listitem').count(), 2);
  assert.equal(await contenu.getByRole('region', { name: 'Scènes' }).count(), 0);
  assert.doesNotMatch(await contenu.innerText(), /Ce brouillon est différent/);
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Source/);
  await page.getByRole('button', { name: /^Retour aux / }).click();
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Visuels/);
  // L’histoire est une page : le bandeau la montre comme étape ouverte, et tout s’y lit sans autre onglet.
  await steps.getByRole('button', { name: /Histoire/ }).click();
  const histoire = page.getByRole('region', { name: 'Ton histoire, scène par scène' });
  await histoire.waitFor();
  assert.equal(await modal.count(), 0);
  assert.doesNotMatch(await contenu.innerText(), /Ce brouillon est différent/);
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Histoire/);
  assert.equal(await page.getByRole('navigation', { name: 'Onglets : Histoire' }).getByRole('button').count(), 0);
  assert.equal(await histoire.getByRole('list', { name: 'Scènes de l’histoire' }).getByRole('article').count(), 3);
  assert.match(await histoire.innerText(), /Maëlle/);
  // Choisir un personnage ne laisse que ce qu’il dit, « Tout le monde » rend le film.
  const quiParle = histoire.getByRole('group', { name: 'Qui parle' });
  const dites = histoire.locator('ol blockquote');
  const toutes = await dites.count();
  await quiParle.getByRole('button', { name: /^Maëlle/ }).click();
  assert.ok((await dites.count()) < toutes);
  for (const texte of await dites.allInnerTexts()) assert.match(texte, /^\s*Maëlle/);
  await quiParle.getByRole('button', { name: /^Tout le monde/ }).click();
  assert.equal(await dites.count(), toutes);
  await page.getByRole('button', { name: /^Retour aux / }).click();
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Visuels/);
  assert.equal(await page.locator('nav [data-film]').count(), 2);
});

test('le titre et les étapes restent visibles quand le film défile, sans masquer la scène choisie', async (page) => {
  await importFilm(page, film);
  // Aller au film comme « Revoir » ou une ancre : la page défile sous le bandeau.
  await page.evaluate(() => document.getElementById('tFilm').scrollIntoView({ block: 'start' }));
  assert.ok((await page.evaluate(() => window.scrollY)) > 0, 'la page doit avoir défilé');
  const band = await page.locator('main > header').boundingBox();
  assert.equal(Math.round(band.y), 0);
  const bottom = band.y + band.height;
  assert.match(await page.getByRole('list', { name: 'Étapes du film' }).locator('[aria-current=step]').innerText(), /Visuels/);
  assert.ok(await page.getByRole('heading', { level: 1, name: 'La Robe Volée' }).isVisible());
  for (const target of ['#tFilm', '#detail']) {
    const box = await page.locator(target).boundingBox();
    assert.ok(box.y >= bottom, `${target} commence à ${box.y}, sous le bandeau qui finit à ${bottom}`);
  }
});

test('la progression d’un film ne fait pas croire qu’un autre brouillon a déjà été produit', async (page) => {
  await importFilm(page, film);
  const steps = page.getByRole('list', { name: 'Étapes du film' });
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Visuels/);
  await nouveauProjet(page);
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Source/);
  assert.equal(await steps.getByRole('button', { name: /Montage/ }).count(), 0);
  assert.equal(await steps.locator('svg').count(), 0);
});

test('le rail garde les films récents sur toutes les pages et ouvre un nouveau projet', async (page) => {
  // La file de production n’existe que dans son film : ailleurs, seul le rail dit où il en est et y ramène.
  const rail = page.getByRole('navigation', { name: 'Navigation principale' });
  const films = rail.getByRole('list', { name: 'Productions' });
  assert.equal(await films.count(), 0);
  await importFilm(page, film);
  const carte = films.getByRole('button', { name: /^Ouvrir La Robe Volée · Production · 0 vidéo sur/ });
  await carte.waitFor();
  assert.equal(await carte.getAttribute('aria-current'), 'page');
  await rail.getByRole('button', { name: 'Radar TikTok', exact: true }).click();
  assert.equal(await carte.getAttribute('aria-current'), null);
  const bas = await rail.getByRole('button', { name: 'Comptes', exact: true }).boundingBox();
  const box = await carte.boundingBox();
  assert.ok(box.y + box.height <= bas.y, 'un film ne recouvre pas les commandes du bas');
  await carte.click();
  await page.locator('h1', { hasText: 'La Robe Volée' }).waitFor();
  // La création n’a qu’une porte, sur la page Projets : le rail y mène d’un clic, puis la garde allumée.
  assert.equal(await page.getByRole('button', { name: 'Nouveau projet', exact: true }).count(), 0);
  await nouveauProjet(page);
  await page.locator('h1', { hasText: 'Nouveau projet' }).waitFor();
  assert.equal(await rail.getByRole('button', { name: 'Projets', exact: true }).getAttribute('aria-current'), 'page');
  assert.equal(await page.evaluate(() => document.activeElement?.parentElement.id), 'departs');
  assert.equal(await films.getByRole('button').count(), 1);
});

test('la barre large écrit l’état des films, se réduit et garde ce choix au prochain lancement', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film.replace('La Robe Volée', 'Un autre film'));
  const rail = page.getByRole('navigation', { name: 'Navigation principale' });
  await largeurRail(page, 'Agrandir');
  // Réduit, le rail coupe le titre et ne montre qu’un symbole : large, le film se reconnaît sans survol.
  const carte = rail.getByRole('button', { name: /^Ouvrir La Robe Volée/ });
  assert.match(await carte.innerText(), /La Robe Volée\s+Production\s+0\/3/);
  assert.ok(await carte.getByText('La Robe Volée').evaluate((el) => el.scrollWidth <= el.clientWidth), 'le titre se lit en entier');
  const large = (await rail.boundingBox()).width;
  await rail.getByRole('button', { name: 'Réduire la barre latérale' }).press('Enter');
  assert.ok((await rail.boundingBox()).width < large);
  // Au clavier, le même bouton doit pouvoir rendre la barre aussitôt.
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Agrandir la barre latérale');
  await page.reload();
  await rail.getByRole('button', { name: 'Agrandir la barre latérale' }).waitFor();
});

test('le titre du bandeau nomme le film sans être une commande : on en change dans la barre', async (page) => {
  // Trois accès aux mêmes films faisaient hésiter : la barre et son panneau suffisent.
  await importFilm(page, film);
  await importFilm(page, film.replace('La Robe Volée', 'Un autre film'));
  const titre = page.locator('h1');
  assert.equal(await titre.innerText(), 'Un autre film');
  assert.equal(await titre.getByRole('button').count(), 0);
  await page
    .getByRole('navigation', { name: 'Navigation principale' })
    .getByRole('button', { name: /^Ouvrir La Robe Volée/ })
    .click();
  await page.getByRole('heading', { level: 1, name: 'La Robe Volée', exact: true }).waitFor();
  const projets = await ouvrirProjets(page);
  await projets.locator('[data-project]', { hasText: 'Un autre film' }).click();
  await page.getByRole('heading', { level: 1, name: 'Un autre film', exact: true }).waitFor();
  await projets.waitFor({ state: 'hidden' });
});

test('le rail nomme les commandes et laisse une ligne au film', async (page) => {
  // Le bandeau ne parle que du film : Radar, Comptes, Réglages et Debug vivent dans le rail, à toutes les pages.
  await importFilm(page, film);
  const rail = page.getByRole('navigation', { name: 'Navigation principale' });
  const header = page.locator('header');
  await largeurRail(page, 'Réduire');
  assert.equal((await rail.boundingBox()).width, 96);
  for (const [name, label] of [
    ['Projets', 'Projets'],
    ['Radar TikTok', 'Radar'],
    ['Studio de miniatures', 'Miniatures'],
    ['Mon TikTok', 'Mon TikTok'],
    ['Comptes', 'Comptes'],
    ['Réglages', 'Réglages'],
    ['Debug', 'Debug'],
  ]) {
    const button = rail.getByRole('button', { name, exact: true });
    assert.equal(await button.innerText(), label);
    assert.ok(
      await button.evaluate((el) => el.querySelector('svg').getBoundingClientRect().bottom < el.getBoundingClientRect().bottom - 16),
      label,
    );
    assert.equal(await header.getByRole('button', { name, exact: true }).count(), 0, name);
  }
  assert.equal(await header.getByRole('button', { name: /^Comptes/ }).count(), 0);
  // Le studio est une page : elle s’annonce dans la barre, et le film se retrouve en y revenant.
  const studio = rail.getByRole('button', { name: 'Studio de miniatures', exact: true });
  await studio.press('Enter');
  await page.getByLabel('Titre sur l’image').waitFor();
  assert.equal(await studio.getAttribute('aria-current'), 'page');
  assert.equal(await rail.locator('[aria-current=page]').count(), 1);
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await header.getByRole('list', { name: 'Étapes du film' }).waitFor();
  assert.match(await header.locator('h1').innerText(), /La Robe Volée/);
  const picker = rail.getByRole('button', { name: 'Projets', exact: true });
  assert.equal(await picker.evaluate((el) => el.ariaDescribedByElements[0].textContent), 'À toi de jouer · 1');
  // Trois niveaux, un par ligne : le film, ses étapes, les parties de l’étape ouverte.
  const lignes = [header.locator('h1'), header.getByRole('list', { name: 'Étapes du film' }), header.getByRole('navigation')];
  const boites = await Promise.all(lignes.map((ligne) => ligne.boundingBox()));
  for (const i of [1, 2]) assert.ok(boites[i].y >= boites[i - 1].y + boites[i - 1].height, `la ligne ${i + 1} est sous la précédente`);
  const projets = await ouvrirProjets(page);
  assert.ok((await projets.boundingBox()).x >= 96, 'les projets restent accessibles sans masquer le rail');
  // La barre montre la page ouverte : le titre reste pour un lecteur d’écran, sans bandeau à l’écran.
  assert.equal(await rail.locator('[aria-current=page]').innerText(), 'Projets');
  assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), 'Projets');
  assert.equal((await header.boundingBox())?.height ?? 0, 0);
  await rail.getByRole('button', { name: 'Réglages', exact: true }).click();
  assert.equal(await rail.getByRole('button', { name: 'Réglages', exact: true }).getAttribute('aria-current'), 'page');
  const sections = page.getByRole('navigation', { name: 'Rubriques des réglages' });
  for (const [name, id] of [
    ['Sauvegarde', 'tStudioCopy'],
    ['Dossier des films', 'tOut'],
    ['Vidéos', 'tRun'],
    ['Niveau d’écriture', 'tLevel'],
    ['Écriture', 'tWriters'],
    ['Comptes', 'tAcp'],
    ['Debug', 'tLog'],
  ]) {
    const menu = id === 'tAcp' || id === 'tLog' ? rail : sections;
    await menu.getByRole('button', { name, exact: true }).press('Enter');
    await page.locator('#' + id).waitFor();
    assert.equal(
      (await menu.locator('[aria-current=page]').getAttribute('aria-label')) ?? (await menu.locator('[aria-current=page]').innerText()),
      name,
    );
    assert.equal(await rail.locator('[aria-current=page]').innerText(), { tAcp: 'Comptes', tLog: 'Debug' }[id] ?? 'Réglages');
    // Seul un débordement en largeur est un défaut. Sans barre visible, le contenu est plus étroit de la place qu’elle réserve.
    const debord = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(debord <= 0, `${name} déborde de ${debord} px`);
    // Une page étroite et centrée laissait deux bandes vides : chacune part de la marge gauche.
    const marges = await page.locator('#main').evaluate((main) => {
      const zone = main.getBoundingClientRect();
      const blocs = [...main.querySelectorAll('section, nav')].map((el) => el.getBoundingClientRect()).filter((b) => b.width);
      return [Math.min(...blocs.map((b) => b.left)) - zone.left, zone.right - Math.max(...blocs.map((b) => b.right))].map(Math.round);
    });
    assert.equal(marges[0], 20, `${name} part de la marge gauche`);
    // Dans Réglages, un bloc suit son contenu : à pleine largeur, le bouton partait loin de son texte.
    if (menu === rail) assert.equal(marges[1], 20, `${name} prend toute la largeur`);
    else assert.ok(marges[1] >= 20, `${name} dépasse la marge droite`);
  }
  await rail.getByRole('button', { name: 'Radar TikTok', exact: true }).click();
  assert.equal(await rail.getByRole('button', { name: 'Radar TikTok', exact: true }).getAttribute('aria-current'), 'page');
  assert.equal(await rail.locator('[aria-current=page]').count(), 1);
});

test('un film publié garde son nom et le bandeau ouvre son dossier, sans chemin venu de la page', async (page, sortie, app) => {
  await importFilm(page, film);
  const ouvertures = () => app.evaluate(({ shell }) => shell.openPath.ouvertures);
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await page.getByRole('button', { name: /^Accéder au dossier/ }).click();
  await page
    .getByText(/pas encore de dossier/)
    .first()
    .waitFor();
  assert.deepEqual(await ouvertures(), []);
  const nom = await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const n of [1, 2, 3]) await window.seed('media', `${id}:video:${n}`, new Blob(['clip']));
    await window.seed('state', id, { jobs: {}, exported: 1 });
    return `La Robe Volée - ${id.slice(2, 14)}`;
  });
  await mkdir(resolve(sortie, 'Studio', nom), { recursive: true });
  await page.getByRole('button', { name: /^Accéder au dossier/ }).click();
  await page.waitForTimeout(300);
  assert.deepEqual(
    (await ouvertures()).map((o) => o.split(/[\\/]/).slice(-2)),
    [['Studio', nom]],
  );
  await page.reload();
  await ouvrirProjets(page);
  await bouton('Je l’ai publié sur TikTok').click();
  await page.getByText(/Publié sur TikTok le/).waitFor();
  assert.ok(await bouton('Renommer La Robe Volée').isDisabled());
  assert.match(await bouton('Renommer La Robe Volée').getAttribute('title'), /publié/);
  await page.reload();
  await ouvrirProjets(page);
  await bouton('Ce n’est pas publié').click();
  await bouton('Je l’ai publié sur TikTok').waitFor();
  assert.ok(await bouton('Renommer La Robe Volée').isEnabled());
});
