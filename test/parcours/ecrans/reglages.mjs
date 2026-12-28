import assert from 'node:assert/strict';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { repondreConfirmation } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran, attendre, film } from '../commun.mjs';

test('un réglage refusé ne reçoit jamais la confirmation Enregistré', async (page, _downloads, app) => {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.webContents.ipc.handle('studio:stockage:ecrire', () => {
      throw new Error('quota');
    });
  });
  await page.getByRole('button', { name: 'Happy Wan' }).click();
  assert.equal(await page.getByText('Enregistré', { exact: true }).count(), 0);
  assert.match(await page.getByRole('alert').innerText(), /enregistr/);
});

test('annuler le choix du dossier ne confirme aucune écriture', async (page, _downloads, app) => {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Dossier des films' }).click();
  await app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] });
  });
  await page.getByRole('button', { name: 'Changer de dossier' }).click();
  assert.equal(await page.evaluate(() => window.studio.dossier.actuel()), null);
  assert.equal(await page.getByText('Enregistré', { exact: true }).count(), 0);
});

test('le Studio conserve uniquement la référence du dossier choisi et refuse un identifiant périmé', async (page, downloads, app) => {
  const dossierFilm = resolve(downloads, 'Mes films');
  await mkdir(dossierFilm);
  await app.evaluate(({ dialog }, chemin) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [chemin] });
  }, dossierFilm);
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Dossier des films' }).click();
  await page.getByRole('button', { name: 'Changer de dossier' }).click();
  await page.getByRole('button', { name: 'Revenir à Téléchargements' }).waitFor();
  const choix = await page.evaluate(() => window.studio.dossier.actuel());
  assert.deepEqual(Object.keys(choix).sort(), ['id', 'name']);
  assert.equal(choix.name, 'Mes films');
  const recu = await page.evaluate(async (dossier) => {
    const f = window.studio.telechargements;
    const id = await f.ouvrir({ dossier, chemin: 'A/image.png', taille: 3 });
    await f.bloc(id, new Uint8Array([1, 2, 3]));
    return f.terminer(id);
  }, choix.id);
  assert.deepEqual(recu, { id: 1, nom: 'image.png', taille: 3 });
  assert.deepEqual(await readFile(resolve(dossierFilm, 'A/image.png')), Buffer.from([1, 2, 3]));
  await page.reload();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Dossier des films' }).click();
  await page.getByRole('definition').getByText('Mes films', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Revenir à Téléchargements' }).click();
  await page.getByRole('button', { name: 'Revenir à Téléchargements' }).waitFor({ state: 'hidden' });
  await assert.rejects(
    page.evaluate((dossier) => window.studio.telechargements.ouvrir({ chemin: 'ancien.mp4', taille: 0, dossier }), choix.id),
    /Dossier inaccessible/,
  );
  assert.deepEqual(await readdir(downloads), ['Mes films']);
  assert.deepEqual(await readdir(dossierFilm), ['A']);
});

test('une confirmation tardive ne masque pas un échec plus récent et le nouvel essai garde le choix', async (page, _downloads, app) => {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    let count = 0;
    w.webContents.ipc.handle('studio:stockage:ecrire', async (_event, { settings }) => {
      count++;
      if (count === 1)
        return new Promise((resolve) => {
          w.finish = resolve;
        });
      if (count === 2) throw new Error('quota');
      w.written = settings.moteurVideo;
    });
  });
  await page.getByRole('button', { name: 'Happy Wan' }).click();
  await page.getByRole('button', { name: 'Grok' }).click();
  await win.evaluate((w) => w.finish());
  await page.getByRole('alert').waitFor();
  assert.equal(await page.getByText('Enregistré', { exact: true }).count(), 0);
  await page.getByText('Réessayer', { exact: true }).click();
  await page.getByText('Enregistré', { exact: true }).waitFor();
  assert.equal(await win.evaluate((w) => w.written), 'grok');
});

// Un ancien refus des planches ou un délai d’une minute n’ont plus d’écran : gardés, ils abîmeraient chaque vidéo sans recours.
test('les anciens réglages retirés s’effacent au premier choix et le moteur survit au rechargement', async (page) => {
  await page.evaluate(() =>
    window.studio.stockage.ecrire({ settings: { folder: 'Travail', botRefs: false, continuity: false, botTimeout: 2, imgTimeout: 1 } }),
  );
  await page.reload();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Dossier des films', exact: true }).click();
  await page.getByRole('definition').getByText('Téléchargements/Travail', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
  await page.getByRole('button', { name: 'Happy Wan' }).click();
  await attendre(page, async () => (await window.studio.stockage.lire('settings')).settings?.moteurVideo === 'wan');
  const gardes = await page.evaluate(async () => (await window.studio.stockage.lire('settings')).settings);
  assert.equal(gardes.folder, 'Travail');
  for (const cle of ['botRefs', 'continuity', 'botTimeout', 'imgTimeout']) assert.ok(!(cle in gardes), cle);
  await page.reload();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Vidéos', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Happy Wan' }).getAttribute('aria-pressed'), 'true');
  // L'application ne doit pas obtenir d'accès direct aux sites des agents.
  assert.deepEqual(await page.evaluate(() => Object.keys(window.studio.liaison)), ['demander']);
  const violation = await page.evaluate(async () => {
    const blocked = new Promise((resolve) => {
      document.addEventListener('securitypolicyviolation', (e) => resolve(e.effectiveDirective), { once: true });
      setTimeout(() => resolve('aucun refus CSP'), 1500);
    });
    await fetch('https://grok.com/').catch(() => {});
    return blocked;
  });
  assert.equal(violation, 'connect-src');
});

test('consulter les comptes conserve le filtre du journal et effacer les erreurs préserve les autres lignes', async (page) => {
  await page.evaluate(async () => {
    await window.studio.stockage.ecrire({ settings: { grokTab: true }, cal_grok: { send: '#bouton' } });
    await window.seed('state', '__activity', [
      { at: Date.now(), text: 'Vidéo refusée', error: true },
      { at: Date.now(), text: 'Image reçue' },
    ]);
  });
  const button = (name) => page.getByRole('button', { name, exact: true });
  const help = async () => {
    await page.reload();
    await button('Debug').click();
    await page.locator('#tLog').waitFor();
  };
  await help();
  await button('Erreurs (1)').click();
  await button('Comptes').click();
  const comptes = page.locator('section[aria-labelledby="tAcp"]');
  await comptes.getByText(/Choisis un service par étape/).waitFor();
  assert.equal(await comptes.getByRole('button', { name: /^Plus d’actions/ }).count(), 4);
  assert.equal(await comptes.locator('a:visible').count(), 0);
  assert.ok(await page.locator('#tGrok').isVisible());
  assert.equal(await page.locator('#tCal').count(), 0);
  assert.equal(await page.evaluate(async () => (await window.studio.stockage.lire('cal_grok')).cal_grok), undefined);
  assert.ok(await page.locator('#tAcp').isVisible());
  assert.equal(await button('Montrer une réponse sur Claude').count(), 0);
  await button('Debug').click();
  await page.getByText('Vidéo refusée').waitFor();
  assert.equal(await page.getByText('Image reçue').count(), 0);
  await repondreConfirmation(page, true, /^Effacer /, () => button('Effacer').click());
  await button('Erreurs (0)').waitFor();
  assert.ok(await button('Effacer').isDisabled());
  await help();
  await page.getByText('Image reçue').waitFor();
  assert.equal(await page.getByText('Vidéo refusée').count(), 0);
});

test('l’IA choisie dans les réglages écrit l’adaptation et le scénario, avec Claude par défaut sur Mac seulement', async (page) => {
  await page.evaluate(() =>
    window.studio.stockage.ecrire({
      settings: { adaptationWriter: 'claude', writingChoices: { 'changeWriter:chatgpt': { model: 'rapide', effort: 'low' } } },
    }),
  );
  await page.reload();
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: 'Écriture', exact: true }).click();
  const choix = page.getByRole('group', { name: 'IA qui écrit l’histoire' });
  const actif = () => choix.locator('[aria-pressed=true] [id$=-titre]').innerText();
  assert.equal(await actif(), process.platform === 'darwin' ? 'Claude' : 'ChatGPT');
  const comptes = page.locator('section[aria-labelledby="tAcp"]');
  for (const nom of ['ChatGPT', 'Claude']) {
    await choix.getByRole('button', { name: nom }).click();
    assert.match(await page.locator('[aria-labelledby=tWriters]').innerText(), new RegExp(`${nom} adapte la vidéo`));
  }
  await attendre(page, async () => (await window.studio.stockage.lire('settings')).settings.writer === 'claude');
  const saved = await page.evaluate(async () => (await window.studio.stockage.lire('settings')).settings);
  assert.ok(!('adaptationWriter' in saved));
  assert.deepEqual(saved.writingChoices, { 'changeWriter:chatgpt': { model: 'rapide', effort: 'low' } });
  await page.getByRole('button', { name: 'Comptes', exact: true }).click();
  await comptes.getByRole('group', { name: 'Service pour écrire' }).getByRole('button', { name: 'Claude', pressed: true }).waitFor();
  await page.reload();
  await page.getByText('Partir d’une transcription').click();
  await page.evaluate((pkg) => {
    window.requests = [];
    window.simuler = ({ agent, check }, reply) => {
      // Ouvrir « Demande » vérifie d’abord le compte.
      if (check) return reply({ done: true });
      window.requests.push(agent);
      reply({ started: true, stream: true });
      reply({ part: window.requests.length === 1 ? 'Le bateau approche.' : pkg });
      reply({ done: true });
    };
  }, film);
  await page.locator('#cTr').fill('Au bord de la mer');
  await allerEcran(page, 'Demande');
  await page.getByRole('button', { name: /Demander l.adaptation à Claude/ }).click();
  await page.getByText('La proposition de Claude').waitFor();
  await page.getByText(/scénario avec Claude/).waitFor();
  await page.getByRole('button', { name: /Valider l.adaptation/ }).click();
  await page.locator('#tChars').waitFor();
  assert.deepEqual(await page.evaluate(() => window.requests), ['claude', 'claude']);
});

test('une panne de liaison permet de réessayer la liste avant de redémarrer le Studio', async (page) => {
  await page.evaluate(() => {
    // Une réponse illisible suit le même chemin qu’une rupture sans détail.
    window.simuler = (_, reply) => reply({ error: {} });
  });
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: 'Niveau d’écriture', exact: true }).click();
  await page.getByText('Choisir moi-même les modèles').click();
  await page.getByText('Liste des modèles indisponible').waitFor();
  const info = await page.locator('details[open]').innerText();
  assert.match(info, /Réessaie[\s\S]*redémarre ClipClap/i);
  assert.doesNotMatch(info, /Redémarre ClipClap[\s\S]*Réessaie pour/);
});

test('la réflexion dépend du modèle et un changement de forfait ne remplace pas un choix enregistré', async (page) => {
  const button = (name) => page.getByRole('button', { name, exact: true });
  const select = (name) => page.getByRole('combobox', { name, exact: true });
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => {
      window.requests = [];
      window.simuler = (q, reply) => {
        window.requests.push(q);
        const model = q.writing.model || 'a';
        const models = (window.limited ? ['a'] : ['a', 'b']).map((value) => ({ value, name: value }));
        const efforts = model === 'a' ? ['low', 'high'] : ['medium'];
        reply({ done: true, catalog: { plan: 'ChatGPT Plus', models, model, efforts } });
      };
    });
  });
  await page.reload();
  await button('Réglages').click();
  await button('Niveau d’écriture').click();
  await page.getByText('Choisir moi-même les modèles').click();
  const model = select('Modèle pour Modifications');
  const effort = select('Réflexion pour Modifications');
  await effort.selectOption('high');
  await model.selectOption('b');
  await effort.selectOption('medium', { timeout: 2000 });
  assert.equal(await effort.locator('option[value=high]').count(), 0);
  assert.deepEqual(await page.evaluate(() => window.requests), [
    { agent: 'codex-write', check: true, writing: { model: '' } },
    { agent: 'codex-write', check: true, writing: { model: 'b' } },
  ]);
  await attendre(
    page,
    async () => (await window.studio.stockage.lire('settings')).settings.writingChoices['changeWriter:chatgpt']?.effort === 'medium',
  );
  await page.reload();
  await button('Réglages').click();
  await button('Niveau d’écriture').click();
  await page.getByText('ChatGPT Plus · 2 modèles').waitFor();
  assert.equal(await model.inputValue(), 'b');
  assert.equal(await effort.inputValue(), 'medium');
  await page.evaluate(() => {
    window.limited = true;
  });
  await button('Actualiser les modèles').click();
  await page.getByText(/Choix indisponible/).waitFor();
  assert.equal(await model.inputValue(), 'b');
  await model.selectOption('');
  assert.equal(await effort.inputValue(), '');
});
