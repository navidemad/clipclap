// Ouvre la coquille Electron réelle (desktop/) sur le build Vite et vérifie ce dont le studio a besoin
// hors de Chrome : origine stable, verrou, IndexedDB, réglages, téléchargements, Whisper, sécurité.
// Prérequis : `bun run build` puis `bun run --cwd=desktop build`. Sous Linux sans écran : xvfb-run.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { ecrireFilmTino, scenes, videoDe } from '../fixtures/garage-de-tino/film-tino.mjs';
import { fauxDreamina } from './faux-dreamina.mjs';
import { fauxHiggsfield } from './faux-higgsfield.mjs';
import { attendreStudio, lancerElectron, ouvrirProjets, verifierDiscretion } from './lancement.mjs';
import { ouvrirTino, restaurerTino, simulerCoffre } from './tino.mjs';

const racine = resolve(import.meta.dirname, '..', '..');
const contenu = join(racine, '.output', 'studio');
const electron = createRequire(join(racine, 'desktop', 'package.json'))('electron');
const donnees = mkdtempSync(join(tmpdir(), 'studio-app-'));
const telechargements = join(donnees, 'Téléchargements');

async function lancer({ reseau = false, profil = 'profil', fichier, env } = {}) {
  const app = await lancerElectron({
    executablePath: electron,
    args: [
      // Le suivi automatique lit la clé avant même l’ouverture du film après la panne.
      ...(env?.STUDIO_HIGGSFIELD ? ['-r', join(import.meta.dirname, 'coffre.cjs')] : []),
      join(racine, 'desktop'),
      ...(fichier ? [fichier] : []),
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ],
    env: { STUDIO_DONNEES: join(donnees, profil), STUDIO_CONTENU: contenu, STUDIO_TELECHARGEMENTS: telechargements, ...env },
  });
  // Whisper ne doit pas dépendre du réseau dans ce test : Hugging Face répond « introuvable ».
  if (!reseau)
    await app
      .context()
      .route(/^https:\/\/([a-z0-9-]+\.)*(huggingface\.co|hf\.co)\//, (route) => route.fulfill({ status: 404, body: 'absent' }));
  // Un site tiers qui répondrait : sans les protections de la coquille, la page pourrait l'atteindre.
  await app
    .context()
    .route('https://exemple.invalid/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<p>tiers</p>' }));
  return attendreStudio(app, profil);
}

/** Coupe l’app sans lui laisser le temps d’enregistrer, comme une panne de courant. */
async function arretBrutal(app, profil) {
  const principal = app.process();
  const ferme = new Promise((ok) => principal.once('exit', ok));
  // Windows laisse vivre les processus enfants : ils gardent le profil et la réouverture se referme aussitôt.
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(principal.pid), '/T', '/F'], { windowsHide: true });
  else principal.kill('SIGKILL');
  await ferme;
  // Chromium supprime ce verrou Windows quand le dernier accès au profil se ferme.
  for (let i = 0; process.platform === 'win32' && existsSync(join(profil, 'lockfile')); i++) {
    assert.ok(i < 100, 'Le profil reste verrouillé 10 s après l’arrêt de tous les processus');
    await new Promise((ok) => setTimeout(ok, 100));
  }
}

before(() => {
  assert.ok(existsSync(join(contenu, 'studio.html')), 'Lance d’abord bun run build');
  assert.ok(existsSync(join(racine, 'desktop', 'out', 'main.js')), 'Lance d’abord bun run build dans desktop/');
});
after(() => rmSync(donnees, { recursive: true, force: true }));

test('le studio s’ouvre dans l’app avec une origine stable et sécurisée', async () => {
  const { app, page, erreurs } = await lancer();
  try {
    const versions = await app.evaluate(() => process.versions);
    const attendu = JSON.parse(readFileSync(join(racine, 'desktop/package.json'), 'utf8')).devDependencies.electron;
    assert.equal(versions.electron, attendu);
    console.log(`Electron ${versions.electron}, Node ${versions.node}, Chromium ${versions.chrome}`);
    const etat = await page.evaluate(async () => ({
      url: location.href,
      securise: isSecureContext,
      verrou: (await navigator.locks.query()).held.map((l) => l.name),
      alerte: document.querySelector('[role=alert]')?.textContent ?? null,
      pont: window.studio.pont,
    }));
    assert.deepEqual(etat, {
      url: 'studio://app/studio.html',
      securise: true,
      verrou: ['clipclap'],
      alerte: null,
      pont: 3,
    });
    assert.deepEqual(erreurs, []);
  } finally {
    await app.close();
  }
});

// L’utilisateur travaille dans une fenêtre agrandie : un essai plus étroit validerait un écran qu’il ne voit pas.
// En débogage visible, c’est maximize() qui agit, et un écran virtuel sans gestionnaire de fenêtres l’ignore.
test('les essais occupent tout l’écran de la machine sans montrer la fenêtre', { skip: process.env.STUDIO_VISIBLE === '1' }, async () => {
  const { app, page } = await lancer({ profil: 'ecran' });
  try {
    const { zone, contenu, cadre } = await app.evaluate(({ BrowserWindow, screen }) => {
      const [w] = BrowserWindow.getAllWindows();
      return { zone: screen.getPrimaryDisplay().workArea, contenu: w.getContentBounds(), cadre: w.getBounds() };
    });
    // Comparer le contenu : sous Windows, les bordures d’une fenêtre agrandie sortent de l’écran.
    // La largeur minimale de 1180 compte ces bordures : un poste Windows de la CI, large de 1024, garde 1164 de contenu.
    assert.equal(contenu.width, Math.max(zone.width, 1180 - (cadre.width - contenu.width)));
    assert.ok(cadre.height >= zone.height, 'la hauteur suit l’écran, barre des tâches ou Dock déduits');
    assert.equal(await page.evaluate(() => innerWidth), contenu.width);
    await verifierDiscretion(app, 1);
  } finally {
    await app.close();
  }
});

test('le pont refuse les commandes mal formées et un rechargement ne multiplie pas les notifications', async () => {
  const { app, page } = await lancer({ profil: 'contrat' });
  try {
    assert.equal(await page.evaluate(() => Object.isFrozen(window.studio) && !window.studio.invoke), true);
    await assert.rejects(
      page.evaluate(() => window.studio.stockage.ecrire({ inconnue: {} })),
      /Clé de réglage inconnue/,
    );
    await assert.rejects(
      page.evaluate(() => window.studio.stockage.ecrire({ settings: 'texte' })),
      /Réglages invalides/,
    );
    await assert.rejects(
      page.evaluate(() => window.studio.notifier({})),
      /Notification invalide/,
    );
    assert.deepEqual(await page.evaluate(() => window.studio.stockage.lire()), {});
    // Une copie de développement ne se remplace jamais : Réglages montre sa version, sans rien à installer.
    const maj = await page.evaluate(() => window.studio.miseAJour.verifier());
    assert.equal(maj.etat, 'inactive');
    assert.match(maj.actuelle, /^\d+\.\d+\.\d+/);
    await assert.rejects(
      page.evaluate(() => window.studio.miseAJour.installer()),
      /Aucune mise à jour prête/,
    );
    const win = await app.browserWindow(page);
    await win.evaluate((w) => {
      w.alertes = [];
      w.webContents.ipc.handle('studio:notifier', (_e, message) => {
        w.alertes.push(message);
      });
    });
    for (let i = 0; i < 10; i++) {
      await page.reload();
      await page.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor();
      await page.evaluate(() => {
        window.arreter = window.studio.outils.ecouter((etat) => window.studio.notifier(etat.etat));
      });
    }
    // Annoncer de faux outils prêts lancerait le contrôle des comptes, donc une vraie installation et un avis de plus.
    await win.evaluate((w) => w.webContents.send('studio:outils', { etat: 'erreur', message: 'Réseau absent' }));
    await page.evaluate(() => window.arreter());
    await win.evaluate((w) => w.webContents.send('studio:outils', { etat: 'absents' }));
    // Une commande aller-retour laisse passer les événements précédents.
    await page.evaluate(() => window.studio.version());
    assert.deepEqual(await win.evaluate((w) => w.alertes), ['erreur']);
  } finally {
    await app.close();
  }
});

test('quitter pendant la frappe garde l’idée écrite, même sans sortir du champ', async () => {
  const idee = 'Une patineuse cache à sa sœur qu’elle a vendu leurs patins.';
  let { app, page } = await lancer({ profil: 'frappe' });
  try {
    // Un nouveau film attend des comptes reliés : ceux-ci sont donnés pour vérifiés, sans joindre aucun service.
    await page.evaluate(() => window.studio.stockage.ecrire({ comptes: { verifies: ['claude', 'gpt', 'grok'] } }));
    await page.reload();
    await page.getByRole('button', { name: 'Partir d’une idée' }).click();
    await page.getByLabel('Ton idée de film').fill(idee);
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil: 'frappe' }));
  try {
    const menu = await ouvrirProjets(page);
    await menu.getByText('Une patineuse', { exact: false }).first().click();
    await page.waitForFunction((texte) => document.querySelector('textarea#sourcePanel')?.value === texte, idee);
  } finally {
    await app.close();
  }
});

// Un réglage de miniature attend 500 ms avant d’être enregistré : fermer aussitôt perdait le dernier.
test('quitter juste après un réglage de miniature garde ce réglage', async () => {
  let { app, page } = await lancer({ profil: 'miniature' });
  try {
    await page.evaluate(() => window.studio.stockage.ecrire({ comptes: { verifies: ['claude', 'gpt', 'grok'] } }));
    await page.reload();
    await page.getByRole('button', { name: 'Studio de miniatures' }).click();
    await page.getByLabel('Titre sur l’image').fill('La clé');
    await page.getByRole('button', { name: 'Épisode complet' }).click();
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil: 'miniature' }));
  try {
    await page.getByRole('button', { name: 'Studio de miniatures' }).click();
    // La page est inerte tant que le travail précédent n’est pas relu.
    await page.locator('#main [inert]').waitFor({ state: 'detached' });
    assert.equal(await page.getByLabel('Titre sur l’image').inputValue(), 'La clé');
    assert.equal(await page.getByRole('button', { name: 'Épisode complet' }).getAttribute('aria-pressed'), 'true');
  } finally {
    await app.close();
  }
});

// Les projets et réglages doivent survivre à la fermeture : c'est là que vivent les films en cours.
test('la clé Higgsfield est vérifiée par la coquille, chiffrée, puis illisible depuis la page', async () => {
  const appels = [];
  const serveur = createServer((req, res) => {
    appels.push([req.method, req.url, req.headers.authorization]);
    // Réponse réelle d’Happy Wan : un tarif en toutes lettres, pas un montant.
    const pricing_description =
      'USD per second by resolution: 480p $0.05; 720p $0.10; 1080p $0.20. Price = (total measured input video seconds + output seconds) × rate. Output seconds equal the requested duration.';
    res.setHeader('content-type', 'application/json').end(JSON.stringify({ type: 'description', pricing_description }));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const { app, page } = await lancer({
    profil: 'higgsfield',
    env: { STUDIO_HIGGSFIELD: `http://127.0.0.1:${serveur.address().port}` },
  });
  try {
    // Le vrai trousseau de la machine ouvrirait un dialogue système.
    await app.evaluate(({ safeStorage }) => {
      safeStorage.encryptStringAsync = async (texte) => Buffer.from([...texte].reverse().join(''));
      safeStorage.decryptStringAsync = async (octets) => ({ result: [...octets.toString()].reverse().join('') });
    });
    await page.getByRole('button', { name: 'Réglages', exact: true }).click();
    await page.getByRole('button', { name: 'Comptes', exact: true }).click();
    // Avec Grok pour les vidéos, la clé ne sert pas encore : sa carte est rangée à part.
    const carte = page.getByRole('list', { name: 'Comptes pas nécessaires' }).getByRole('listitem').filter({ hasText: 'Happy Wan' });
    await carte.getByRole('button', { name: 'Ajouter ma clé' }).click();
    await carte.getByLabel('Clé API').fill('mon-id:mon-secret');
    await carte.getByRole('button', { name: 'Vérifier et enregistrer la clé' }).click();
    await carte.getByText('Clé vérifiée et enregistrée', { exact: false }).waitFor();
    await carte.getByText('Prêt', { exact: true }).waitFor();
    // Seules des estimations partent, gratuites : l’enregistrement, puis le contrôle de la ligne.
    assert.ok(appels.length);
    for (const appel of appels) assert.deepEqual(appel, ['POST', '/estimate/alibaba/happy-wan/text-to-video', 'Key mon-id:mon-secret']);
    assert.equal(JSON.stringify(await page.evaluate(() => window.studio.stockage.lire())).includes('Higgsfield'), false);
    await assert.rejects(
      page.evaluate(() => window.studio.stockage.lire('accesHiggsfield')),
      /Clé de réglage inconnue/,
    );
    const disque = readFileSync(join(donnees, 'higgsfield', 'reglages.json'), 'utf8');
    assert.match(disque, /accesHiggsfield/);
    assert.doesNotMatch(disque, /mon-secret/);
    assert.deepEqual(await page.evaluate(() => window.studio.higgsfield.estimer(6, 'wan', '720p')), { usd: 0.6 });
  } finally {
    await app.close();
    serveur.close();
  }
});

// Du formulaire au suivi, avec le vrai pont et la vraie adresse de retour. Seuls le navigateur et TikTok sont remplacés.
test('le compte TikTok se relie par le navigateur, sans laisser de secret à la page ni sur le disque', async () => {
  const reponses = {
    '/v2/oauth/token/': {
      access_token: 'act.secret',
      refresh_token: 'rft.secret',
      expires_in: 7200,
      open_id: 'moi',
      scope: 'user.info.basic,user.info.stats,video.list',
    },
    '/v2/user/info/': { data: { user: { open_id: 'moi', display_name: 'Le garage', follower_count: 3482 } }, error: { code: 'ok' } },
    '/v2/video/list/': {
      data: {
        videos: [{ id: '74', title: 'Épisode 1', create_time: Math.floor(Date.now() / 1000) - 3600, view_count: 5200, duration: 65 }],
        has_more: false,
      },
      error: { code: 'ok' },
    },
  };
  const serveur = createServer((req, res) =>
    res.setHeader('content-type', 'application/json').end(JSON.stringify(reponses[req.url.split('?')[0]] ?? {})),
  );
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const env = { STUDIO_TIKTOK: `http://127.0.0.1:${serveur.address().port}` };
  let { app, page } = await lancer({ profil: 'tiktok', env });
  try {
    await simulerCoffre(app);
    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        globalThis.ouverte = url;
      };
    });
    await page.getByRole('button', { name: 'Mon TikTok', exact: true }).click();
    await page.getByLabel('Client key').fill('sbawclef');
    await page.getByLabel('Client secret').fill('LeSecretColle');
    await page.getByRole('button', { name: 'Connecter mon compte TikTok' }).click();
    await page.getByText('ClipClap attend ta réponse', { exact: false }).waitFor();
    const { origin, pathname, searchParams } = new URL(await app.evaluate(() => globalThis.ouverte));
    assert.equal(origin + pathname, 'https://www.tiktok.com/v2/auth/authorize/');
    const retour = `${searchParams.get('redirect_uri')}?${new URLSearchParams({ code: 'recu', state: searchParams.get('state') })}`;
    assert.match(await (await fetch(retour)).text(), /revenir dans ClipClap/);
    await page.getByRole('heading', { name: 'Le garage' }).waitFor();
    assert.match(await page.getByRole('region', { name: 'Abonnés', exact: true }).innerText(), /3\s482 sur 10\s000/);
    const ligne = page.getByRole('row', { name: /Épisode 1/ });
    assert.match(await ligne.innerText(), /1:05\s+5\s200/);
    await ligne.getByRole('button', { name: /^Analyse/ }).click();
    const analyse = page.getByRole('dialog', { name: 'Analyse de la vidéo' });
    await analyse.getByText('Cette vidéo a moins d’un jour', { exact: false }).waitFor();
    await analyse.getByRole('button', { name: 'Fermer' }).click();
    // Les réponses du créateur passent par le vrai pont, qui refuse toute clé hors de sa liste.
    await page.evaluate(() => window.studio.stockage.ecrire({ videosTikTok: { 74: '' } }));
    const vu = await page.evaluate(async () =>
      JSON.stringify([await window.studio.compteTikTok.etat(), await window.studio.stockage.lire()]),
    );
    assert.doesNotMatch(vu, /act\.secret|rft\.secret|LeSecretColle|sbawclef/);
    await assert.rejects(
      page.evaluate(() => window.studio.compteTikTok.connecter('../x', 7)),
      /en entier, sans espace/,
    );
    await app.close();
    // Au lancement suivant, le suivi s’affiche sans redemander l’accord ni relire TikTok, donc sans ouvrir le vrai trousseau.
    ({ app, page } = await lancer({ profil: 'tiktok', env }));
    await page.getByRole('button', { name: 'Mon TikTok', exact: true }).click();
    await page.getByRole('heading', { name: 'Le garage' }).waitFor();
  } finally {
    await app.close();
    serveur.close();
  }
});

// Chaque étape d’un vrai film payant, sans payer : prix, dépôt, file d’attente, préparation, MP4 rangé. L’arrêt brutal arrive
// au pire moment, quand la vidéo est déjà payée mais pas encore reçue.
test('le film de Tino passe toutes les étapes d’Happy Wan sans jamais payer une scène deux fois', { timeout: 180000 }, async () => {
  const profil = 'tino';
  const faux = await fauxHiggsfield({ video: videoDe });
  const film = join(donnees, 'Tino.studio');
  const [scene1, ...suite] = scenes;
  // Le prompt de la scène 1 date d’une ancienne version de la scène.
  // Le texte de la scène suivante a été corrigé à la main. Le relire après le changement de plans.
  const { magi } = JSON.parse(readFileSync(join(racine, 'test/fixtures/garage-de-tino/film.json'), 'utf8'));
  ecrireFilmTino(film, { 1: { texte: 'Ancien prompt @Image1', source: '' }, 2: { ...magi[2], modifie: true } });
  const env = { STUDIO_HIGGSFIELD: faux.adresse };
  let { app, page } = await lancer({ profil, env, fichier: film });
  // Le vrai délai entre deux questions atteint 10 s : attendre un fait côté serveur, jamais une durée.
  const jusqua = async (quoi, condition) => {
    for (const fin = Date.now() + 60000; !condition(); await new Promise((ok) => setTimeout(ok, 50)))
      assert.ok(Date.now() < fin, `Rien après 60 s : ${quoi}. Refus : ${faux.refus.join(', ') || 'aucun'}`);
  };
  // L’estimation ignore les promotions, le relevé les déduit : le film doit finir au montant débité.
  faux.remise = 0.55;
  const suivis = () => faux.appels.filter((a) => a.endsWith('/status')).length;
  try {
    page.setDefaultTimeout(15000);
    await restaurerTino(app, page);
    await page.getByRole('button', { name: /^Valider les/ }).click();

    await page.locator('button[aria-label^="Scène 1,"]').click();
    const fiche = page.locator('#detail');
    const generer = fiche.getByRole('button', { name: 'Générer · Vidéo, scène 1' });
    const panneau = fiche.locator('details', { hasText: 'Consigne vidéo' });
    await panneau.locator('summary').click();
    // Un prompt d’une ancienne version de la scène ne part pas.
    assert.equal(await generer.count(), 0);
    await panneau.getByRole('textbox').fill(scene1.prompt);
    await panneau.getByRole('button', { name: 'Enregistrer mes retouches' }).click();
    await generer.click();
    const prix = page.getByRole('dialog', { name: 'Confirmer le prix' });
    const accordRythme = prix.getByRole('checkbox', { name: /J’ai vérifié/ });
    await prix.getByRole('button', { name: /^Payer 0,60/ }).waitFor();
    await prix.getByText(/Scène 1 · le film commence par 1,5 s sans parole/).waitFor();
    assert.ok(await prix.getByRole('button', { name: /^Payer/ }).isDisabled());
    await accordRythme.check();
    await prix.getByRole('button', { name: 'Annuler' }).click();
    assert.equal(faux.demandes.length, 0, 'annuler ne commande rien');

    faux.etapes = ['queued'];
    await generer.click();
    await accordRythme.waitFor();
    assert.equal(await accordRythme.isChecked(), false, 'annuler oublie aussi la relecture');
    await accordRythme.check();
    await prix.getByRole('button', { name: /^Payer 0,60/ }).click();
    await jusqua('la scène 1 en file d’attente', () => suivis() > 0);
    faux.etapes = ['in_progress'];
    const avant = suivis();
    await jusqua('la scène 1 en préparation', () => suivis() > avant);
    // La fenêtre n’a aucun moyen de lancer elle-même une vidéo payante.
    assert.equal(await page.evaluate(() => typeof window.studio.higgsfield.creer), 'undefined');
    await arretBrutal(app, join(donnees, profil));

    faux.etapes = ['completed'];
    ({ app, page } = await lancer({ profil, env }));
    page.setDefaultTimeout(15000);
    await ouvrirTino(page);
    await page.locator('button[aria-label^="Scène 1,"]').click();
    // Aucun clic de récupération et aucun nouvel accord. Seule la vidéo déjà payée peut revenir.
    assert.equal(faux.demandes.length, 1);
    await page.locator('#detail').getByRole('heading', { name: 'Vidéo · Happy Wan' }).waitFor();
    await page.locator('#detail').locator('video').first().waitFor({ state: 'attached' });
    assert.equal(faux.demandes.length, 1);
    assert.deepEqual(faux.facture, { videos: 1, usd: 0.6 }, 'la vidéo payée avant l’arrêt est retrouvée, pas recommandée');

    // Après redémarrage, la scène 2 reste à relire avant de pouvoir acheter le lot.
    await page.locator('button[aria-label^="Scène 2,"]').click();
    const suivant = page.locator('#detail details', { hasText: 'Consigne vidéo' });
    await suivant.locator('summary').click();
    await suivant.getByText('Consigne à réécrire', { exact: true }).waitFor();
    assert.equal(await suivant.getByRole('textbox').inputValue(), suite[0].prompt);
    assert.equal(await page.getByRole('button', { name: 'Générer les 8 vidéos restantes', exact: true }).count(), 0);
    await suivant.getByRole('button', { name: /^Réécrire avec/ }).click();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-raccord.png', animations: 'disabled' });
    await suivant.getByRole('button', { name: 'Garder mon texte' }).click();

    // Le reste du film part d’un seul accord. Une scène refusée n’est pas facturée et se relance seule.
    const refusee = suite[2];
    faux.etapes = ({ prompt }) => (prompt === refusee.prompt ? ['nsfw'] : ['completed']);
    const payer = async (libelle, montant, simultanees = 1) => {
      await page.getByRole('button', { name: libelle, exact: true }).first().click();
      const prix = page.getByRole('dialog', { name: 'Confirmer le prix' });
      const choix = prix.getByRole('group', { name: 'Vidéos à la fois' });
      await choix.getByRole('button', { name: '1', pressed: true }).waitFor();
      if (simultanees === 4) {
        await prix.locator('summary').filter({ hasText: 'Raccords de décor' }).click();
        const decor = prix.getByRole('checkbox', { name: /Pour la scène 9, .*scène 7/ });
        assert.equal(await decor.isChecked(), false, 'le choix annulé ne vaut pas pour le prochain lot');
        const quatre = choix.getByRole('button', { name: '4' });
        assert.equal(await quatre.count(), 0, 'la scène 9 attend encore la vidéo 7');
        await decor.check();
        await quatre.click();
        await decor.uncheck();
        await choix.getByRole('button', { name: '1', pressed: true }).waitFor();
        assert.equal(await quatre.count(), 0, 'retirer le raccord fixe retire aussi la quatrième place');
        await decor.check();
        assert.ok(await prix.getByRole('button', { name: montant }).isDisabled(), 'choisir le décor ne vaut pas relecture');
        await quatre.click();
        await prix.getByText(/moins chères du lot .*0,60.*quatre autres vidéos peuvent déjà être payées/).waitFor();
        assert.ok(await prix.getByRole('button', { name: montant }).isDisabled(), 'quatre places ne valent pas relecture');
        if (process.env.STUDIO_CAPTURES)
          await page.screenshot({ path: `${process.env.STUDIO_CAPTURES}-quatre.png`, animations: 'disabled' });
      }
      await prix.getByRole('checkbox', { name: /J’ai vérifié/ }).check();
      await prix.getByRole('button', { name: montant }).click();
    };
    // Un choix abandonné ne vaut pas accord pour la prochaine ouverture.
    await page.getByRole('button', { name: 'Générer les 8 vidéos restantes', exact: true }).first().click();
    const accord = page.getByRole('dialog', { name: 'Confirmer le prix' });
    await accord.locator('summary').filter({ hasText: 'Raccords de décor' }).click();
    await accord.getByRole('checkbox', { name: /Pour la scène 9/ }).check();
    await accord.getByRole('button', { name: '4', exact: true }).click();
    await accord.getByRole('button', { name: 'Annuler' }).click();
    assert.equal(faux.demandes.length, 1);
    await payer('Générer les 8 vidéos restantes', /^Payer 6,90/);
    await jusqua('le refus de la scène 4', () => faux.demandes.some((d) => d.fin === 'nsfw'));
    // Le lot s’arrête là : les scènes suivantes ne partent pas derrière une vidéo manquante.
    await page.getByRole('button', { name: 'Générer les 6 vidéos restantes', exact: true }).first().waitFor();
    assert.deepEqual(faux.facture, { videos: 3, usd: 1.8 });

    // Sans le décor approuvé pour 9, seules 6, 4 et 8 peuvent avancer ensemble.
    faux.etapes = ['queued'];
    await payer('Générer les 6 vidéos restantes', /^Payer 5,70/, 4);
    await jusqua('quatre vidéos acceptées ensemble', () => faux.demandes.filter((d) => !d.fin && d.suivis).length === 4);
    const numero = (d) => scenes.find((s) => s.prompt === d.prompt)?.n;
    // La branche 6 → 7 reste plus longue que 4 → 5. Les deux gardent le raccord de 3.
    assert.deepEqual(faux.demandes.filter((d) => !d.fin).map(numero), [6, 4, 8, 9]);
    const file = page.getByRole('region', { name: 'Détail de la file de production' });
    // L’erreur de la scène 4 n’a pas encore été lue : le bouton le rappelle.
    await page.getByRole('button', { name: /^Détails/ }).click();
    for (const n of [4, 6, 8, 9]) await file.getByText(`Scène ${n} sur 9 · Vidéo`, { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Arrêter…' }).click();
    await page.getByRole('menuitem', { name: /^Arrêter après ces vidéos/ }).waitFor();
    await page.keyboard.press('Escape');
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: `${process.env.STUDIO_CAPTURES}-suivis.png`, animations: 'disabled' });
    faux.etapes = ['completed'];
    await page.getByRole('button', { name: 'Passer à l’export' }).waitFor({ timeout: 90000 });
    assert.deepEqual(faux.facture, { videos: 9, usd: 7.5 }, 'neuf scènes, neuf vidéos payées');
    // Chaque scène a reçu son propre prompt, sa durée et son image de départ : une inversion se paierait au prix d’un film.
    const recues = faux.demandes.filter((d) => d.fin === 'completed').sort((a, b) => numero(a) - numero(b));
    assert.deepEqual(
      recues.map((d) => [d.prompt, d.duree, d.definition, d.images[0].equals(scenes.find((s) => s.prompt === d.prompt).image)]),
      scenes.map((s) => [s.prompt, s.duree, '720p', true]),
    );
    assert.ok(recues[8].images[3].equals(scenes[6].image), 'la scène 9 reçoit le décor approuvé, même si la vidéo 7 est prête');
    assert.ok(!recues[6].images[4].equals(scenes[5].image), 'la remise de la clé garde la vidéo de la scène 6');
    // La file repliée au repos s’ouvre sur place et relève alors le prix réel.
    await page.getByRole('button', { name: /^Déplier la file/ }).click();
    const cout = page.getByRole('region', { name: 'Coût du film' });
    await cout.getByText(/^3,3[78]\s\$US/).waitFor();
    await cout.getByText('Promotions Higgsfield déduites').waitFor();
    assert.deepEqual(faux.refus, [], 'aucune demande mal formée');
    // La scène 1 est une vraie prise en trois plans, comme sa consigne le demande : la refaire coûterait une vidéo pour rien.
    const controle = page.getByRole('region', { name: 'À vérifier' });
    // Sans IA dans cet essai, ce bouton n’arrive qu’une fois toutes les vidéos mesurées.
    await controle.getByRole('button', { name: 'Réessayer' }).waitFor({ timeout: 60000 });
    assert.doesNotMatch(await controle.innerText(), /change d’un coup/);
  } catch (e) {
    if (process.env.CAPTURE) await page.screenshot({ path: process.env.CAPTURE }).catch(() => {});
    throw e;
  } finally {
    await app.close().catch(() => {});
    await faux.fermer();
  }
});

// Le compte se relie dans le navigateur, le prix est en crédits et l’outil tourne hors de l’app : trois choses qu’Happy Wan ne montre pas.
test('une scène de Tino passe par Seedance, de la connexion Dreamina à la vidéo retrouvée après un arrêt brutal', {
  timeout: 120000,
}, async () => {
  const profil = 'seedance';
  const faux = fauxDreamina(join(donnees, profil, 'dreamina'));
  const film = join(donnees, 'Seedance.studio');
  const video = join(donnees, 'scene-1.mp4');
  const [scene1] = scenes;
  writeFileSync(video, scene1.video);
  ecrireFilmTino(film, { 1: { texte: 'Ancien prompt @Image1', source: '' } });
  const env = { STUDIO_DREAMINA: join(import.meta.dirname, 'faux-dreamina.mjs') };
  const jusqua = async (quoi, condition) => {
    for (const fin = Date.now() + 60000; !condition(); await new Promise((ok) => setTimeout(ok, 50)))
      assert.ok(Date.now() < fin, `Rien après 60 s : ${quoi}. Commandes : ${faux.lire().appels.join(', ')}`);
  };
  let { app, page } = await lancer({ profil, env, fichier: film });
  try {
    page.setDefaultTimeout(15000);
    await app.evaluate(({ shell }) => {
      shell.openExternal = async (url) => {
        globalThis.ouverte = url;
      };
    });
    await page.getByRole('button', { name: 'Restaurer une copie' }).click();
    await page.getByRole('button', { name: /^Valider les/ }).click();
    await page.getByRole('button', { name: 'Réglages', exact: true }).click();
    await page.getByRole('button', { name: 'Comptes', exact: true }).click();
    await page.getByRole('group', { name: 'Service pour animer' }).getByRole('button', { name: 'Seedance' }).click();
    const carte = page.locator('li', { has: page.locator('#account-seedance') });
    await carte.getByText('À connecter').waitFor();
    assert.ok(!faux.lire().appels.includes('auth login'), 'ouvrir l’écran ne lance aucune connexion');
    await carte.getByRole('button', { name: 'Connecter Dreamina' }).click();
    await carte.getByText(/5\s000 crédits sur ton compte Dreamina/).waitFor();
    assert.equal(new URL(await app.evaluate(() => globalThis.ouverte)).hostname, 'dreamina.capcut.com');
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: `${process.env.STUDIO_CAPTURES}-dreamina.png`, animations: 'disabled' });

    await ouvrirTino(page);
    await page.locator('button[aria-label^="Scène 1,"]').click();
    const fiche = page.locator('#detail');
    const panneau = fiche.locator('details', { hasText: 'Consigne vidéo' });
    await panneau.locator('summary').click();
    await panneau.getByRole('textbox').fill(scene1.prompt);
    await panneau.getByRole('button', { name: 'Enregistrer mes retouches' }).click();
    faux.regler({ etapes: ['running'], video });
    await fiche.getByRole('button', { name: 'Générer · Vidéo, scène 1' }).click();
    const prix = page.getByRole('dialog', { name: 'Confirmer le prix' });
    await prix.getByText('partent chez Dreamina', { exact: false }).waitFor();
    const payer = prix.getByRole('button', { name: /^Payer 222\scrédits/ });
    await payer.waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: `${process.env.STUDIO_CAPTURES}-credits.png`, animations: 'disabled' });
    assert.equal(faux.facture.videos, 0, 'le devis ne lance rien');
    await prix.getByRole('checkbox', { name: /J’ai vérifié/ }).check();
    await payer.click();
    await jusqua('la vidéo suivie chez Dreamina', () => faux.lire().appels.includes('operation wait'));
    assert.equal(await page.evaluate(() => typeof window.studio.dreamina.creer), 'undefined');
    await arretBrutal(app, join(donnees, profil));

    faux.regler({ etapes: ['succeeded'] });
    ({ app, page } = await lancer({ profil, env }));
    page.setDefaultTimeout(15000);
    await ouvrirTino(page);
    await page.locator('button[aria-label^="Scène 1,"]').click();
    await page.locator('#detail').getByRole('heading', { name: 'Vidéo · Seedance' }).waitFor();
    await page.locator('#detail').locator('video').first().waitFor({ state: 'attached' });
    assert.deepEqual(faux.facture, { videos: 1, credits: 222 }, 'la vidéo payée avant l’arrêt est retrouvée, pas recommandée');
    const [noeud] = Object.values(faux.lire().envois).map((e) => faux.lire().noeuds[e.noeud]);
    assert.deepEqual([noeud.duree, noeud.definition], [scene1.duree, '720p']);
    assert.match(noeud.prompt, /\{\{res:[\w-]+\}\}/, 'les repères de la consigne désignent les images envoyées');
    await page.getByRole('button', { name: /^Déplier la file/ }).click();
    await page
      .getByRole('region', { name: 'Coût du film' })
      .getByText(/^222\scrédits au plus/)
      .waitFor();

    // Le rapport de Debug raconte aussi ce qui a précédé l'arrêt brutal, sans la consigne payée.
    await page.evaluate(() => {
      navigator.clipboard.writeText = async (texte) => {
        globalThis.rapport = texte;
      };
    });
    await page.getByRole('button', { name: /^Debug/ }).click();
    await page.getByRole('button', { name: 'Copier le rapport' }).click();
    await page.getByText('Rapport copié').waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: `${process.env.STUDIO_CAPTURES}-debug.png`, animations: 'disabled' });
    const rapport = await page.evaluate(() => globalThis.rapport);
    for (const attendu of ['auth login · ok', 'node run · ok', 'operation wait', 'totalMaxCredits:222'])
      assert.ok(rapport.includes(attendu), attendu);
    assert.ok(!rapport.includes(scene1.prompt.slice(0, 40)), 'la consigne ne sort pas de l’ordinateur');
  } finally {
    await app.close();
  }
});

test('IndexedDB (avec des Blob) et les réglages se relisent au lancement suivant', async () => {
  const profil = 'persistance';
  let { app, page } = await lancer({ profil });
  try {
    await page.evaluate(async () => {
      await window.studio.stockage.ecrire({ settings: { folder: 'Mes films' } });
      const db = await new Promise((ok, ko) => {
        const r = indexedDB.open('essai-app', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('media');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => ko(r.error);
      });
      await new Promise((ok, ko) => {
        const tx = db.transaction('media', 'readwrite');
        tx.objectStore('media').put(new Blob(['image clé'], { type: 'image/png' }), 'cle');
        tx.oncomplete = ok;
        tx.onerror = () => ko(tx.error);
      });
      db.close();
    });
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil }));
  try {
    const relu = await page.evaluate(async () => {
      const db = await new Promise((ok) => {
        const r = indexedDB.open('essai-app', 1);
        r.onsuccess = () => ok(r.result);
      });
      const blob = await new Promise((ok) => {
        const r = db.transaction('media').objectStore('media').get('cle');
        r.onsuccess = () => ok(r.result);
      });
      return { reglage: (await window.studio.stockage.lire('settings')).settings, blob: [blob.type, await blob.text()] };
    });
    assert.deepEqual(relu, { reglage: { folder: 'Mes films' }, blob: ['image/png', 'image clé'] });
    assert.ok(existsSync(join(donnees, profil, 'reglages.json')));
  } finally {
    await app.close();
  }
});

// Une sauvegarde .studio-local peut peser plusieurs Go : elle traverse la coquille par blocs et arrive entière.
test('un gros téléchargement arrive entier dans le dossier du film', async () => {
  const { app, page } = await lancer();
  try {
    const taille = 20 * 1024 * 1024 + 17;
    const item = await page.evaluate(async (taille) => {
      const octets = new Uint8Array(taille);
      for (let i = 0; i < taille; i += 1024) octets[i] = (i / 1024) % 251;
      const service = window.studio.telechargements;
      const id = await service.ouvrir({ chemin: 'Studio local/Essai/gros.studio-local', taille, conflit: 'overwrite' });
      for (let debut = 0; debut < taille; debut += 8 * 1024 * 1024) await service.bloc(id, octets.slice(debut, debut + 8 * 1024 * 1024));
      return service.terminer(id);
    }, taille);
    const fichier = join(telechargements, 'Studio local', 'Essai', 'gros.studio-local');
    assert.deepEqual(item, { id: 1, nom: 'gros.studio-local', taille });
    assert.equal(statSync(fichier).size, taille);
    const octets = readFileSync(fichier);
    assert.equal(octets[1024 * 300], 300 % 251);
    assert.deepEqual(readdirSync(join(telechargements, 'Studio local', 'Essai')), ['gros.studio-local']);
    // Un chemin qui sort du dossier est refusé sans rien écrire.
    const refus = await page.evaluate(async () => {
      return window.studio.telechargements.ouvrir({ chemin: '../evade.txt', taille: 1 }).then(
        () => 'écrit',
        (e) => e.message,
      );
    });
    assert.match(refus, /Chemin invalide/);
    assert.equal(existsSync(join(donnees, 'evade.txt')), false);
  } finally {
    await app.close();
  }
});

// La transcription locale charge transformers.js dans un worker module et compile le moteur WebAssembly.
test('Whisper démarre dans son worker et ne s’arrête qu’au téléchargement du modèle', async () => {
  const { app, page } = await lancer();
  try {
    const worker = readdirSync(join(contenu, 'assets')).find((f) => /^asr\.worker-.*\.js$/.test(f));
    assert.ok(worker, 'worker Whisper introuvable dans le build');
    const resultat = await page.evaluate(async (worker) => {
      const wasm = await WebAssembly.compileStreaming(fetch('/lib/ort-wasm-simd-threaded.jsep.wasm')).then(
        () => 'compilé',
        (e) => String(e),
      );
      const w = new Worker(`/assets/${worker}`, { type: 'module' });
      const reponse = await new Promise((ok) => {
        w.onerror = (e) => ok({ error: `worker: ${e.message}` });
        w.onmessage = ({ data }) => {
          if (data.error || data.result) ok(data);
        };
        w.postMessage({
          base: new URL('/lib/', location.href).href,
          model: 'onnx-community/absent',
          pcm: new Float32Array(16000),
          language: 'fr',
        });
      });
      w.terminate();
      return { wasm, reponse };
    }, worker);
    assert.equal(resultat.wasm, 'compilé');
    // L'erreur vient du modèle absent (404 simulé), pas d'un import ou d'une politique de sécurité.
    assert.match(resultat.reponse.error ?? '', /absent|404|locate/i, JSON.stringify(resultat.reponse));
    assert.doesNotMatch(resultat.reponse.error, /dynamically imported|Content Security Policy|worker:/i);
  } finally {
    await app.close();
  }
});

// La page a accès au disque par la coquille : une injection ne doit ni sortir de l'app ni exfiltrer.
test('la page ne contacte que Hugging Face et ne quitte pas le studio', async () => {
  const { app, page } = await lancer();
  try {
    const etat = await page.evaluate(async () => ({
      exfiltration: await fetch('https://exemple.invalid/').then(
        () => 'envoyé',
        () => 'bloqué',
      ),
      traversee: (await fetch('/%2e%2e/%2e%2e/package.json')).status,
      fenetre: window.open('studio://app/studio.html') === null,
    }));
    assert.deepEqual(etat, { exfiltration: 'bloqué', traversee: 404, fenetre: true });
    await page.evaluate(() => {
      location.href = 'https://exemple.invalid/';
    });
    await page.waitForTimeout(500);
    assert.equal(page.url(), 'studio://app/studio.html');
    assert.equal(app.windows().length, 1);
  } finally {
    await app.close();
  }
});

// Essai réel, hors CI (≈ 80 Mo téléchargés) : STUDIO_WHISPER_WAV=fichier.wav (16 kHz, mono, 16 bits).
// Transcrit une phrase française, puis la même hors ligne depuis le cache, comme après un redémarrage sans réseau.
test('Whisper transcrit en français puis fonctionne hors ligne', { skip: !process.env.STUDIO_WHISPER_WAV }, async () => {
  const wav = readFileSync(process.env.STUDIO_WHISPER_WAV);
  const debut = wav.indexOf('data') + 8;
  const pcm = Array.from({ length: (wav.length - debut) >> 1 }, (_, i) => wav.readInt16LE(debut + i * 2) / 32768);
  const worker = readdirSync(join(contenu, 'assets')).find((f) => /^asr\.worker-.*\.js$/.test(f));
  const transcrire = (page) =>
    page.evaluate(
      ({ worker, pcm }) =>
        new Promise((ok) => {
          const w = new Worker(`/assets/${worker}`, { type: 'module' });
          w.onmessage = ({ data }) => {
            if (data.error || data.result) ok(data.error ?? data.result.text);
          };
          w.postMessage({
            base: new URL('/lib/', location.href).href,
            model: 'onnx-community/whisper-base',
            pcm: new Float32Array(pcm),
            language: 'fr',
          });
        }),
      { worker, pcm },
    );
  for (const reseau of [true, false]) {
    const { app, page } = await lancer({ reseau });
    try {
      const texte = await transcrire(page);
      console.log(reseau ? 'en ligne :' : 'hors ligne :', texte);
      assert.match(texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), /bonjour.*studio/);
    } finally {
      await app.close();
    }
  }
});

test('une vidéo reste inaccessible avant validation, puis accepte la lecture partielle sans exposer de chemin', async () => {
  const profil = 'originaux';
  let { app, page } = await lancer({ profil });
  let id;
  try {
    await assert.rejects(
      page.evaluate(() => window.studio.projets.lire('secret', 'film')),
      /Clé de projet invalide/,
    );
    const obtenu = await page.evaluate(async () => {
      const p = window.studio.projets;
      if (!(await p.active())) {
        await p.preparer([]);
        await p.valider([], 'migration', []);
      }
      const octets = new TextEncoder().encode('abcdefgh');
      const somme = async (v) => crypto.subtle.digest('SHA-256', v);
      const id = new Uint8Array(await somme(await somme(octets))).toHex();
      const media = { id, taille: 8, type: 'video/mp4' };
      const cle = await p.ouvrir(media);
      await p.bloc(cle, octets);
      await p.terminer(cle, false);
      const url = '/media/' + id;
      const avant = (await fetch(url)).status;
      await p.valider([['media', 'a:video:1', media]], 'save', []);
      const extrait = await fetch(url, { headers: { Range: 'bytes=2-4' } });
      const fin = await fetch(url, { headers: { Range: 'bytes=-2' } });
      const refuse = await fetch(url, { headers: { Range: 'bytes=10-' } });
      return {
        id,
        avant,
        extrait: [extrait.status, extrait.headers.get('content-range'), await extrait.text()],
        fin: await fin.text(),
        refuse: refuse.status,
      };
    });
    id = obtenu.id;
    assert.deepEqual(obtenu, { id, avant: 404, extrait: [206, 'bytes 2-4/8', 'cde'], fin: 'gh', refuse: 416 });
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil }));
  try {
    assert.equal(await page.evaluate(async (id) => (await fetch('/media/' + id)).text(), id), 'abcdefgh');
    await page.evaluate(() => window.studio.projets.supprimer('pkg:a'));
    assert.equal(await page.evaluate(async (id) => (await fetch('/media/' + id)).status, id), 404);
  } finally {
    await app.close();
  }
});

test('des projets abîmés se restaurent depuis la copie sans effacer l’original', async () => {
  const profil = 'abime';
  const base = join(donnees, profil, 'studio.sqlite');
  let { app, page } = await lancer({ profil });
  try {
    // Une vraie clé de réglage du film suffit : la copie du jour se fait à cet enregistrement.
    await page.evaluate(() =>
      window.studio.projets.valider([['state', '__name:draft:tino', JSON.stringify('Le garage de Tino')]], 'save', []),
    );
  } finally {
    await app.close();
  }
  // Le profil neuf a déjà sa copie du jour. La vieillir oblige l'ouverture suivante à en faire une avec le film.
  const secours = join(donnees, profil, 'secours');
  for (const nom of readdirSync(secours)) renameSync(join(secours, nom), join(secours, `projets-${Date.now() - 2 * 86400000}.sqlite`));
  ({ app, page } = await lancer({ profil }));
  await app.close();
  const octets = readFileSync(base);
  octets.fill(0xab, 8192);
  writeFileSync(base, octets);

  app = await lancerElectron({
    executablePath: electron,
    args: [join(racine, 'desktop'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { STUDIO_DONNEES: join(donnees, profil), STUDIO_CONTENU: contenu, STUDIO_TELECHARGEMENTS: telechargements },
  });
  try {
    page = await app.firstWindow();
    const bouton = page.getByRole('button', { name: 'Restaurer cette copie' });
    await bouton.waitFor({ timeout: 30000 });
    await bouton.click();
    await page.getByText('Projets restaurés depuis la copie du').waitFor({ timeout: 30000 });
    await page.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor({ timeout: 30000 });
    assert.equal(
      await page.evaluate(async () => JSON.parse(await window.studio.projets.lire('state', '__name:draft:tino'))),
      'Le garage de Tino',
    );
    const ecart = readdirSync(secours).find((n) => n.startsWith('ecartee-'));
    assert.ok(readFileSync(join(secours, ecart, 'studio.sqlite')).equals(octets), 'Le fichier abîmé est gardé tel quel');
  } finally {
    await app.close();
  }
});

test('ouvrir depuis le système à froid puis à chaud prévisualise un seul fichier à la fois sans importer ni exécuter', async () => {
  const fichier = join(donnees, 'Film du jour.studio');
  const copie = join(donnees, 'Copie du studio.studio-local');
  const invalide = join(donnees, 'Erreur.studio');
  const bloc = (o) => {
    const json = Buffer.from(JSON.stringify(o));
    const n = Buffer.alloc(4);
    n.writeUInt32BE(json.length);
    return Buffer.concat([n, json]);
  };
  const h = (b) => createHash('sha256').update(b).digest();
  writeFileSync(fichier, bloc({ version: 1, items: [], html: readFileSync(join(racine, 'test/fixtures/conforme.md'), 'utf8') }));
  const contenu = bloc({ format: 'studio-local/1', local: {}, index: [] });
  writeFileSync(copie, Buffer.concat([h(h(contenu)), contenu]));
  writeFileSync(invalide, '<script>window.pirate=true</script>');
  const { app, page } = await lancer({ profil: 'archives', fichier });
  try {
    page.setDefaultTimeout(7500);
    const boite = page.locator('dialog[open]');
    await boite.getByText('Restaurer une copie', { exact: true }).waitFor();
    await app.evaluate(({ app }, f) => app.emit('second-instance', {}, ['studio', f], process.cwd(), {}), copie);
    await page.keyboard.press('Escape');
    await boite.getByText('Tout restaurer', { exact: true }).waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-archive.png' });
    await page.keyboard.press('Escape');
    await app.evaluate(({ app }, f) => app.emit('open-file', { preventDefault() {} }, f), invalide);
    await boite.getByText(/Lecture impossible/).waitFor();
    assert.equal(await page.evaluate(() => window.pirate), undefined);
    assert.deepEqual(await page.evaluate(() => window.studio.projets.instantane()), []);
    await verifierDiscretion(app, 1);
  } finally {
    await app.close();
  }
});

test('le zoom du contenu reste disponible au clavier et survit au redémarrage', async () => {
  const touche = async (window, key) => {
    await window.evaluate((w, keyCode) => {
      if (process.env.STUDIO_VISIBLE === '1') w.focus();
      const modifiers = [process.platform === 'darwin' ? 'meta' : 'control'];
      for (const type of ['keyDown', 'keyUp']) w.webContents.sendInputEvent({ type, keyCode, modifiers });
    }, key);
  };
  const profil = 'zoom';
  let { app, page } = await lancer({ profil });
  const initial = await page.evaluate(() => devicePixelRatio);
  try {
    const win = await app.browserWindow(page);
    await touche(win, '=');
    await page.waitForFunction((base) => devicePixelRatio > base, initial, { timeout: 3500 });
    await touche(win, '=');
    await page.waitForFunction((base) => devicePixelRatio > base * 1.2, initial);
    await page.getByRole('button', { name: 'Réglages', exact: true }).click();
    await page.getByRole('heading', { name: 'IA pour l’écriture' }).waitFor();
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil }));
  try {
    assert.ok(await page.evaluate((base) => devicePixelRatio > base * 1.2, initial));
    const win = await app.browserWindow(page);
    await touche(win, '-');
    await page.waitForFunction((base) => devicePixelRatio > base && devicePixelRatio < base * 1.2, initial);
    await touche(win, '0');
    await page.waitForFunction((base) => devicePixelRatio === base, initial);
  } finally {
    await app.close();
  }
});
