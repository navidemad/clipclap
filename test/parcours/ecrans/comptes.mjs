import assert from 'node:assert/strict';
import { basename } from 'node:path';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran, film, importFilm } from '../commun.mjs';

test('la progression des outils de montage explique pourquoi les comptes restent indisponibles', async (page, _sortie, app) => {
  const w = await app.browserWindow(page);
  await w.evaluate((b) => b.webContents.send('studio:outils', { etat: 'installation', progression: 57 }));
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: 'Comptes', exact: true }).click();
  await page.getByText(/outils IA et de montage à 57 %/).waitFor();
  const bar = page.getByRole('progressbar', { name: 'Installation des outils' });
  assert.equal(await bar.evaluate((el) => el.position, undefined, { timeout: 2000 }), 0.57);
  await page.getByRole('button', { name: 'Plus d’actions · ChatGPT' }).click();
  assert.ok(await page.getByRole('menuitem', { name: 'Reconnecter ChatGPT' }).isDisabled());
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-outils.png' });
});

test('ouvrir les comptes depuis le bas du film ramène aux premières consignes', async (page) => {
  // Sur un grand écran le film tient sans défiler, et ce test ne prouverait plus rien.
  await page.setViewportSize({ width: await page.evaluate(() => innerWidth), height: 800 });
  await importFilm(page, film);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  assert.ok(await page.evaluate(() => window.scrollY > 0));
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: 'Comptes', exact: true }).click();
  await page.locator('#tGrok').waitFor();
  assert.equal(await page.locator('#tCal').count(), 0, 'Aucun calibrage de page en mode ACP');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

test('les connexions passent par le vrai pont sans ouvrir de terminal sur la machine', async (page, _sortie, app) => {
  const ouvertures = () => app.evaluate(({ shell }) => shell.openPath.ouvertures);
  // Ne jamais tenter la connexion si le lanceur a laissé la fonction native en place.
  assert.deepEqual(await ouvertures(), []);
  await assert.rejects(
    page.evaluate(() => window.studio.comptes.connecter('claude-write')),
    /Service inconnu/,
  );
  const agents = ['claude', 'codex', 'grok'];
  for (const agent of agents) await page.evaluate((nom) => window.studio.comptes.connecter(nom), agent);
  const extension = process.platform === 'win32' ? 'cmd' : 'command';
  assert.deepEqual(
    (await ouvertures()).map((chemin) => basename(chemin)),
    agents.map((agent) => `connexion-${agent}.${extension}`),
  );
});

test('une reconnexion revient à la tâche sans générer avant un clic sur Réessayer', async (page, _sortie, app) => {
  await importFilm(page, film);
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.webContents.ipc.handle('studio:comptes:connecter', (_e, agent) => {
      if (agent !== 'codex') throw new Error('Mauvais service');
    });
  });
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('state', id, { jobs: { 'char:MAELLE': { st: 'err', err: 'Compte Codex déconnecté.' } } });
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push(q);
      reply({ done: true });
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const panel = page.getByLabel('À régler', { exact: true });
  await panel.getByRole('button', { name: /Reconnecter ChatGPT/ }).click();
  await panel.getByText(/Termine la connexion/).waitFor();
  await panel.getByRole('button', { name: 'Vérifier ChatGPT' }).click();
  await panel.getByRole('button', { name: /Réessayer/ }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.envois), [{ agent: 'codex-text', check: true }]);
});

test('vérifier le compte avant l’adaptation conserve le brouillon sans rien envoyer à l’IA', async (page) => {
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('La clé du jardin');
  // Le compte n’est pas prêt au premier contrôle, fait tout seul en ouvrant « Demande ». Il l’est au second, demandé d’un clic.
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = (q, reply) => {
      reply(window.envois.push(q) === 1 ? { error: 'Connexion requise', code: 'connexion' } : { done: true });
    };
  });
  await allerEcran(page, 'Demande');
  const guide = page.getByRole('group', { name: 'Écriture (ChatGPT)' });
  await guide.waitFor();
  await guide.getByRole('button', { name: 'Connecter ChatGPT' }).press('Enter');
  await guide.getByText(/Termine la connexion/).waitFor();
  await guide.getByRole('button', { name: 'Vérifier ChatGPT' }).press('Enter');
  await guide.waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => window.envois), Array(2).fill({ agent: 'codex-text', check: true }));
  assert.equal(await page.locator('#askAdaptation').evaluate((el) => document.activeElement === el), true);
  await allerEcran(page, 'Source');
  assert.equal(await page.locator('#cTr').inputValue(), 'La clé du jardin');
});

test(
  'au premier lancement, les comptes se relient avant le premier projet et ne se redemandent pas ensuite',
  async (page) => {
    const button = (name) => page.getByRole('button', { name, exact: true });
    const accueil = page.getByRole('heading', { name: 'D’où part ton film ?' });
    await page.getByRole('heading', { name: 'Prépare ClipClap avant de créer un film' }).waitFor();
    assert.equal(await accueil.count(), 0);
    // Le film n’a pas commencé : annoncer « 1 Source » ferait croire que ses étapes sont ouvertes.
    const etapes = page.getByRole('list', { name: 'Étapes du film' });
    assert.equal(await etapes.count(), 0);
    // L’écran vérifie les comptes dès son ouverture : le rouvrir une fois les réponses simulées suffit.
    await button('Radar TikTok').click();
    await page.evaluate(() => {
      window.relies = ['codex-text'];
      window.simuler = ({ agent }, reply) =>
        reply(window.relies.includes(agent) ? { done: true } : { error: 'Connexion requise', code: 'connexion' });
    });
    await button('Projets').click();
    const requis = page.getByRole('list', { name: 'Comptes nécessaires' }).getByRole('listitem');
    const etape = (titre) => requis.filter({ has: page.getByRole('heading', { name: titre, exact: true }) });
    await etape('Animer').getByText('À connecter').waitFor();
    await etape('Écrire').getByText('Prêt').waitFor();
    // Le même compte dessine : il est prêt sans autre connexion, et ses commandes restent dans la première carte.
    await etape('Dessiner').getByText('Prêt').waitFor();
    assert.equal(await etape('Dessiner').getByRole('button').count(), 0);
    // Un compte prêt ne demande rien, celui qui manque porte le seul bouton.
    assert.equal(await requis.getByRole('button', { name: /^Connecter / }).count(), 1);
    await etape('Animer').getByRole('button', { name: 'Connecter Grok' }).waitFor();
    // Un passage obligé : ni report, ni import à cet endroit.
    assert.equal(await button('Continuer sans tout connecter').count(), 0);
    assert.equal(await button('Importer un film ou un scénario IA').count(), 0);
    // Le rail nomme le même manque, sur toutes les pages.
    await button('Radar TikTok').click();
    assert.equal(await button('Comptes').evaluate((el) => el.ariaDescribedByElements[0].textContent), 'À relier : Grok');
    await button('Projets').click();
    // La connexion se finit dans le terminal : revenir dans la fenêtre vérifie le compte sans autre clic.
    await button('Connecter Grok').click();
    await page.getByText(/Termine la connexion dans la fenêtre/).waitFor();
    await page.evaluate(() => {
      window.relies.push('grok');
      window.dispatchEvent(new Event('focus'));
    });
    await accueil.waitFor();
    await etapes.waitFor();
    assert.ok(
      await page
        .locator('#departs button')
        .first()
        .evaluate((el) => document.activeElement === el),
    );
    await page.reload();
    await accueil.waitFor();
  },
  { comptes: {} },
);
