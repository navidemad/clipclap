import assert from 'node:assert/strict';
import { repondreConfirmation } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran } from '../commun.mjs';

test('le Radar refuse une clé de compte et isole son accès des préférences du Studio', async (page) => {
  await page.getByRole('button', { name: 'Radar TikTok' }).click();
  const ecran = page.locator('#main');
  await ecran.getByText('Importer mon fichier .radar').waitFor();
  await ecran.locator('input[type=file][accept=".radar"]').setInputFiles({
    name: 'invalide.radar',
    mimeType: 'text/plain',
    buffer: Buffer.from('https://api.apify.com/v2/users/me?token=exemple'),
  });
  await ecran.getByRole('alert').waitFor();
  await assert.rejects(
    page.evaluate(() => window.studio.stockage.lire('accesRadar')),
    /inconnue/,
  );
  // Un mauvais fichier se remplace sans chercher : le bouton reste à sa place.
  await ecran.getByText('Importer mon fichier .radar').waitFor();
  await ecran.getByRole('button', { name: 'Plus d’actions · accès au Radar' }).click();
  await repondreConfirmation(page, true, /^Oublier l’accès au Radar/, () =>
    ecran.getByRole('menuitem', { name: 'Oublier l’accès' }).click(),
  );
  await ecran.getByRole('alert').waitFor({ state: 'hidden' });
});

test('le Radar retrouve les relevés après rechargement et permet de retirer cet accès', async (page, _downloads, app) => {
  // Le vrai pont reste en place. Aucun secret système ou réseau dans le parcours.
  await app.evaluate(({ safeStorage }) => {
    safeStorage.encryptStringAsync = async (texte) => Buffer.from(texte);
    safeStorage.decryptStringAsync = async (octets) => ({ result: octets.toString() });
  });
  const bouton = page.getByRole('button', { name: 'Radar TikTok' });
  const radar = page.locator('#main');
  await bouton.click();
  const url = 'https://api.apify.com/v2/key-value-stores/demo/records/radar-12345678901234567890123456789012?signature=exemple';
  await radar
    .locator('input[type=file][accept=".radar"]')
    .setInputFiles({ name: 'demo.radar', mimeType: 'text/plain', buffer: Buffer.from(url) });
  // Le Radar s'ouvre sur les séries : sans lecture, il propose de les chercher plutôt qu'un écran vide.
  await radar.getByRole('button', { name: 'Séries (0)', exact: true, pressed: true }).waitFor();
  await radar.getByRole('button', { name: 'Vidéos (1)', exact: true }).click();
  // 90 vues gagnées en 1 h 30 : la vitesse du relevé, sans arrondi sous le million de vues.
  const classement = radar.getByRole('region', { name: 'Classement des vidéos' });
  await classement.getByText('60/h', { exact: true }).waitFor();
  // Le moteur garde le relevé et le point précédent qu'il cite : la courbe a déjà deux points.
  await classement.getByRole('img', { name: 'Vues : de 100 à 190 sur 2 relevés' }).waitFor();
  // ChatGPT lit la légende sur demande, sans ouvrir TikTok : le résumé en français remplace le texte d'origine.
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push({
        agent: q.agent,
        legende: q.text?.includes('La guerra de las frutas #frutas'),
        accroche: q.text?.includes('"accroche":"¡Que empiece la guerra!"'),
      });
      reply({ started: true, stream: true });
      reply({
        part: JSON.stringify({
          videos: [
            {
              n: 1,
              resume: 'Deux familles de fruits entrent en guerre.',
              concept: 'guerre des fruits',
              genre: 'fruits',
              accroche: 'Que la guerre commence !',
              avertissements: ['sombre'],
            },
          ],
        }),
      });
      reply({ done: true });
    };
  });
  await radar.getByRole('button', { name: 'Chercher des séries' }).click();
  await classement.getByText('Deux familles de fruits entrent en guerre.').waitFor();
  await classement.getByText('! Ambiance sombre').waitFor();
  // La première réplique part avec la légende, pour revenir traduite.
  assert.deepEqual(await page.evaluate(() => window.envois), [{ agent: 'codex-text', legende: true, accroche: true }]);
  await radar.getByRole('group', { name: 'Genre lu par ChatGPT' }).getByRole('button', { name: 'Chroniques' }).click();
  await radar.getByText('Aucune vidéo ne correspond à tes filtres.', { exact: true }).waitFor();
  await radar.getByRole('group', { name: 'Genre lu par ChatGPT' }).getByRole('button', { name: 'Tous' }).click();
  // La fiche reprend les mesures et les valeurs brutes, puis rend la main au classement.
  await classement.getByRole('button', { name: '@exemple', exact: true }).click();
  const fiche = page.getByRole('dialog', { name: '@exemple' });
  await fiche.getByText('« Que la guerre commence ! »').waitFor();
  await fiche.getByText('Voir les 2 relevés').click();
  await fiche.getByRole('cell', { name: '+90' }).waitFor();
  // L'analyse lit TikTok en texte seul, puis demande l'avis de ChatGPT, signalé comme tel.
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push(q.agent === 'tiktok' ? q : { agent: q.agent });
      if (q.agent === 'tiktok') reply({ info: { desc: 'La guerra de las frutas', author: 'exemple', duration: 40 }, subs: [] });
      else {
        reply({ started: true, stream: true });
        reply({
          part: JSON.stringify({
            morceau: 1,
            placement: 'Au moment de la trahison.',
            resume: 'Une trahison annoncée dès le titre.',
            leviers: [
              { titre: 'Conflit immédiat', detail: 'Le titre promet une guerre.' },
              { titre: 'Série attendue', detail: 'Les abonnés suivent les épisodes.' },
            ],
            reprendre: ['Annonce le conflit dans le titre.', 'Découpe en épisodes.'],
            prudence: 'Sans les sous-titres, le récit reste supposé.',
          }),
        });
      }
      reply({ done: true });
    };
  });
  await fiche.getByRole('button', { name: 'Analyser avec ChatGPT' }).click();
  await fiche.getByText('Une trahison annoncée dès le titre.').waitFor();
  await fiche.getByText(/Analyse rédigée par ChatGPT le .* à partir des chiffres et du texte de la vidéo/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.envois), [
    { agent: 'tiktok', url: 'https://www.tiktok.com/@exemple/video/7700000000000000001', essai: 0, texte: true },
    { agent: 'codex-text' },
  ]);
  await fiche.getByText('Au moment de la trahison.').waitFor();
  await fiche.getByRole('switch', { name: 'Annonce le conflit dans le titre.' }).click();
  await fiche.getByRole('switch', { name: 'Garder ce titre dans les suggestions du film' }).click();
  // TikTok refuse d'abord la page : le lien reste prêt à réessayer, et aucun projet vide ne fait passer la vidéo pour adaptée.
  await page.evaluate(() => {
    window.lire = window.simuler;
    window.simuler = (_, reply) => reply({ error: 'TikTok a refusé la page (403).' });
  });
  await fiche.getByRole('button', { name: 'Adapter cette vidéo' }).click();
  await fiche.waitFor({ state: 'hidden' });
  const recuperer = page.getByRole('button', { name: 'Récupérer', exact: true });
  await recuperer.and(page.locator(':enabled')).waitFor();
  assert.equal(await page.getByLabel('Lien TikTok').inputValue(), 'https://www.tiktok.com/@exemple/video/7700000000000000001');
  assert.equal(await page.locator('nav [data-film]').count(), 0);
  await page.evaluate(() => {
    window.simuler = window.lire;
  });
  // La reprise passe par le bouton habituel, avec les pistes cochées, la langue de la chaîne et l'idée lue en français.
  await page.getByText('sur cet ordinateur, en espagnol.', { exact: false }).waitFor();
  await recuperer.click();
  // TikTok n’a rendu ni vidéo ni sous-titres : les dialogues collés suffisent pour continuer.
  await page.locator('#cTr').fill('¿Quién ha robado la receta?');
  await allerEcran(page, 'Demande');
  await page.getByText('Pistes du Radar', { exact: true }).waitFor();
  await page.locator('nav [data-film]').filter({ hasText: 'Guerre des fruits · ES' }).waitFor({ state: 'attached' });
  await page.getByText('Annonce le conflit dans le titre.', { exact: true }).waitFor();
  assert.equal(await page.getByText('Découpe en épisodes.', { exact: true }).count(), 0);
  await page.getByText(/Suggestion pour TikTok · Another Love/).waitFor();
  await page.getByRole('button', { name: 'Retirer · Pistes du Radar' }).click();
  await page.getByText('Pistes du Radar', { exact: true }).waitFor({ state: 'hidden' });
  await bouton.click();
  // Un lien récupéré sans scénario n'est pas une adaptation : la vidéo reste là et se reprend.
  await classement.getByRole('button', { name: /^Reprendre, @exemple/ }).waitFor();
  await classement.getByRole('button', { name: /^Suivre/ }).click();
  await classement.getByRole('button', { name: /^Suivre/, pressed: true }).waitFor();
  // Première visite : aucun repère de nouveauté, tout serait nouveau.
  assert.equal(await radar.getByRole('region', { name: 'Depuis ta dernière visite' }).count(), 0);
  await page.reload();
  await bouton.click();
  await radar.getByRole('button', { name: 'Vidéos (1)', exact: true }).click();
  // La visite d'avant vient de radar.sqlite ; la vidéo y était déjà, elle n'est plus nouvelle.
  const memoire = radar.getByRole('region', { name: 'Depuis ta dernière visite' });
  await memoire.getByText('rien de nouveau dans le Radar', { exact: false }).waitFor();
  assert.equal(await radar.getByText('Nouvelle', { exact: true }).count(), 0);
  // L'analyse revient de radar.sqlite après rechargement, sans nouvelle demande à TikTok ni à ChatGPT.
  await page.evaluate(() => {
    window.envois = [];
  });
  await radar.getByRole('region', { name: 'Classement des vidéos' }).getByRole('button', { name: '@exemple', exact: true }).click();
  const ficheRelue = page.getByRole('dialog', { name: '@exemple' });
  // La lecture des légendes revient aussi de radar.sqlite : rien n'est relu ni renvoyé à ChatGPT.
  await ficheRelue.getByText('Deux familles de fruits entrent en guerre.').waitFor();
  await ficheRelue.getByText(/Accroche traduite par ChatGPT · original : « ¡Que empiece la guerra! »/).waitFor();
  assert.equal(await radar.getByRole('button', { name: /^(Chercher des séries|Lire )/ }).count(), 0);
  await ficheRelue.getByRole('link', { name: /Another Love/ }).waitFor();
  await ficheRelue.getByText('Au moment de la trahison.').waitFor();
  await ficheRelue.getByText('Une trahison annoncée dès le titre.').waitFor();
  assert.deepEqual(await page.evaluate(() => window.envois), []);
  await ficheRelue.getByRole('button', { name: 'Fermer' }).click();
  await ficheRelue.waitFor({ state: 'hidden' });
  // L'archive passe par le vrai pont et le vrai moteur : la vidéo du relevé y est, avec sa légende.
  const archive = await page.evaluate(() => window.studio.radar.archive());
  assert.equal(archive.profiles.exemple, 'ES');
  assert.ok(archive.rows[0].legende.includes('La guerra de las frutas'));
  // Une seule vidéo gardée : l'écran dit qu'il manque du recul au lieu de laisser croire que rien ne marche.
  await radar.getByRole('button', { name: 'Pépites (0)' }).click();
  await radar.getByText('Pas encore assez de recul', { exact: false }).waitFor();
  // Le suivi vient de radar.sqlite, pas de la mémoire de la page.
  await radar.getByRole('button', { name: 'Suivies (1)' }).click();
  await radar
    .getByRole('region', { name: 'Classement des vidéos' })
    .getByRole('button', { name: /^Suivre/, pressed: true })
    .click();
  await radar.getByRole('button', { name: 'Suivies (0)' }).waitFor();
  await radar.getByRole('button', { name: 'Chaînes (2)' }).click();
  await radar.getByRole('group', { name: 'Langue' }).getByRole('button', { name: 'FR', exact: true }).click();
  const chaines = radar.getByRole('region', { name: 'Chaînes suivies' });
  await chaines.getByRole('link', { name: /@autre/ }).waitFor();
  assert.equal(await chaines.getByRole('link').count(), 1);
  // Sans son fichier, l'accès ne se retrouve pas : un refus le garde.
  const oublier = async (accepter) => {
    await radar.getByRole('button', { name: 'Plus d’actions · accès au Radar' }).click();
    await repondreConfirmation(page, accepter, /^Oublier l’accès au Radar/, () =>
      radar.getByRole('menuitem', { name: 'Oublier l’accès' }).click(),
    );
  };
  await oublier(false);
  assert.ok(await page.evaluate(() => window.studio.radar.lire()));
  await oublier(true);
  await radar.getByText('Importer mon fichier .radar').waitFor();
  assert.equal(await page.evaluate(() => window.studio.radar.lire()), null);
});
