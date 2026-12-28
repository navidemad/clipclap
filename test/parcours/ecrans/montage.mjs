import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm, seedImages } from '../commun.mjs';

test('au montage le titre se retrouve en entier et refaire une vidéo exige un accord', async (page) => {
  const title = 'La robe volée et le mystère des trois témoins qui avaient tout vu depuis leur fenêtre';
  await importFilm(page, film.replace('La Robe Volée', title));
  await seedImages(page, { validees: true });
  // Les deux IA ne trouvent rien : seules les mesures de l’app signalent des vidéos trop courtes et sans son.
  await page.evaluate(() => {
    window.relireImages = window.simuler = ({ text }, reply) => {
      const json = text.slice(text.lastIndexOf('\n{') + 1);
      const relus = json.includes('"a_relire"') ? JSON.parse(json).a_relire : undefined;
      const avis = relus?.map(({ cle }) => ({ cle, verdict: 'garder', raison: 'Fidèle.' }));
      reply({ part: JSON.stringify(avis ? { avis } : { alertes: [] }) });
      reply({ done: true });
    };
  });
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: {} });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
  const finish = page.getByRole('region', { name: 'À vérifier' });
  // L’IA contrôle seule : aucun bouton pour la lancer, aucune fenêtre pour contrôler à sa place.
  await finish.getByText('6 points à voir', { exact: true }).waitFor();
  assert.equal(await finish.getByText(/Contrôle qualité|Régler moi-même|Demander à l’IA/).count(), 0);
  assert.equal(await page.getByRole('switch', { name: 'Habillage TikTok' }).count(), 0);
  assert.equal(await page.locator('#tChars,[role=progressbar]').count(), 0);
  const player = page.getByRole('region', { name: 'Lecture du montage' });
  const play = player.getByRole('button', { name: 'Lire le film' });
  for (const action of [play, page.locator('#nextStep')]) {
    const rect = await action.boundingBox();
    assert.ok(rect.y >= 0 && rect.y + rect.height < (await page.evaluate(() => innerHeight)));
  }
  // Le film d’essai dure 1,5 s : sur une machine chargée, il finirait avant le clic sur Pause. En boucle, seule la pause l’arrête.
  await player.locator('video').evaluate((video) => {
    video.loop = true;
  });
  await play.click();
  await player.getByRole('button', { name: 'Pause' }).click();
  await play.waitFor();
  const progress = page.getByRole('list', { name: 'Étapes du film' });
  const onglets = page.getByRole('navigation', { name: /^Onglets/ });
  // Images validées : Visuels montre tout sur une page, ouverte sur la première image, sans autre onglet à parcourir.
  await progress.getByRole('button', { name: /3 Visuels/ }).click();
  const fiche = page.getByRole('region', { name: 'Visuel choisi' });
  assert.match(await fiche.innerText(), /Scène 1/);
  assert.equal(await onglets.getByRole('button').count(), 0);
  await page.getByRole('button', { name: /^Maëlle/ }).click();
  assert.match(await fiche.innerText(), /Maëlle/);
  await progress.getByRole('button', { name: /5 Montage/ }).click();
  await play.waitFor();
  await page.getByRole('button', { name: /terminée 4 Animation/ }).press('Enter');
  // Les actions de la vidéo sont des boutons. Celles de l’image, déjà validée, tiennent dans son menu.
  await page.locator('#detail').getByRole('button', { name: 'Refaire la vidéo' }).first().waitFor();
  assert.equal(await page.locator('#detail [aria-haspopup=menu]').count(), 1);
  const top = await page.locator('header.sticky').first().boundingBox();
  const detail = await page.locator('#detail').boundingBox();
  assert.ok(
    detail.y >= top.y + top.height && detail.y + detail.height <= (await page.evaluate(() => innerHeight)),
    'la scène reste entièrement visible sous le bandeau',
  );
  // On vient juger des vidéos : le lecteur prend presque toute la hauteur, sans passer sous la file.
  const lecteur = await page.locator('#detail video[id^=thumb-vid]').boundingBox();
  const file = await page.getByRole('region', { name: 'Avancement' }).boundingBox();
  assert.ok(lecteur.height > detail.height * 0.75 || lecteur.width > detail.width * 0.4, 'la vidéo est le plus grand élément de l’écran');
  assert.ok(lecteur.y + lecteur.height <= file.y, 'la file ne recouvre pas les commandes du lecteur');
  await page.getByRole('button', { name: 'Retour au montage' }).press('Enter');
  await play.waitFor();
  await page.locator('#nextStep').click();
  assert.match(await onglets.locator('[aria-current=step]').innerText(), /Export/);
  // La miniature se règle dans Visuels : l’export ne garde pas une carte qui renvoie ailleurs.
  assert.equal(await page.locator('#job-mini').count(), 0);
  await onglets.getByRole('button', { name: /Montage/ }).click();
  await finish.getByText('6 points à voir', { exact: true }).waitFor();
  const strip = page.getByRole('group', { name: 'Frise du film' });
  assert.ok(await strip.evaluate((el) => el.clientWidth >= el.scrollWidth), 'les trois vidéos tiennent sans défilement');
  const h1 = page.locator('h1');
  assert.match(await h1.innerText(), /fenêtre/);
  // Le bandeau garde une ligne pour laisser la place au film : un titre long se coupe, son infobulle le donne en entier.
  assert.equal(await h1.getAttribute('title'), title);
  assert.ok(await h1.evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)), 'le titre tient sur une ligne');
  // Atteindre le bas du calage ne doit pas faire perdre la scène de vue.
  await strip.getByRole('button', { name: /^Scène 1,/ }).press('Enter');
  await page.getByRole('button', { name: 'Régler les sous-titres' }).click();
  const inspector = page.locator('#detail');
  await inspector.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await inspector.getByText('Sous-titres · temps estimés').click();
  const save = inspector.getByRole('button', { name: 'Enregistrer les temps' });
  await inspector.getByRole('button', { name: 'Séparer les phrases' }).click();
  assert.equal(await inspector.getByRole('spinbutton').count(), 4);
  await save.click();
  await inspector.getByText('Sous-titres · temps enregistrés').waitFor();
  assert.equal(await inspector.getByRole('spinbutton').count(), 4);
  // Le texte cache un visage dans cette scène : elle monte seule, tout de suite dans le lecteur, sans perdre les temps en cours.
  const debut = inspector.getByRole('spinbutton').first();
  await debut.fill('0.25');
  const hauteur = () => player.locator('figure p[aria-live]').evaluate((el) => el.parentElement.style.bottom);
  await player.locator('video').evaluate((v) => {
    v.currentTime = 0.3;
  });
  await player.locator('figure p[aria-live]').waitFor({ state: 'attached' });
  const duFilm = await hauteur();
  const position = inspector.getByRole('group', { name: 'Position pour cette scène' });
  assert.equal(await position.getByRole('button', { pressed: true }).getAttribute('aria-label'), 'Comme le film (Standard)');
  await position.getByRole('button', { name: 'Centre' }).click();
  await page.getByText(/Position Standard, sauf scène 1/).waitFor();
  assert.ok(Number.parseFloat(await hauteur()) > Number.parseFloat(duFilm) + 10);
  assert.equal(await debut.inputValue(), '0.25', 'un temps pas encore enregistré reste');
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-position.png' });
  await save.scrollIntoViewIfNeeded();
  const scene = await player.locator('figure').boundingBox();
  const button = await save.boundingBox();
  assert.ok(scene.y >= 0 && scene.y + scene.height <= (await page.evaluate(() => innerHeight)), 'la scène reste visible');
  const frise = await page.getByRole('region', { name: 'Séquence du film' }).boundingBox();
  assert.ok(button.y >= 0 && button.y + button.height <= frise.y, 'le calage reste accessible au-dessus de la frise');
  // Une ligne par problème : celle de la scène 2 s’ouvre, si elle ne l’est pas déjà.
  const proposition = finish.getByRole('listitem').filter({ hasText: /Scène 2/ });
  const ligne = proposition.getByRole('heading').getByRole('button');
  if ((await ligne.getAttribute('aria-expanded')) === 'false') await ligne.click();
  // « Si je la refais, elle sera pareille ? » Ce qui change se lit avant le clic, même quand seule une mesure locale a parlé.
  assert.match(await proposition.innerText(), /Ce qui change · «/);
  await proposition.getByRole('button', { name: /^Refaire la scène 2/ }).click();
  const confirm = page.getByRole('dialog', { name: 'Nouvelle génération' });
  assert.match(await confirm.innerText(), /Vidéo, scène 2/);
  assert.match(await confirm.innerText(), /une génération de plus/);
  await page.keyboard.press('Escape');
  await confirm.waitFor({ state: 'hidden' });
});

test('un ancien film avec une musique s’ouvre sans la proposer et annuler ne change pas ses réglages', async (page) => {
  await importFilm(page, await readFile('test/fixtures/realisation.md', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const mix = { font: 12, marginV: 85, outline: 1, yellow: true, music: 'wav', volume: 40, duck: true, fade: true };
    await window.seed('media', id + ':music', new File(['piste'], 'piste.wav'));
    await window.seed('state', id, { jobs: {}, mix, musicTitle: 'piste.wav' });
  });
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('button', { name: 'Voir tout le film' }).click();
  const ouvrir = page.getByRole('button', { name: 'Sous-titres et coupe' });
  await ouvrir.click();
  const editeur = page.getByRole('region', { name: 'Sous-titres et coupe' });
  await editeur.getByRole('group', { name: 'Taille' }).waitFor();
  assert.equal(await editeur.locator('audio, input[type=file], input[type=range]').count(), 0);
  // Jaune et phrases entières n’existent plus : le film s’affiche en blanc, mot par mot.
  assert.equal(await editeur.getByText(/Jaune|Blanc|Phrase entière|Petit|Musique/).count(), 0);
  await editeur.getByRole('radio', { name: 'Maximum' }).press('Space');
  await editeur.getByText('Annuler').click();
  assert.ok(await ouvrir.evaluate((el) => el === document.activeElement), 'Annuler rend le focus au bouton');
  const mix = await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    return JSON.parse(await window.studio.projets.lire('state', id)).mix;
  });
  assert.deepEqual([mix.yellow, mix.font], [true, 12], 'regarder un ancien film ne réécrit pas ses réglages');
  assert.ok(await page.evaluate(async () => (await window.studio.projets.cles('media')).some((c) => c.endsWith(':music'))));
});

test('au montage, l’IA vérifie seule, une fois par fichier, et ne refait rien sans accord', async (page) => {
  await importFilm(page, film);
  await seedImages(page, { validees: true });
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  // `localiser` : le modèle d’écoute est injoignable, la réponse des deux IA est simulée.
  const simuler = () => {
    window.demandes = [];
    window.relireImages = window.simuler = ({ agent, text, images }, reply) => {
      window.demandes.push(agent);
      const json = text.slice(text.lastIndexOf('\n{') + 1);
      if (json.includes('"a_relire"')) {
        const { a_relire } = JSON.parse(json);
        const avis = a_relire.map(({ cle }) => ({ cle, verdict: 'garder', raison: 'Fidèle.' }));
        reply({ part: JSON.stringify({ avis }) });
      } else {
        window.vues = (window.vues ?? 0) + 1;
        reply({
          part: JSON.stringify({
            alertes:
              window.vues === 1 && images.length
                ? [{ vue: 7, detail: 'Deux badges sur la veste.', correction: 'Un seul badge sur la veste.' }]
                : [],
          }),
        });
      }
      reply({ done: true });
    };
  };
  await page.evaluate(simuler);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: {} });
  });
  const ouvrir = async () => {
    await ouvrirProjets(page);
    await page.locator('nav[aria-label=Projets] [data-project]').click();
  };
  await ouvrir();
  const zone = page.getByRole('region', { name: 'À vérifier' });
  const liste = zone.getByRole('list', { name: 'Propositions' });
  await liste.getByText(/Un seul badge sur la veste\./).waitFor();
  await zone.getByText('Vérification en cours').waitFor({ state: 'hidden' });
  const { length: demandes } = await page.evaluate(() => window.demandes);
  // Les clips d’essai n’ont pas de son : rien à écouter. Trois vidéos, puis les images en un seul groupe.
  assert.equal(demandes, 4);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-propositions.png' });
  await zone.getByRole('button', { name: /^Refaire la scène 1/ }).click();
  const accord = page.getByRole('dialog', { name: 'Nouvelle génération' });
  await accord.getByText(/Vidéo, scène 1/).waitFor();
  await page.keyboard.press('Escape');
  await accord.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => window.demandes.length), demandes, 'fermer la confirmation n’envoie rien');
  await zone.getByRole('button', { name: /^Garder tel quel · Scène 1/ }).click();
  await zone.getByRole('button', { name: /^Garder tel quel · Scène 1/ }).waitFor({ state: 'hidden' });
  // Après un redémarrage, ce qui est vérifié ou gardé ne se redemande pas.
  await page.reload();
  await ouvrir();
  await liste
    .getByText(/Scène 2/)
    .first()
    .waitFor();
  assert.equal(await zone.getByText(/Vérification/).count(), 0, 'tout est déjà vérifié : rien ne repart');
  // Une ligne par problème, une seule ouverte : la liste reste courte sans rien cacher.
  assert.equal(await liste.locator('h3 button[aria-expanded=true]').count(), 1);
  assert.ok((await liste.getByRole('listitem').count()) > 3);
  // Les images d’essai sont horizontales : l’app le mesure elle-même, sans l’avis de l’IA.
  // La scène 1 est à l’écran : la ligne de son image est déjà ouverte.
  await liste.getByRole('button', { name: /^Image de départ, scène 1/, expanded: true }).waitFor();
  await liste
    .getByText(/Image verticale 9:16/)
    .first()
    .waitFor();
  assert.equal(await zone.getByRole('button', { name: /^Garder tel quel · Scène 1/ }).count(), 0);
});
