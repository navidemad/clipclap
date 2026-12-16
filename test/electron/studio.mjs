// Ouvre la coquille Electron réelle (desktop/) sur le build Vite et vérifie ce dont le studio a besoin
// hors de Chrome : origine stable, verrou, IndexedDB, réglages, téléchargements, Whisper, sécurité.
// Prérequis : `bun run build` puis `cd desktop && bun install && bun run build`. Sous Linux sans écran : xvfb-run.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { _electron } from 'playwright';
import { profilTemoin } from './profil.mjs';

const racine = resolve(import.meta.dirname, '..', '..');
const contenu = join(racine, '.output', 'studio');
const electron = createRequire(join(racine, 'desktop', 'package.json'))('electron');
const donnees = mkdtempSync(join(tmpdir(), 'studio-app-'));
const telechargements = join(donnees, 'Téléchargements');

async function lancer({ reseau = false, temoin = false, profil = 'profil', racinePage = contenu, fichier } = {}) {
  const app = await _electron.launch({
    executablePath: temoin ? createRequire(import.meta.url)('./temoin/node_modules/electron') : electron,
    args: [join(racine, 'desktop'), ...(fichier ? [fichier] : []), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: { ...process.env, STUDIO_DONNEES: join(donnees, profil), STUDIO_CONTENU: racinePage, STUDIO_TELECHARGEMENTS: telechargements },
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
  const page = await app.firstWindow();
  const erreurs = [];
  page.on('pageerror', (e) => erreurs.push(String(e)));
  try {
    await page.getByRole('heading', { name: 'Nouveau projet' }).waitFor({ timeout: 30000 });
    return { app, page, erreurs };
  } catch (e) {
    const texte = await page
      .locator('body')
      .innerText({ timeout: 1000 })
      .catch(() => '');
    await app.close();
    throw new Error(`Démarrage du profil ${profil} impossible (${texte.slice(0, 200)}, ${erreurs.join(', ')})`, { cause: e });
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
      verrou: ['studio-local'],
      alerte: null,
      pont: 3,
    });
    assert.deepEqual(erreurs, []);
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
    const win = await app.browserWindow(page);
    await win.evaluate((w) => {
      w.alertes = [];
      w.webContents.ipc.handle('studio:notifier', (_e, message) => {
        w.alertes.push(message);
      });
    });
    for (let i = 0; i < 10; i++) {
      await page.reload();
      await page.getByRole('heading', { name: 'Nouveau projet' }).waitFor();
      await page.evaluate(() => {
        window.arreter = window.studio.outils.ecouter((etat) => window.studio.notifier(etat.etat));
      });
    }
    await win.evaluate((w) => w.webContents.send('studio:outils', { etat: 'prets' }));
    await page.evaluate(() => window.arreter());
    await win.evaluate((w) => w.webContents.send('studio:outils', { etat: 'absents' }));
    // Une commande aller-retour laisse passer les événements précédents.
    await page.evaluate(() => window.studio.version());
    assert.deepEqual(await win.evaluate((w) => w.alertes), ['prets']);
  } finally {
    await app.close();
  }
});

// Les projets et réglages doivent survivre à la fermeture : c'est là que vivent les films en cours.
test('IndexedDB (avec des Blob) et les réglages se relisent au lancement suivant', async () => {
  // Sur Mac et Windows, créer un profil neuf sous 45 avant son tout premier démarrage sous 46.
  const temoin = process.env.STUDIO_PROFIL_45 === '1';
  const profil = 'persistance';
  let { app, page } = await lancer({ temoin, profil });
  try {
    if (temoin) assert.equal(await app.evaluate(() => process.versions.electron), '45.7.0');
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

test('la migration locale conserve les demandes et le profil d’origine sans le réimporter au redémarrage', async () => {
  const profil = 'migration';
  const ancien = mkdtempSync(join(donnees, 'ancien-'));
  writeFileSync(join(ancien, 'studio.html'), '<meta charset="utf-8"><h1>Nouveau projet</h1>');
  const temoin = process.env.STUDIO_PROFIL_45 === '1';
  let { app, page } = await lancer({ profil, racinePage: ancien, temoin });
  try {
    const html = readFileSync(join(racine, 'test/fixtures/conforme.md'), 'utf8');
    await profilTemoin(page, html);
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil }));
  try {
    await page.getByText('Réglages repris', { exact: true }).waitFor();
    assert.equal(await page.locator('nav [data-project]').count(), 3);
    const copie = await page.evaluate(async () => {
      const p = window.studio.projets;
      const m = await p.lire('media', 'draft:ancien:video');
      const fin = await (await fetch('/media/' + m.id, { headers: { Range: 'bytes=-3' } })).text();
      const etat = JSON.parse(await p.lire('state', 'f-101'));
      const dossier = JSON.parse(await p.lire('state', '__outDir'));
      const reglages = await window.studio.stockage.lire('settings');
      await p.supprimer('pkg:f-100');
      return [m.nom, m.modifie, fin, etat.jobs['img:1'].request.id, dossier, reglages.settings.folder, etat.takes];
    });
    assert.deepEqual(copie, ['ma vidéo.mp4', 12, 'fin', 'à retrouver', { name: 'Films' }, 'Travail', ['prise']]);
  } finally {
    await app.close();
  }
  ({ app, page } = await lancer({ profil }));
  try {
    assert.deepEqual(await page.evaluate(() => window.studio.projets.cles('pkgs')), ['f-101']);
    assert.deepEqual(
      await page.evaluate(async () => {
        const req = indexedDB.open('studio-local');
        const db = await new Promise((ok) => {
          req.onsuccess = () => ok(req.result);
        });
        const q = db.transaction('pkgs').objectStore('pkgs').getAllKeys();
        return new Promise((ok) => {
          q.onsuccess = () => {
            db.close();
            ok(q.result);
          };
        });
      }),
      ['f-100', 'f-101'],
    );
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
    await boite.getByText('Restaurer tout le studio', { exact: true }).waitFor();
    if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-archive.png' });
    await page.keyboard.press('Escape');
    await app.evaluate(({ app }, f) => app.emit('open-file', { preventDefault() {} }, f), invalide);
    await boite.getByText(/Lecture impossible/).waitFor();
    assert.equal(await page.evaluate(() => window.pirate), undefined);
    assert.deepEqual(await page.evaluate(() => window.studio.projets.instantane()), []);
    assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
  } finally {
    await app.close();
  }
});

test('le zoom du contenu reste disponible au clavier et survit au redémarrage', async () => {
  const touche = async (window, key) => {
    await window.evaluate((w, keyCode) => {
      w.focus();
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
