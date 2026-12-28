import assert from 'node:assert/strict';
import { nouveauProjet, ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm, seedImages } from '../commun.mjs';

test('une vidéo déjà envoyée par la page Grok ne repart pas automatiquement après la migration', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('state', id, {
      imagesApproved: true,
      jobs: { 'vid:1': { st: 'run', sent: 123, request: { id: 'ancienne', tab: 42 } } },
    });
    window.attempts = [];
    window.simuler = (q) => {
      window.attempts.push(q);
      throw new Error('Envoi interdit');
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const discard = page.getByRole('region', { name: 'Avancement' }).getByText('Abandonner la demande de vidéo', { exact: true });
  await discard.waitFor();
  assert.equal(await page.getByRole('button', { name: /^Générer (les \d+ vidéos( restantes)?|la dernière vidéo|la vidéo)$/ }).count(), 0);
  await discard.click();
  await page.keyboard.press('Escape');
  await discard.click();
  assert.match(await page.getByRole('dialog').innerText(), /quota Grok[\s\S]*sans relancer/);
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer l’abandon' }).click();
  await page.getByRole('button', { name: /^Générer (les \d+ vidéos( restantes)?|la dernière vidéo|la vidéo)$/ }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.attempts), []);
});

test('les vidéos Grok attendent la validation des images et la voix reste testable', async (page) => {
  await importFilm(page, film);
  const generate = page.getByRole('button', { name: /^Générer (les \d+ vidéos( restantes)?|la dernière vidéo|la vidéo)$/ });
  const individual = page.locator('#detail').getByText('Générer', { exact: true });
  assert.equal(await individual.count(), 0);
  await seedImages(page);
  const validate = page.getByRole('button', { name: 'Valider les 3 images et la miniature' });
  await validate.waitFor();
  await page.getByText('Voir le storyboard').click();
  const board = page.getByRole('dialog', { name: 'Storyboard' });
  await board.getByText('Plan suivant').click();
  assert.match(await board.innerText(), /Je n.ai rien vu/);
  assert.equal(await board.getByRole('slider').inputValue(), '6');
  // Le son vient du scénario : il se lit, sans formulaire à remplir.
  assert.equal(await board.locator('input:not([type=range]), textarea').count(), 0);
  await board.getByText('Lire', { exact: true }).click();
  await page.waitForFunction(() => Number(document.querySelector('dialog[open] input[type=range]')?.value) > 6);
  await page.keyboard.press('Escape');
  await validate.waitFor();
  // La validation se fait dans l’étape Images, affichée en galerie d’office tant que les images attendent.
  assert.match(await page.getByRole('navigation', { name: 'Onglets : Visuels' }).locator('[aria-current=step]').innerText(), /Images/);
  assert.equal(await page.getByRole('button', { name: 'Galerie à valider' }).getAttribute('aria-pressed'), 'true');
  assert.equal(await generate.count(), 0);
  assert.equal(await individual.count(), 0);
  const pilot = page.getByRole('button', { name: 'Tester la scène 1' });
  assert.equal(await pilot.count(), 0);
  assert.equal(await page.getByRole('group', { name: 'Images du film' }).locator('img:visible').count(), 4);
  await page.getByRole('group', { name: 'Images du film' }).locator('img:visible').first().click();
  const zoom = page.getByRole('dialog');
  await zoom.getByRole('button', { name: 'Suivante' }).click();
  // Les quatre vignettes partagent le même média dédupliqué. Leur position doit rester distincte.
  assert.match(await zoom.innerText(), /2\/4/);
  await page.keyboard.press('Escape');
  await validate.click();
  assert.equal(await page.getByRole('dialog', { name: 'Vérifie les images' }).count(), 0);
  await generate.waitFor();
  // L’étape Animation montre d’abord le lot : l’essai de la voix, facultatif, attend dans son volet.
  assert.equal(await pilot.isVisible(), false);
  await page.getByText('Essayer une seule scène d’abord', { exact: true }).click();
  await pilot.waitFor();
  await generate.press('Enter');
  const batch = page.getByRole('dialog', { name: 'Confirmer le lot' });
  assert.match(await batch.innerText(), /3 générations sur Grok/);
  await page.keyboard.press('Escape');
  await batch.waitFor({ state: 'hidden' });
  assert.ok(await generate.evaluate((el) => document.activeElement === el));
  assert.equal(await individual.count(), 1);
  // Un seul moteur vidéo : plus de choix à afficher.
  assert.equal(await page.getByRole('group', { name: 'Moteur vidéo' }).count(), 0);
});

test('le prompt Higgsfield s’écrit d’après les images, reste affiché et survit à la réouverture sans lancer de vidéo', async (page) => {
  await importFilm(page, film);
  await page.locator('button[aria-label^="Scène 1,"]').click();
  const panneau = page.locator('#detail details', { hasText: 'Consigne vidéo' });
  await panneau.locator('summary').click();
  // Sans planche ni image, écrire consommerait l’abonnement pour un prompt aveugle.
  assert.ok(await panneau.getByRole('button', { name: 'Écrire la consigne' }).isDisabled());
  await seedImages(page);
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push({ agent: q.agent, images: q.images?.length });
      reply({ started: true, stream: true });
      reply({
        part: 'IMAGES:\n@Image1 = opening frame\n@Image2 = reference sheet\nVOICES: MAËLLE: voix adulte femme, timbre chaud, débit rapide\nTIMELINE:\n[0-6s] Close-up: "Ma robe ?! Qui a fait ça ?"\nSOUND: room.\nQUALITY: stable.',
      });
      reply({ done: true });
    };
  });
  // Les images reçues ouvrent la galerie à valider. La fiche de scène est dans l’autre affichage.
  await page.getByRole('button', { name: 'Par scène' }).click();
  await page.locator('button[aria-label^="Scène 1,"]').click();
  if (!(await panneau.evaluate((el) => el.open))) await panneau.locator('summary').click();
  await panneau.getByRole('button', { name: 'Écrire la consigne' }).click();
  // Le panneau ne se replie pas quand la réponse arrive : c’est le moment de la relire.
  const texte = panneau.getByRole('textbox', { name: 'Consigne vidéo de la scène 1' });
  await texte.waitFor();
  await panneau.getByRole('button', { name: 'Copier pour l’utiliser ailleurs' }).waitFor();
  const envois = await page.evaluate(() => window.envois);
  assert.equal(envois.length, 1);
  assert.equal(envois[0].images, 2);
  assert.notEqual(envois[0].agent, 'grok');
  await texte.fill((await texte.inputValue()).replace('Close-up', 'Slow close-up'));
  await panneau.getByRole('button', { name: 'Enregistrer mes retouches' }).click();
  await panneau.getByRole('button', { name: 'Copier pour l’utiliser ailleurs' }).waitFor();
  // Quitter le film avant de le rouvrir : ses écrans ne reviennent qu’une fois relus. Sans ce détour, l’ancien écran
  // reste cliquable pendant la relecture, et l’image remplacée plus bas serait refusée.
  await nouveauProjet(page);
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('button', { name: 'Par scène' }).click();
  await page.locator('button[aria-label^="Scène 1,"]').click();
  if (!(await panneau.evaluate((el) => el.open))) await panneau.locator('summary').click();
  assert.match(await texte.inputValue(), /Slow close-up/);
  // Réécrire effacerait la retouche : le Studio demande d’abord.
  await panneau.getByRole('button', { name: 'Réécrire' }).click();
  await panneau.getByRole('button', { name: 'Garder mon texte' }).click();
  assert.equal((await page.evaluate(() => window.envois)).length, 1);
  // Une image remplacée périme le texte. Le garder vaut accord : sinon la vidéo resterait bloquée ou la retouche serait perdue.
  await page.locator('#detail input[accept="image/*"]').setInputFiles('src/public/icon48.png');
  // Les images suivantes partent de celle-ci : le fichier n’entre dans le film qu’après accord.
  await page.getByRole('dialog', { name: 'Remplacer cette image' }).getByRole('button', { name: 'Remplacer l’image' }).click();
  await panneau.getByText('! À réécrire').waitFor();
  await panneau.getByRole('button', { name: 'Réécrire' }).click();
  await panneau.getByRole('button', { name: 'Garder mon texte' }).click();
  await panneau.getByText('✓ Prête').waitFor();
  assert.match(await texte.inputValue(), /Slow close-up/);
  assert.equal((await page.evaluate(() => window.envois)).length, 1);
});

test('avec Happy Wan, le lot écrit les prompts, puis affiche un prix total avant de partir', async (page, _downloads, app) => {
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.ordres = [];
    const { ipc } = w.webContents;
    ipc.handle('studio:higgsfield:estimer', (_e, secondes, _modele, definition) => ({
      usd: (secondes * (definition === '480p' ? 5 : 10)) / 100,
    }));
    ipc.handle('studio:travaux:lancer', (_e, ordre) => void w.ordres.push(ordre));
  });
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
  await page.getByRole('group', { name: 'Moteur des prochaines vidéos' }).getByRole('button', { name: 'Happy Wan' }).click();
  // Le créateur teste en 480p pour payer moins : le prix et la commande doivent suivre.
  await page.getByRole('group', { name: 'Définition d’Happy Wan' }).getByRole('button', { name: '480p' }).click();
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(() => {
    const repliques = ['Ma robe ?! Qui a fait ça ?', "Je n'ai rien vu.", "C'était toi. Depuis le début."];
    window.envois = [];
    window.simuler = (q, reply) => {
      if (q.check) return reply({ done: true });
      window.envois.push(q.agent);
      const n = window.envois.length - 1;
      const images = q.images.map((_, i) => `@Image${i + 1} = reference`).join('\n');
      reply({ started: true, stream: true });
      reply({
        part: `IMAGES:\n${images}\nVOICES: ${n === 1 ? 'voix adulte femme, timbre aigu' : 'voix adulte femme, timbre chaud, débit rapide'}\nTIMELINE:\n[0-${n === 2 ? 10 : 6}s] Close-up: "${repliques[n]}"\nSOUND: room.\nQUALITY: stable.`,
      });
      reply({ done: true });
    };
  });
  await page.getByRole('button', { name: 'Valider les 3 images et la miniature' }).click();
  // Sans prompt, l’essai d’une scène ne pourrait pas partir : il n’est pas proposé.
  const preparer = page.getByRole('button', { name: 'Préparer les 3 vidéos' });
  await preparer.waitFor();
  assert.equal(await page.getByText('Essayer une seule scène d’abord').count(), 0);
  // Un seul geste écrit les prompts puis demande l’accord sur le prix. Le deuxième bouton serait une étape technique de plus.
  await preparer.click();
  const prix = page.getByRole('dialog', { name: 'Confirmer le prix' });
  await prix.getByText('3 vidéos Happy Wan · 22 s · 480p').waitFor();
  assert.equal((await page.evaluate(() => window.envois)).length, 3);
  assert.equal(await page.getByRole('dialog', { name: 'Confirmer le lot' }).count(), 0, 'une seule confirmation à lire');
  // Fermer sans payer ne lance rien.
  await prix.getByRole('button', { name: /^Payer 1,10/ }).waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await win.evaluate((w) => w.ordres), []);
  await page.getByRole('button', { name: 'Voir le prix des 3 vidéos', exact: true }).click();
  // Les images de seedImages sont des canevas horizontaux. Le contrôle ne rappelle pas le rédacteur.
  await prix.getByText(/Scène 1 · l’image .*9:16/).waitFor();
  assert.ok(await prix.getByRole('button', { name: /^Payer/ }).isDisabled());
  await prix.getByRole('checkbox', { name: /J’ai vérifié/ }).check();
  assert.equal((await page.evaluate(() => window.envois)).length, 3);
  assert.deepEqual(await win.evaluate((w) => w.ordres), []);
  await prix.getByRole('button', { name: /^Payer 1,10/ }).click();
  await prix.waitFor({ state: 'hidden' });
  while (!(await win.evaluate((w) => w.ordres.length))) await page.waitForTimeout(20);
  const [{ action, prix: accepte }] = await win.evaluate((w) => w.ordres);
  assert.deepEqual(action, { etape: 3 });
  assert.deepEqual(accepte, { moteur: 'wan', definition: '480p', usd: { 'vid:1': 0.3, 'vid:2': 0.3, 'vid:3': 0.5 } });
});

test('avant de payer les vidéos, l’IA propose des répliques à la bonne longueur et rien ne change sans accord', async (page) => {
  await importFilm(page, film);
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = ({ text, images }, reply) => {
      window.envois.push(images.length);
      if (window.envois.length === 1) return reply({ error: 'Limite de ton abonnement atteinte.', code: 'quota' });
      const { a_ajuster } = JSON.parse(text.slice(text.lastIndexOf('\n{') + 1));
      const scenes = a_ajuster.map(({ n, mots, repliques }) => {
        const vise = Math.ceil(Number(mots.split(' à ')[0]) / repliques.length);
        return {
          n,
          repliques: repliques.map((r) => `${(r.match(/\([^)]*\)/g) ?? []).join(' ')} Écoute, ${'vraiment '.repeat(vise - 2)}voilà.`),
        };
      });
      reply({ part: JSON.stringify({ scenes }) });
      reply({ done: true });
    };
  });
  const alerte = page.getByRole('group', { name: 'Rythme des répliques' });
  assert.match(await alerte.innerText(), /trop (vite|lentement)\./);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-rythme.png' });
  await alerte.getByRole('button', { name: 'Voir la proposition' }).click();
  const dialog = page.getByRole('dialog', { name: 'Des répliques à la bonne longueur' });
  // Une IA en panne laisse le réglage à la main, déjà ouvert.
  await dialog.getByText(/Limite de ton abonnement/).waitFor();
  await dialog.getByRole('region', { name: 'Rythme de chaque scène' }).waitFor();
  await dialog.getByRole('button', { name: 'Réessayer' }).click();
  const premiere = dialog.locator('article').first();
  await premiere.getByText('Proposition', { exact: true }).waitFor();
  const n = /Scène (\d+)/.exec(await premiere.innerText())[1];
  assert.deepEqual(await page.evaluate(() => window.envois), [0, 0], 'aucune image ne part avec les répliques');
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-rythme-proposition.png' });
  await premiere.getByRole('button', { name: `Appliquer · Scène ${n}` }).click();
  await dialog
    .locator('article')
    .filter({ hasText: `Scène ${n} ·` })
    .waitFor({ state: 'hidden' });
  // Aucun texte de 30 mots ne tient en une seule réplique : la scène 3 reste au créateur, sans proposition douteuse.
  assert.match(await dialog.locator('article').filter({ hasText: 'Scène 3 ·' }).innerText(), /Pas de proposition sûre/);
  // Une réplique courte se corrige aussi à la main, depuis le détail.
  await dialog.getByText('Régler moi-même', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Corriger les répliques · Scène 2' }).press('Enter');
  const input = dialog.getByRole('textbox', { name: 'Réplique 1', exact: true });
  await input.fill('Jamais !');
  await dialog.getByText('1 mot à dire en 6 s environ', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Enregistrer les répliques' }).press('Enter');
  await input.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').first().click();
  await page.getByRole('button', { name: 'Voir tout le film' }).click();
  await page.getByRole('group', { name: 'Frise du film' }).getByText('Jamais !').waitFor();
});
