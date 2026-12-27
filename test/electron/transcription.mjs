import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { lancerElectron, ouvrirProjets } from './lancement.mjs';

// meSpeak 2.0.2 (voix fr, speed 145). Deux phrases synthétiques, chacune complétée par du
// silence jusqu’à 5 s, puis concaténées en MP3 mono 16 kHz 48 kb/s. Les erreurs sont mesurées,
// le test exige l'identité entre les deux lectures et ne présume pas d'une transcription parfaite.
const reference = 'Bonjour et bienvenue dans le studio. Aujourd’hui nous allons faire un film ensemble.';
const ordre = { projet: 'voix', model: 'Qwen3-ASR 1.7B', language: 'french' };
const cle = 'draft:voix';
const initial = 'Première correction';
const electron = createRequire(resolve('desktop/package.json'))('electron');
async function ouvrir(dir, reseau) {
  const app = await lancerElectron({
    executablePath: electron,
    args: [
      resolve('desktop'),
      ...(reseau ? [] : ['--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server']),
      ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    ],
    env: { STUDIO_DONNEES: dir, STUDIO_CONTENU: resolve('.output/studio') },
  });
  if (!reseau)
    await app.evaluate(() => {
      globalThis.fetch = async () => {
        throw new Error('Hors ligne');
      };
    });
  const page = await app.firstWindow();
  await page.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor();
  return { app, page };
}
async function preparer(page) {
  const son = await readFile(process.env.STUDIO_CORPUS ?? 'test/fixtures/voix-fr.mp3');
  await page.evaluate(
    async ({ son, initial, cle }) => {
      const p = window.studio.projets;
      const hash = (b) => crypto.subtle.digest('SHA-256', b);
      const id = new Uint8Array(await hash(await hash(son))).toHex();
      const m = { id, taille: son.length, type: 'audio/mpeg' };
      const k = await p.ouvrir(m);
      if (k) {
        await p.bloc(k, son);
        await p.terminer(k, false);
      }
      await p.valider(
        [
          ['state', cle, JSON.stringify({ id: 'voix', transcript: initial, frames: [], turns: [], phase: 'source' })],
          ['media', cle + ':video', m],
        ],
        'save',
        [],
      );
    },
    { son: new Uint8Array(son), initial, cle },
  );
}
async function lire(page) {
  return JSON.parse(await page.evaluate((c) => window.studio.projets.lire('state', c), cle));
}
async function ouvrirSource(page) {
  await page.evaluate(() => {
    const lire = window.fetch;
    window.fetch = (url, ...args) => {
      if (String(url).includes('/media/')) throw new Error('La fenêtre a chargé tout le média.');
      return lire(url, ...args);
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').click({ timeout: 8000 });
  await page.locator('#cTr').waitFor({ timeout: 5000 });
}
async function observer(page) {
  await page.evaluate(() => {
    window.suivis = [];
    window.studio.transcription.ecouter((s) => window.suivis.push(s));
  });
}
test('annuler ne perd pas le dernier texte et une page ne peut substituer son modèle', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-annuler-'));
  const { app, page } = await ouvrir(dir, false);
  try {
    await preparer(page);
    await page.reload();
    await ouvrirSource(page);
    await page.getByText('Transcrire à nouveau sur cet ordinateur').click();
    assert.equal(await page.getByLabel('Modèle', { exact: true }).count(), 0);
    await page
      .getByText(/automatiquement .*2,55 Go/)
      .first()
      .waitFor({ timeout: 3000 });
    await assert.rejects(
      page.evaluate((o) => window.studio.transcription.lancer({ ...o, model: 'autre/whisper' }), ordre),
      /inconnus/,
    );
    await observer(page);
    await page.evaluate(async (o) => {
      const t = window.studio.transcription;
      const annuler = t.ecouter((s) => {
        if (!s.fin) void t.annuler(o.projet);
      });
      await t.lancer(o);
      await t.annuler(o.projet);
      annuler();
    }, ordre);
    assert.equal((await page.evaluate(() => window.studio.transcription.etat())).fin, 'arret');
    assert.equal((await lire(page)).transcript, initial);
    await page.getByText('Transcrire la vidéo', { exact: true }).click();
    await page.waitForFunction(() => window.suivis.some((s) => s.fin === 'erreur'));
    const message = page.getByText(/Chargement impossible|Transcription indisponible/);
    await message.first().waitFor({ timeout: 5000 });
    assert.equal(await message.count(), 1, 'Une seule consigne doit rester près du bouton de reprise.');
    assert.equal((await lire(page)).transcript, initial);
  } finally {
    await app.close();
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
test('Qwen sans fenêtre puis sans réseau retrouve les mêmes mots et horaires', {
  skip: !process.env.STUDIO_VOIX,
  timeout: 1900000,
}, async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-voix-'));
  let precedent;
  try {
    for (const reseau of [true, false]) {
      let { app, page } = await ouvrir(dir, reseau);
      let pic = 0,
        mesure;
      try {
        if (reseau) {
          await preparer(page);
          await page.reload();
        }
        await ouvrirSource(page);
        await page.getByText('Transcrire à nouveau sur cet ordinateur').click({ timeout: 5000 });
        await observer(page);
        const debut = Date.now();
        mesure = setInterval(
          () =>
            void app
              .evaluate(({ app }) =>
                app
                  .getAppMetrics()
                  .filter((p) => p.type === 'Tab')
                  .reduce((n, p) => n + p.memory.workingSetSize, 0),
              )
              .then((m) => (pic = Math.max(pic, m)))
              .catch(() => {}),
          150,
        );
        await page.getByText('Transcrire la vidéo', { exact: true }).click();
        await page.waitForFunction(() => window.suivis.some((s) => s.stage.startsWith('Chargement du modèle')), {}, { timeout: 12000 });
        if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-voix.png' });
        const isole = await app.evaluate(async ({ webContents }) => {
          const vue = webContents.getAllWebContents().find((w) => w.getURL() === 'studio://app/transcription.html');
          return vue?.executeJavaScript('Boolean(window.voix && !window.studio && !window.atelier && !window.require)');
        });
        assert.equal(isole, true);
        if (reseau) {
          const fenetre = await app.browserWindow(page);
          await fenetre.evaluate((w) => w.destroy());
          const retour = app.waitForEvent('window', { timeout: 15000 });
          await app.evaluate(({ app }) => app.emit('second-instance', {}, [], process.cwd(), {}));
          page = await retour;
          await ouvrirSource(page);
          await page.locator('#cTr').waitFor();
        }
        const suivi = await page.evaluate(async () => {
          const t = window.studio.transcription;
          return new Promise((ok, non) => {
            const timer = setTimeout(() => non(new Error('Transcription sans réponse')), 1800000);
            const verifier = (s) => {
              if (s?.fin) {
                clearTimeout(timer);
                retirer();
                ok(s);
              }
            };
            const retirer = t.ecouter(verifier);
            void t.etat().then(verifier);
          });
        });
        assert.equal(suivi.fin, 'ok', suivi.stage);
        const d = await lire(page);
        console.log(
          JSON.stringify({
            os: process.platform,
            reseau,
            ref: reference,
            ms: Date.now() - debut,
            picKio: pic,
            texte: d.transcript,
            horaires: d.sourceCues,
          }),
        );
        assert.match(d.transcript, /studio/i);
        await page.waitForFunction((t) => document.querySelector('#cTr')?.value === t, d.transcript, { timeout: 6000 });
        assert.ok(d.sourceCues?.length);
        if (precedent) assert.deepEqual(d, precedent);
        precedent = d;
      } finally {
        clearInterval(mesure);
        await app.close();
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
