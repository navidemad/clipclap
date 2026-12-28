import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran, attendre, film, relancer } from '../commun.mjs';

test('un brouillon rouvert revient à l’écran quitté, et revenir en arrière garde chaque choix', async (page, _downloads, app) => {
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await bouton('Partir d’une idée').click();
  await page.getByLabel('Ton idée de film').fill('Une patineuse vend ses patins');
  await bouton('Continuer').click();
  await bouton('Verre').click();
  await bouton('Continuer').click();
  await bouton('Suspense').click();
  await bouton('Continuer').click();
  await bouton('Stable').click();
  await bouton('Continuer').click();
  await bouton('90 à 110 s').click();
  await page.locator('nav [data-film]').waitFor();
  await relancer(page, app);
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').click();
  await page.getByRole('heading', { name: 'Choisis la durée' }).waitFor();
  assert.equal(await bouton('90 à 110 s').getAttribute('aria-pressed'), 'true');
  await allerEcran(page, 'Caméra');
  assert.equal(await bouton('Stable').getAttribute('aria-pressed'), 'true');
  await allerEcran(page, 'Ambiance');
  assert.equal(await bouton('Suspense').getAttribute('aria-pressed'), 'true');
  await allerEcran(page, 'Personnages');
  assert.match(await page.getByRole('region', { name: 'Personnage choisi' }).innerText(), /Verre/);
  await page
    .getByRole('list', { name: 'Étapes du film' })
    .getByRole('button', { name: /1 Source/ })
    .click();
  const depart = page.getByRole('navigation', { name: 'Onglets : Source' }).getByRole('button', { name: /Point de départ/ });
  await depart.click();
  // Regarder un autre point de départ n’efface pas l’idée.
  await bouton('Partir d’une transcription').click();
  await depart.click();
  await bouton('Partir d’une idée').click();
  assert.equal(await page.getByLabel('Ton idée de film').inputValue(), 'Une patineuse vend ses patins');
});

test('les 48 styles restent illustrés hors ligne et agrandir la planche ne valide pas le choix', async (page) => {
  await page.context().route('https://**', (route) => route.abort());
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  await page.locator('#cTr').fill('Un train entre en gare.');
  await allerEcran(page, 'Personnages');
  const library = page.getByRole('region', { name: 'Bibliothèque de personnages' });
  const thumbnails = library.locator('button[aria-pressed] img');
  // Toute la bibliothèque est là dès l’ouverture : une famille la resserre, « Tous » la rend entière.
  assert.equal(await thumbnails.count(), 48);
  await library.getByRole('button', { name: 'Animaux et créatures', exact: true }).press('Enter');
  assert.equal(await thumbnails.count(), 6);
  await library.getByRole('button', { name: 'Tous', exact: true }).click();
  assert.equal(await thumbnails.count(), 48);
  const files = await thumbnails.evaluateAll((images) =>
    Promise.all(
      images.map(async (image) => {
        image.loading = 'eager';
        await image.decode();
        return image.src;
      }),
    ),
  );
  assert.equal(new Set(files).size, 48);
  assert.ok(files.every((url) => url.startsWith(new URL('/personnages/', page.url()).href)));
  await library.getByRole('button', { name: 'Verre', exact: true }).click();
  const selected = page.getByRole('region', { name: 'Personnage choisi' });
  await library.getByRole('button', { name: 'Agrandir Dragons miniatures' }).click();
  const full = page.getByRole('dialog', { name: 'Dragons miniatures' });
  assert.match(await full.locator('img').getAttribute('src'), /28-dragons-miniatures\.jpg$/);
  // La fenêtre épouse la planche : une bande vide de chaque côté fait croire à une image manquante.
  await page.waitForFunction(() => document.querySelector('dialog[open] img')?.naturalWidth > 0);
  const marge = await full.evaluate((d) => d.clientWidth - d.querySelector('img').clientWidth);
  assert.ok(marge <= 60, `marge de ${marge} px autour de la planche`);
  // Un clic sur le contenu garde la fenêtre, un clic à côté la ferme : c’est le geste attendu partout.
  await full.locator('p').first().click();
  assert.ok(await full.isVisible());
  await page.mouse.click(20, 30);
  await full.waitFor({ state: 'hidden' });
  assert.match(await selected.innerText(), /Verre/);
  await library.getByRole('button', { name: 'Dragons miniatures', exact: true }).click();
  assert.match(await selected.innerText(), /Dragons miniatures/);
  await page.getByRole('button', { name: 'Décrire mon style' }).click();
  const free = page.getByRole('dialog', { name: 'Décris ton style' });
  await free.getByRole('textbox').fill('Flacon de parfum');
  await page.keyboard.press('Escape');
  assert.match(await selected.innerText(), /Dragons miniatures/);
  await page.getByRole('button', { name: 'Décrire mon style' }).click();
  assert.equal(await free.getByRole('textbox').inputValue(), '');
  await free.getByRole('textbox').fill('Flacon de parfum');
  await free.getByRole('button', { name: 'Utiliser ma description' }).click();
  assert.match(await selected.innerText(), /Flacon de parfum/);
  assert.equal(await library.locator('button[aria-pressed=true] img').count(), 0);
});

test('un film garde sa source et sa demande, et un nouveau projet attend le choix du concept après rechargement', async (page) => {
  const button = (name) => page.getByRole('button', { name });
  const concepts = await readFile('test/fixtures/concepts.md', 'utf8');
  const simulate = async (responses) =>
    page.evaluate((answers) => {
      window.simuler = ({ text, check }, reply) => {
        // Ouvrir Demande vérifie le compte : ce contrôle ne prend aucune réponse de l’IA.
        if (check) return reply({ done: true });
        window.lastRequest = text;
        reply({ part: answers.shift() });
        reply({ done: true });
      };
    }, responses);
  await simulate(['Le secret est révélé.', film, concepts]);
  await button('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Qui a caché la robe ?');
  await allerEcran(page, 'Personnages');
  await button(/^Verre$/).click();
  await allerEcran(page, 'Demande');
  await button(/Demander l.adaptation/).click();
  await button(/Valider l.adaptation/).click();
  await page.locator('#tChars').waitFor();
  // Le film garde le lien vers son brouillon : la page Source rend le texte et la demande de départ.
  await page
    .getByRole('list', { name: 'Étapes du film' })
    .getByRole('button', { name: /Source/ })
    .click();
  await page.getByRole('region', { name: 'Transcription' }).getByText('Qui a caché la robe ?').waitFor();
  assert.match(await page.getByRole('region', { name: 'Ta demande' }).innerText(), /Verre/);
  await ouvrirProjets(page);
  await page.getByRole('button', { name: 'Nouveau projet' }).first().click();
  await button('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Qui joue du piano la nuit ?');
  await allerEcran(page, 'Personnages');
  await button(/^Verre$/).click();
  await allerEcran(page, 'Ton');
  await page.getByRole('checkbox', { name: 'Avec de l’humour' }).click();
  await allerEcran(page, 'Demande');
  await button(/Réinventer le concept/).click();
  await button(/Demander trois concepts à/).click();
  await button(/Développer ce concept · 2/).waitFor();
  assert.doesNotMatch(await page.evaluate(() => window.lastRequest), /Le secret est révélé/);
  await page.reload();
  await simulate(['Le piano continue de jouer tout seul.']);
  await ouvrirProjets(page);
  await page.locator('nav [data-project]', { hasText: 'Choisis un concept' }).click();
  await button(/Développer ce concept · 2/).waitFor();
  assert.equal(await button(/Valider l.adaptation/).count(), 0);
  await button(/Développer ce concept · 2/).click();
  await button(/Valider l.adaptation/).waitFor();
  assert.match(await page.evaluate(() => window.lastRequest), /Je choisis le concept 2.*Le piano fantôme/);
  await ouvrirProjets(page);
  await button(/^La Robe Volée/).click();
  await page.locator('#tChars').waitFor();
});

test('à chaque écran de la création, la suite reste visible sans défilement et le clavier repart du titre', async (page) => {
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.getByRole('button', { name: 'Adapter une vidéo MP4' }).click();
  await page.getByRole('group', { name: 'Importer une vidéo locale' }).evaluate(async (zone) => {
    window.studioDemo.drop(zone, await window.studioDemo.video(undefined, undefined, 0.5));
  });
  const suite = page.getByRole('button', { name: 'Continuer', exact: true });
  await suite.and(page.locator(':enabled')).waitFor();
  const steps = page.getByRole('list', { name: 'Étapes du film' });
  await steps.getByRole('button', { name: /2 Histoire/ }).press('Enter');
  for (const titre of [
    'Choisis tes personnages',
    'Choisis l’ambiance',
    'Choisis la caméra',
    'Choisis la durée',
    'Choisis le ton',
    'Vérifie ta demande',
  ]) {
    await page.getByRole('heading', { name: titre, exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'tEcran', titre);
    const action = titre === 'Vérifie ta demande' ? page.locator('#askAdaptation') : suite;
    const box = await action.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= (await page.evaluate(() => innerHeight)), titre);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), titre);
    if (action === suite) await suite.press('Enter');
  }
  await steps.getByRole('button', { name: /1 Source|Source/ }).click();
  await page.locator('#sourcePanel video').waitFor();
});

test('au clavier, la description vient avant la bibliothèque et ses styles restent explorables sans être choisis', async (page) => {
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  await page.locator('#cTr').fill('Tu as vraiment joué tout ça ?');
  await allerEcran(page, 'Personnages');
  const current = () => page.locator(':focus');
  const describe = page.getByRole('button', { name: 'Décrire mon style' });
  for (let i = 0; i < 16 && !(await describe.evaluate((b) => b.matches(':focus'))); i++) await page.keyboard.press('Tab');
  assert.ok(await describe.evaluate((b) => b.matches(':focus')));
  const grid = page.getByRole('group', { name: 'Styles de personnages' });
  const choices = grid.locator('button[aria-pressed]');
  // La première vignette libre : les fruits, déjà choisis, sont juste avant.
  await choices.nth(1).focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await choices.nth(2).evaluate((b) => b.matches(':focus')));
  assert.equal(await choices.nth(2).getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await current().evaluate((b) => b.getAttribute('aria-label')?.startsWith('Agrandir')));
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.equal(await choices.nth(2).getAttribute('aria-pressed'), 'true');
});

test('l’ambiance et la caméra se retrouvent après réouverture, et les réglages d’un ancien brouillon se retirent', async (page) => {
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await bouton('Partir d’une idée').click();
  await page.getByLabel('Ton idée de film').fill('La patineuse et son juge');
  await allerEcran(page, 'Ambiance');
  await bouton('Nuit urbaine').click();
  await allerEcran(page, 'Caméra');
  await bouton('Dynamique').click();
  // Le rail apparaît dès la première sauvegarde. Attendre la dernière avant de réécrire le brouillon hors de l’app.
  await attendre(page, async () => {
    const cle = (await window.studio.projets.cles('state')).find((c) => /^draft:[^:]+$/.test(c));
    return cle && JSON.parse(await window.studio.projets.lire('state', cle)).regie?.camera === 'Dynamique';
  });
  // Un brouillon d’avant : son écran « Style » n’existe plus, ses rôles et sa précision n’ont plus d’écran.
  await page.evaluate(async () => {
    const cle = (await window.studio.projets.cles('state')).find((c) => /^draft:[^:]+$/.test(c));
    const d = JSON.parse(await window.studio.projets.lire('state', cle));
    const roles = [{ nom: 'Le juge', styleId: 'humains-comedie', accent: 'Québécois', debit: 'Posé' }];
    await window.seed('state', cle, { ...d, ecran: 'style', cible: 45, changes: 'Au café', regie: { ...d.regie, roles } });
  });
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').filter({ hasText: 'patineuse' }).click();
  await page.getByRole('heading', { name: 'Choisis l’ambiance' }).waitFor();
  assert.equal(await bouton('Nuit urbaine').getAttribute('aria-pressed'), 'true');
  await allerEcran(page, 'Durée');
  assert.equal(await bouton('45 s').getAttribute('aria-pressed'), 'true');
  await allerEcran(page, 'Demande');
  const demande = page.locator('main dl');
  assert.match(await demande.innerText(), /Le juge[\s\S]*Québécois[\s\S]*Au café/);
  await bouton('Retirer · Rôles à part').click();
  await bouton('Retirer · Rôles à part').waitFor({ state: 'detached' });
  assert.match(await demande.innerText(), /Au café/);
  // Retirer un rôle ne remet pas le style du film en automatique.
  assert.match(await demande.innerText(), /Nuit urbaine[\s\S]*Dynamique/);
});

test('une durée sur mesure dépasse toujours la minute et remplace les formats prédéfinis', async (page) => {
  await page.getByRole('button', { name: 'Partir d’une idée' }).click();
  await page.getByLabel('Ton idée de film').fill('Un duel sous la pluie');
  await allerEcran(page, 'Durée');
  const long = page.getByRole('button', { name: '90 à 110 s', exact: true });
  await long.click();
  const mesure = page.getByLabel('Sur mesure, en secondes');
  await mesure.fill('45');
  await page.getByText('Indique un nombre entier de 61 à 600 secondes.').waitFor();
  // Une saisie refusée ne change rien à ce qui partira.
  assert.equal(await long.getAttribute('aria-pressed'), 'true');
  await mesure.fill('72');
  await page
    .locator('[aria-label="Durée du film"] [aria-live]')
    .getByText(/scènes/)
    .waitFor();
  assert.equal(await long.getAttribute('aria-pressed'), 'false');
  await allerEcran(page, 'Demande');
  assert.match(await page.locator('main dl').innerText(), /72 s/);
  await allerEcran(page, 'Durée');
  assert.equal(await mesure.inputValue(), '72');
  await long.click();
  assert.equal(await long.getAttribute('aria-pressed'), 'true');
  assert.equal(await mesure.inputValue(), '');
});

test('le raccourci mène à la demande sans défaire un choix, et la façon choisie dans Source y est encore', async (page) => {
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await bouton('Partir d’une transcription').click();
  await page.locator('#cTr').fill('T’es viré, Tino ! Tu répares trop bien, mes clients ne reviennent plus !');
  await page.getByText('L’IA inventera le reste').waitFor();
  await bouton('Réinventer le concept').click();
  await bouton('Continuer').click();
  await bouton('Verre').click();
  await bouton('Garder les réglages conseillés').click();
  await page.getByRole('heading', { name: 'Vérifie ta demande' }).waitFor();
  assert.match(await page.locator('main dl').innerText(), /Verre[\s\S]*l’IA inventera le reste/);
  assert.equal(await bouton('Réinventer le concept').getAttribute('aria-pressed'), 'true');
  // La barre latérale et l’en-tête nomment la même étape. Réduite sous 1 440 px, comme sur la CI, la barre ne l’a plus que dans son nom lu.
  await page
    .locator('nav')
    .getByRole('button', { name: /^Ouvrir .* · Histoire · Demande$/ })
    .waitFor();
  assert.match(await page.getByRole('list', { name: 'Étapes du film' }).locator('[aria-current=step]').innerText(), /Histoire/);
  assert.match(await page.getByRole('navigation', { name: 'Onglets : Histoire' }).locator('[aria-current=step]').innerText(), /Demande/);
});

test('valider juste après une correction à la main envoie bien ce texte, et la version de l’IA reste après réouverture', async (page) => {
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await page.evaluate(
    (answers) => {
      window.demandes = [];
      window.simuler = (message, reply) => {
        if (message.check) return reply({ done: true });
        window.demandes.push(message.text);
        reply({ part: answers.shift() });
        reply({ done: true });
      };
    },
    ['## Le secret\nMaëlle cache la robe.', '## Le secret\nLéa cache la robe dans le four.'],
  );
  await bouton('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Qui a caché la robe ?');
  await allerEcran(page, 'Demande');
  await page.locator('#askAdaptation').click();
  await bouton('Modifier moi-même').click();
  const champ = page.getByLabel('Ton histoire');
  assert.ok(await champ.evaluate((el) => el === document.activeElement));
  await champ.fill('## Le secret\nLéa cache la robe.');
  // Sans quitter le champ : le clic suivant doit déjà partir avec la correction.
  await page.getByLabel('Demander une modification').fill('Mets la robe dans le four');
  await bouton('Envoyer la modification').click();
  await page.locator('#turns').getByText('Léa cache la robe dans le four.').waitFor();
  const [, demande] = await page.evaluate(() => window.demandes);
  assert.match(demande, /Léa cache la robe\./);
  assert.doesNotMatch(demande, /Maëlle/);
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').first().click();
  await page.locator('#turns').getByText('Corrigé par toi').waitFor();
});
