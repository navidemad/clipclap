import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import {
  allerImport,
  nouveauProjet,
  ouvrirImport,
  ouvrirProjets,
  repondreConfirmation,
  verifierDiscretion,
} from '../electron/lancement.mjs';
import { filmLong } from '../fixtures/film-long.mjs';
import { comptes, lancer, testStudio as test } from './app.mjs';

const film = await readFile('test/fixtures/conforme.md', 'utf8');

/** Ouvre directement un écran de la création, comme un clic dans la suite d’écrans sous le titre. */
const allerEcran = (page, nom) =>
  page.getByRole('list', { name: 'Écrans de la création' }).getByRole('button', { name: nom, exact: true }).click();

/** Attend qu’une condition lue dans la page soit vraie. `page.waitForFunction` rend la main sur une condition async, même fausse. */
async function attendre(page, condition) {
  const fin = Date.now() + (process.env.CI ? 16000 : 7500);
  while (!(await page.evaluate(condition))) {
    assert.ok(Date.now() < fin, `Condition jamais remplie : ${condition}`);
    await page.waitForTimeout(50);
  }
}

/** Recharge la page comme au lancement suivant : l’app la laisse d’abord finir ses écritures, un rechargement seul les coupe. */
async function relancer(page, app) {
  const win = await app.browserWindow(page);
  await win.evaluate(
    (w) =>
      new Promise((ok) => {
        w.webContents.ipc.handleOnce('studio:fermeture:prete', () => ok());
        w.webContents.send('studio:fermeture');
      }),
  );
  await page.reload();
}

test('Whisper lit un fichier sans taille annoncée sans polluer les erreurs de l’application', async (page) => {
  const script = (await readdir('.output/studio/assets')).find((file) => file.startsWith('asr.worker-'));
  assert.ok(script);
  const warnings = [];
  page.on('console', (message) => {
    if (message.type() === 'warning') warnings.push(message.text());
  });
  await page.context().route('https://**', (route) => route.abort());
  const messages = await page.evaluate(async (file) => {
    // Une réponse du cache sans Content-Length emprunte le même chemin que le téléchargement.
    // Un JSON volontairement invalide doit encore déclencher une vraie erreur après la lecture.
    const model = 'onnx-community/whisper-base';
    const cache = await caches.open('transformers-cache');
    // Ces quatre lectures démarrent en parallèle. Si l'une est absente, son refus réseau peut
    // masquer l’erreur JSON attendue, même après lecture du premier Mo depuis le cache.
    for (const name of ['config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json']) {
      await cache.put(`https://huggingface.co/${model}/resolve/main/${name}`, new Response('!'.repeat(1_000_000)));
    }
    const worker = new Worker(`/assets/${file}`, { type: 'module' });
    const output = [];
    return new Promise((resolve, reject) => {
      worker.onerror = (event) => reject(new Error(event.message));
      worker.onmessage = ({ data }) => {
        output.push(data);
        if (data.error || data.result) {
          worker.terminate();
          resolve(output);
        }
      };
      worker.postMessage({ base: new URL('/lib/', location.href).href, model, pcm: new Float32Array(16000), language: 'french' });
    });
  }, script);
  assert.ok(
    messages.some((m) => m.status?.includes('Chargement du modèle Whisper')),
    JSON.stringify(messages),
  );
  assert.ok(
    messages.some((m) => m.loadedMB === 1),
    'Le volume lu est visible même sans taille totale.',
  );
  assert.match(messages.at(-1).error, /SyntaxError/);
  assert.deepEqual(warnings, []);
});

test('aucun import ne peut partir avant l’ouverture de la base de projets', async (page, _downloads, app) => {
  const win = await app.browserWindow(page);
  await win.evaluate((w) =>
    w.webContents.ipc.handleOnce(
      'studio:projets:active',
      () =>
        new Promise((ok) => {
          w.startDB = ok;
        }),
    ),
  );
  await page.reload();
  await win.evaluate(async (w) => {
    while (!w.startDB) await new Promise((r) => setTimeout(r, 20));
  });
  await page.getByText('Ouverture des projets…').waitFor();
  assert.equal(await page.locator('#departs').count(), 0);
  await win.evaluate((w) => w.startDB(true));
  await importFilm(page, film);
});

test('l’import se ferme au clavier, avec Fermer et au clic extérieur sans conserver le texte abandonné', async (page) => {
  const open = await allerImport(page);
  const modal = page.getByRole('dialog', { name: 'Importer un film ou un scénario IA' });
  for (const method of ['escape', 'fermer', 'voile']) {
    await open.click();
    assert.equal((await modal.getByRole('banner').count()) + (await modal.getByRole('contentinfo').count()), 0);
    const text = modal.locator('textarea');
    assert.equal(await text.inputValue(), '');
    await text.fill('Un essai');
    const close = modal.getByRole('button', { name: 'Fermer', exact: true });
    await close.focus();
    await page.keyboard.press('Shift+Tab');
    assert.ok(await modal.getByRole('button', { name: 'Analyser le texte' }).evaluate((el) => document.activeElement === el));
    await page.keyboard.press('Tab');
    assert.ok(await close.evaluate((el) => document.activeElement === el));
    if (method === 'escape') await page.keyboard.press('Escape');
    if (method === 'fermer') await close.click();
    if (method === 'voile') await page.mouse.click(20, 30);
    await modal.waitFor({ state: 'hidden' });
    assert.equal(await open.evaluate((el) => document.activeElement === el), true);
  }
  assert.equal(await page.locator('nav [data-film]').count(), 0);
});

test('un fichier déposé sur la page reste modifiable, même après un refus', async (page) => {
  const overlay = page.getByText('Dépose ton scénario ou ta sauvegarde', { exact: true });
  const drag = (event, name, type) =>
    page.evaluate(
      ([event, name, type]) => {
        const dataTransfer = new DataTransfer();
        dataTransfer.items.add(new File(['test'], name, { type }));
        window.dispatchEvent(new DragEvent(event, { dataTransfer }));
      },
      [event, name, type],
    );
  // La création ne propose plus l’import, mais un fichier déposé n’importe où l’ouvre toujours.
  await page.locator('#departs').waitFor();
  assert.equal(await page.getByRole('button', { name: 'Importer un film ou un scénario IA', exact: true }).count(), 0);
  await drag('dragenter', 'video.mp4', 'video/mp4');
  assert.equal(await overlay.count(), 0);
  await drag('dragenter', 'film.html', 'text/html');
  await overlay.waitFor();
  await drag('dragleave', 'film.html', 'text/html');
  await overlay.waitFor({ state: 'hidden' });
  await drag('dragover', 'film.md', '');
  await overlay.waitFor();
  const drop = (value) =>
    page.evaluate((text) => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File([text], 'film.md'));
      window.dispatchEvent(new DragEvent('drop', { dataTransfer }));
    }, value);
  await drop('incomplet');
  await overlay.waitFor({ state: 'hidden' });
  await page.locator('#importErr').waitFor();
  const field = page.locator('#importText');
  assert.equal(await field.inputValue(), 'incomplet');
  await drop(film);
  await page.getByText('Modifier le texte').click();
  assert.equal(await field.inputValue(), film);
  await field.fill(film.replace('La Robe Volée', 'Autre titre'));
  await page.getByText('Analyser le texte').click();
  assert.equal(await page.locator('dialog h3').textContent(), 'Autre titre');
});

test('la fin de lecture d’un ancien fichier ne remplace pas une correction plus récente', async (page) => {
  await ouvrirImport(page);
  await page.evaluate(() => {
    File.prototype.text = () =>
      new Promise((resolve) => {
        window.finish = resolve;
      });
  });
  await page.locator('dialog input[type=file]').setInputFiles('test/fixtures/conforme.md');
  await page.locator('#importText').fill('Nouveau texte');
  await page.evaluate(async () => {
    window.finish('Ancien fichier');
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await page.locator('#importText').inputValue(), 'Nouveau texte');
});

test('une écriture refusée conserve le package pour un nouvel essai sans double import', async (page, _downloads, app) => {
  await ouvrirImport(page);
  await page.locator('#importText').fill(film);
  await page.getByText('Analyser le texte').click();
  const win = await app.browserWindow(page);
  await win.evaluate((w) =>
    w.webContents.ipc.handleOnce('studio:projets:valider', () => {
      throw new Error('Écriture interrompue');
    }),
  );
  const confirm = page.getByText('Importer ce scénario');
  await confirm.click();
  await page.locator('dialog [role=alert]').waitFor();
  await page.getByText('Modifier le texte').click();
  assert.equal(await page.locator('#importText').inputValue(), film);
  await page.getByText('Analyser le texte').click();
  await confirm.click();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await page.locator('#tChars').waitFor();
  const count = await page.evaluate(async () => (await window.studio.projets.cles('pkgs')).length);
  assert.equal(count, 1);
});

test('coller une correction au milieu du scénario conserve le reste du texte', async (page) => {
  await ouvrirImport(page);
  const field = page.locator('#importText');
  await field.fill(film);
  const nativePaste = await field.evaluate((input) => {
    const start = input.value.indexOf('La Robe Volée');
    input.setSelectionRange(start, start + 'La Robe Volée'.length);
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', 'Titre corrigé');
    return input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  });
  assert.equal(nativePaste, true);
  await page.keyboard.insertText('Titre corrigé');
  await page.getByText('Analyser le texte').click();
  assert.equal(await page.locator('dialog h3').textContent(), 'Titre corrigé');
});

async function importFilm(page, text, expand = true) {
  await ouvrirImport(page);
  await page.locator('#importText').fill(text);
  await page.getByText('Analyser le texte').click();
  await page.getByText('Importer ce scénario').click();
  await page.locator('dialog[open]').waitFor({ state: 'hidden' });
  await page
    .getByRole('button', { name: 'Voir tout le film' })
    .or(page.getByRole('button', { name: 'Aperçu TikTok', exact: true }))
    .first()
    .waitFor();
  const tools = page.getByRole('button', { name: 'Voir tout le film' });
  if (!expand) return;
  if (await tools.isVisible()) await tools.click();
  await page.getByRole('button', { name: 'Aperçu TikTok', exact: true }).waitFor();
}

// Le Kit UI s'ouvre depuis Debug : un créateur n'en a pas l'usage dans la barre latérale.
async function lienKit(page) {
  await page.getByRole('button', { name: 'Debug', exact: true }).click();
  return page.getByRole('link', { name: 'ouvrir le Kit UI' });
}

test('la copie manuelle reste utilisable quand le presse-papiers est indisponible', async (page) => {
  await importFilm(page, film);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  await page
    .getByRole('button', { name: /Plus d’actions · Image de départ/ })
    .first()
    .click();
  await page.getByRole('menuitem', { name: 'Copier la consigne' }).click();
  const zone = page.locator('#detail textarea[id^=prompt-]').first();
  await zone.waitFor();
  assert.ok(await zone.evaluate((el) => el.value.length > 0 && el.selectionStart === 0 && el.selectionEnd === el.value.length));
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-copie.png' });
});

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

test('la scène de l’aperçu survit à la fermeture mais ne passe pas dans un autre film', async (page) => {
  await importFilm(page, film);
  const preview = page.getByRole('button', { name: 'Aperçu TikTok', exact: true });
  await preview.click();
  await page.locator('[aria-label="Scènes du film"] button').last().click();
  const edit = page.getByText('Travailler sur la scène 3');
  await edit.click();
  await page.waitForFunction(() => document.querySelector('#detail')?.contains(document.activeElement));
  await preview.click();
  await edit.click();
  await importFilm(page, film.split('## SCÈNE 2')[0]);
  await preview.click();
  assert.match(await page.locator('dialog[open]').innerText(), /Travailler sur la scène 1/);
});

test('remplacer une planche ne doit pas relire tous les packages de la bibliothèque', async (page, _downloads, app) => {
  await importFilm(page, film);
  await page.locator('#tChars').waitFor();
  const win = await app.browserWindow(page);
  await win.evaluate((w) => {
    w.scans = 0;
    w.webContents.ipc.handle('studio:projets:cles', (_e, nom) => {
      if (nom === 'pkgs') w.scans++;
      return [];
    });
  });
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const blob = await new Promise((r) => canvas.toBlob(r));
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([blob], 'planche.png', { type: 'image/png' }));

    document
      .querySelector('#tChars')
      .closest('section')
      .querySelector('article > button')
      .dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true }));
  });
  await page.getByText('ajoutée à la main', { exact: true }).first().waitFor();
  assert.equal(await win.evaluate((w) => w.scans), 0);
});

test('deux imports au même titre et au même stade restent identifiables sans survol', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film);
  await ouvrirProjets(page);
  const labels = await page.locator('nav[aria-label=Projets] [data-project]').allInnerTexts();
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0], labels[1]);
  assert.doesNotMatch(labels.join(' '), /[0-9a-f]{8}/);
  assert.match(await page.locator('nav [data-project]').first().getAttribute('title'), /[0-9a-f]{8}/);
});

test('consulter la structure ne remplit pas le scénario et la reprise exige une planche du même nom', async (page) => {
  await ouvrirImport(page);
  await page.getByText('Voir un exemple de structure').click();
  assert.equal(await page.locator('#importText').inputValue(), '');
  assert.ok(await page.getByRole('button', { name: 'Analyser le texte' }).isDisabled());
  await page.keyboard.press('Escape');
  await importFilm(page, film);
  const reuse = page.getByText('Réutiliser les planches d’un autre film');
  assert.equal(await reuse.count(), 0);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    await window.seed('media', id + ':char:MAELLE', blob);
  });
  await importFilm(page, film);
  await reuse.click();
  const sources = page.getByLabel('Copier les planches manquantes depuis');
  assert.equal(await sources.locator('option').count(), 2);
  await sources.selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Copier les planches de même nom' }).click();
  await page.getByText('Tu pourras réutiliser ces planches', { exact: false }).waitFor();
  assert.equal(await reuse.count(), 0);
});

test('copier une planche qui retirerait une image du film demande l’accord', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  const premier = await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('media', id + ':char:MAELLE', await window.studioDemo.image('Maëlle'));
    return id;
  });
  await importFilm(page, film);
  await page.evaluate(async (premier) => {
    const second = (await window.studio.projets.cles('pkgs')).find((id) => id !== premier);
    await window.seed('media', second + ':scene:1', await window.studioDemo.image('Décor'));
  }, premier);
  // Changer de page puis rouvrir le film le plus récent relit ses médias. La page Projets, elle, n’a aucun film ouvert.
  await ouvrirProjets(page);
  await page.locator('nav [data-film]').first().click();
  await page.getByText('Réutiliser les planches d’un autre film').click();
  await page.getByLabel('Copier les planches manquantes depuis').selectOption({ index: 1 });
  const copier = page.getByRole('button', { name: 'Copier les planches de même nom' });
  const accord = page.getByRole('dialog', { name: 'Ajouter la planche' });
  const planche = () =>
    page.evaluate(async () => (await window.studio.projets.cles('media')).filter((cle) => cle.endsWith(':char:MAELLE')).length);
  await copier.click();
  assert.match(await accord.innerText(), /perdra l’image de la scène 1, faite sans cette planche/);
  assert.doesNotMatch(await accord.innerText(), /actuelle/);
  await accord.getByRole('button', { name: 'Annuler' }).click();
  await accord.waitFor({ state: 'hidden' });
  assert.equal(await planche(), 1);
  await copier.click();
  await accord.getByRole('button', { name: 'Ajouter la planche' }).click();
  await page.getByText('Tu pourras réutiliser ces planches', { exact: false }).waitFor();
  assert.equal(await planche(), 2);
});

test('les repères de la liste vide expliquent le classement sans proposer de faux projets', async (page) => {
  const picker = page.getByRole('button', { name: 'Projets', exact: true });
  assert.equal(await page.locator('nav[aria-label=Projets]').isVisible(), false);
  assert.equal(await picker.evaluate((el) => getComputedStyle(el).cursor), 'pointer');
  await page.getByRole('button', { name: 'Adapter un lien TikTok' }).click();
  assert.notEqual(
    await page.getByRole('button', { name: 'Récupérer', exact: true }).evaluate((el) => getComputedStyle(el).cursor),
    'pointer',
  );
  const nav = await ouvrirProjets(page);
  assert.deepEqual(await nav.getByRole('heading').allTextContents(), ['À toi de jouer', 'En cours', 'Terminés']);
  assert.deepEqual(await nav.getByRole('button').allInnerTexts(), ['Nouveau projet']);
  assert.equal(await nav.locator('[data-project]').count(), 0);
  await importFilm(page, film);
  await ouvrirProjets(page);
  await nav.locator('[data-project]').waitFor();
  assert.doesNotMatch(await nav.innerText(), /En cours|Terminés/);
});

test('renommer puis supprimer un film préserve son homonyme et les médias de celui-ci', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film);
  const nav = page.locator('nav[aria-label=Projets]');
  const rows = nav.locator('[data-project]');
  const supprimer = nav.getByRole('button', { name: /^Supprimer/ });
  await ouvrirProjets(page);
  await nav
    .getByRole('button', { name: /^Renommer/ })
    .first()
    .click();
  await page.getByLabel('Nom du projet').fill('Ma version courte');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await rows.filter({ hasText: 'Ma version courte' }).waitFor();
  await page.evaluate(async () => {
    for (const id of await window.studio.projets.cles('pkgs')) await window.seed('media', id + ':video:1', new Blob(['clip']));
  });
  await page.reload();
  await ouvrirProjets(page);
  await rows.filter({ hasText: 'Ma version courte' }).click();
  await page.locator('h1', { hasText: 'Ma version courte' }).waitFor();
  for (const choice of ['Annuler', 'Supprimer']) {
    await ouvrirProjets(page);
    await supprimer.first().click();
    await page.locator('dialog[open]').getByRole('button', { name: choice }).click();
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    assert.equal(await rows.count(), choice === 'Annuler' ? 2 : 1);
  }
  await page.reload();
  await ouvrirProjets(page);
  assert.equal(await rows.count(), 1);
  assert.match(await rows.first().innerText(), /1\/3 vidéos/);
  await rows.first().click();
  await page.locator('#tFilm').waitFor();
  const media = await page.evaluate(() => window.studio.projets.cles('media'));
  assert.equal(media.length, 1);
});

test('un second studio ne peut écraser le film avec une copie périmée et reprend après fermeture', async (page) => {
  await importFilm(page, film);
  const [other] = await Promise.all([page.context().waitForEvent('page'), (await lienKit(page)).click()]);
  await other.waitForURL('studio://app/kit.html');
  // Un ancien contexte en cours de fermeture peut retenir brièvement le verrou.
  await other.evaluate(() => {
    void navigator.locks.request('clipclap', () => new Promise((ok) => setTimeout(ok, 500)));
  });
  await page.reload();
  await page.locator('nav [data-film]').first().waitFor({ state: 'attached', timeout: 3000 });
  // La seconde fenêtre partage la session sans recevoir le pont privilégié. Elle prend le verrou au rechargement.
  await other.evaluate(() => {
    void navigator.locks.request('clipclap', () => new Promise(() => {}));
  });
  await page.reload();
  assert.match(await page.getByRole('alert').innerText(), /autre fenêtre/);
  assert.equal(await page.locator('#departs').count(), 0);
  await other.close();
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#tChars').waitFor();
});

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

test('la lecture se poursuit entre deux clips consécutifs même si le premier lecteur est remplacé', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const n of [1, 2]) await window.seed('media', id + ':video:' + n, new Blob(['clip' + n]));
    window.played = [];
    HTMLMediaElement.prototype.play = function () {
      window.played.push(this.src);
      if (window.played.length === 1)
        return new Promise((_, reject) => {
          window.rejectPrevious = reject;
        });
      return Promise.resolve();
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#detail video').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Aperçu TikTok', exact: true }).click();
  await page.getByText('Lire le film', { exact: true }).click();
  await page.locator('dialog[open] video').dispatchEvent('ended');
  await page.getByText('Travailler sur la scène 2').waitFor();
  const distinct = await page.evaluate(() => new Set(window.played).size);
  await page.evaluate(async () => {
    window.rejectPrevious(new Error('interrompu'));
    await new Promise(requestAnimationFrame);
  });
  assert.equal(await page.getByText('Pause', { exact: true }).isVisible(), true);
  assert.equal(distinct, 2);
  await page.getByText('Pause', { exact: true }).click();
  await page.getByText('Scène précédente', { exact: true }).click();
  assert.equal(await page.evaluate(() => window.played.length), 2);
});

test('un film à une scène reste au singulier de l’import à la frise', async (page) => {
  await ouvrirImport(page);
  await page.locator('dialog input[type=file]').setInputFiles('test/fixtures/claude-decembre.html');
  const confirm = page.getByText('Importer ce scénario');
  await confirm.waitFor();
  assert.match(await page.locator('dialog[open]').innerText(), /1 scène, 6 s/);
  await confirm.click();
  await page.getByRole('button', { name: 'Voir tout le film' }).click();
  await page.locator('#tFilm').waitFor();
  assert.match(await page.locator('body').innerText(), /Importé : 1 scène, 1 personnage\b/);
  assert.match(await page.locator('#tFilm + span').innerText(), /1 scène · Durée prévue : 6 s/);
});

test('la frise et le détail suivent le clip reçu après réouverture, les scènes restantes gardent la durée prévue', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('media', id + ':video:1', new Blob(['clip']));
    await window.seed('state', id, { jobs: {}, exported: true, clipSeconds: { 'video:1': 4.25 } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#detail video').first().waitFor({ state: 'attached' });
  assert.match(await page.locator('#tFilm + span').innerText(), /3 scènes · Durée prévue : 22 s · Estimée : 20,25 s/);
  // Le dossier d’un export précédent reste sur disque mais lancer son script assemblerait un film incomplet.
  // Tant qu’une vidéo manque, l’export reste fermé et aucun écran ne propose ce script.
  assert.equal(await page.getByText(/montage\.(sh|bat)|montage manuel/).count(), 0);
  assert.equal(
    await page
      .getByRole('list', { name: 'Étapes du film' })
      .getByRole('button', { name: /Montage/ })
      .count(),
    0,
  );
  assert.equal(await page.locator('#tScene + span').innerText(), '4,25 s');
  assert.match(await page.locator('[aria-label="Scènes"] button').first().getAttribute('aria-label'), /Scène 1, 4,25 s/);
});

test('dès l’ouverture, le créateur peut choisir sa source et repartir de zéro sans perdre le brouillon', async (page) => {
  // Quatre portes d’entrée à égalité : aucune ne se cache derrière une autre.
  assert.equal(await page.locator('#departs button').count(), 4);
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'cTr');
  await page.locator('#cTr').fill('Mais où est passée ma clé ?');
  await page.locator('#cTr').blur();
  const project = page.locator('nav[aria-label=Projets] [data-project]');
  await page.locator('nav [data-film]').waitFor();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Partir d’une transcription' }).waitFor();
  await page.reload();
  await page.locator('#departs').waitFor();
  await ouvrirProjets(page);
  await project.click();
  await page.locator('#cTr').waitFor();
  assert.equal(await page.locator('#cTr').inputValue(), 'Mais où est passée ma clé ?');
});

test('un brouillon rouvert revient à l’écran quitté, et revenir en arrière garde chaque choix', async (page) => {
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
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').click();
  await page.getByRole('heading', { name: 'Choisis la durée' }).waitFor();
  assert.equal(await bouton('90 à 110 s').getAttribute('aria-pressed'), 'true');
  await bouton('Retour').click();
  assert.equal(await bouton('Stable').getAttribute('aria-pressed'), 'true');
  await bouton('Retour').click();
  assert.equal(await bouton('Suspense').getAttribute('aria-pressed'), 'true');
  await bouton('Retour').click();
  assert.match(await page.getByRole('region', { name: 'Personnage choisi' }).innerText(), /Verre/);
  await bouton('Retour').click();
  await bouton('Retour').click();
  // Regarder un autre point de départ n’efface pas l’idée.
  await bouton('Partir d’une transcription').click();
  await bouton('Retour').click();
  await bouton('Partir d’une idée').click();
  assert.equal(await page.getByLabel('Ton idée de film').inputValue(), 'Une patineuse vend ses patins');
});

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
  await page.getByRole('button', { name: 'Reprendre la production' }).click();
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Visuels/);
  // L’histoire est une page : le bandeau la montre comme étape ouverte, et tout s’y lit sans onglet.
  await steps.getByRole('button', { name: /Histoire/ }).click();
  const histoire = page.getByRole('region', { name: 'Histoire', exact: true });
  await histoire.waitFor();
  assert.equal(await modal.count(), 0);
  assert.doesNotMatch(await contenu.innerText(), /Ce brouillon est différent/);
  assert.match(await steps.locator('[aria-current=step]').innerText(), /Histoire/);
  assert.equal(await page.getByRole('navigation', { name: /Onglets/ }).count(), 0);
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
  await histoire.getByRole('button', { name: 'Reprendre la production' }).click();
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

// La largeur par défaut dépend de l’écran : un essai qui la contrôle la choisit d’abord.
async function largeurRail(page, action) {
  const bouton = page.getByRole('button', { name: `${action} la barre latérale`, exact: true });
  if (await bouton.count()) await bouton.click();
}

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
  const titre = await header.locator('h1').boundingBox();
  const etapes = await header.getByRole('list', { name: 'Étapes du film' }).boundingBox();
  assert.ok(Math.abs(etapes.y - titre.y) < titre.height, 'les étapes restent sur la ligne du titre');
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

test('la file ouverte sur place ne montre que les étapes de son film', async (page) => {
  await importFilm(page, film);
  await importFilm(page, film.replace('La Robe Volée', 'Un autre film'));
  const file = page.getByRole('region', { name: 'Avancement' });
  const deplier = file.getByRole('button', { name: 'Déplier la file' });
  await deplier.press('Enter');
  const etapes = file.getByRole('region', { name: 'Étapes récentes' });
  assert.match(await etapes.innerText(), /Scénario importé : Un autre film/);
  assert.doesNotMatch(await etapes.innerText(), /La Robe Volée/);
  // La file s’ouvre en place : aucune fenêtre ne recouvre le film, et le même bouton la replie.
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await page.keyboard.press('Enter');
  await etapes.waitFor({ state: 'hidden' });
  assert.equal(await deplier.evaluate((el) => document.activeElement === el), true);
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').filter({ hasText: 'La Robe Volée' }).click();
  await page.getByRole('heading', { level: 1, name: 'La Robe Volée' }).waitFor();
  await deplier.click();
  assert.match(await etapes.innerText(), /Scénario importé : La Robe Volée/);
  assert.doesNotMatch(await etapes.innerText(), /Un autre film/);
});

test('un film publié garde son nom et le bandeau ouvre son dossier, sans chemin venu de la page', async (page, sortie, app) => {
  await importFilm(page, film);
  const ouvertures = () => app.evaluate(({ shell }) => shell.openPath.ouvertures);
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await page.getByRole('button', { name: /^Ouvrir le dossier du film/ }).click();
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
  await page.getByRole('button', { name: /^Ouvrir le dossier du film/ }).click();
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

test('la durée et les deux états restent lisibles même pour la scène la plus courte', async (page) => {
  await importFilm(page, film);
  const scene = page.getByRole('group', { name: 'Scènes', exact: true }).getByRole('button').first();
  const image = await scene.getByText('Image', { exact: true }).boundingBox();
  const video = await scene.getByText('Vidéo', { exact: true }).boundingBox();
  const duration = await scene.getByText(/^6 s$/).boundingBox();
  assert.equal(image.y, video.y, 'les états se comparent sur la même ligne');
  assert.ok(duration.y + duration.height <= video.y, 'la durée reste au-dessus des états');
  const filmTitle = await page.locator('#tFilm').boundingBox();
  const preview = await page.getByRole('button', { name: 'Aperçu TikTok' }).boundingBox();
  assert.ok(preview.y <= filmTitle.y + filmTitle.height, 'un chemin long ne repousse pas l’aperçu à la ligne');
  assert.match(await page.locator('section[aria-labelledby=tFiles]').innerText(), /Téléchargements/);
});

test('sur un film long le choix depuis une tâche rend la scène visible dans la frise sans prendre le focus', async (page) => {
  await importFilm(page, filmLong(film));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const who of ['MAELLE', 'INES']) await window.seed('media', id + ':char:' + who, sheet);
    await window.seed('state', id, { jobs: { 'img:9': { st: 'err', err: 'Image non reçue.' } } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const strip = page.getByRole('group', { name: 'Frise du film' });
  assert.equal(await strip.getByRole('button').count(), 12);
  await page.getByRole('button', { name: 'Voir la scène · Image de départ, scène 9' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'thumb-img:9' || document.activeElement?.id === 'action-img:9');
  const shot = strip.getByRole('button', { pressed: true });
  assert.match(await shot.getAttribute('aria-label'), /^Scène 9,/);
  assert.match(await shot.getAttribute('aria-label'), /Image : échec/i);
  assert.ok(await shot.locator('.badge svg').count());
  await page.getByRole('button', { name: 'À régler (1)', exact: true }).press('Enter', { timeout: 3000 });
  assert.equal(await strip.getByRole('button').count(), 1);
  await shot.press('Home');
  assert.match(await shot.getAttribute('aria-label'), /^Scène 9,/);
  await page.getByRole('button', { name: 'Toutes (12)' }).click();
  assert.equal(await strip.getByRole('button').count(), 12);
  const retry = 'Réessayer l’image 9';
  assert.equal(await page.locator('[aria-label="À régler"]').getByRole('button', { name: retry }).count(), 1);
  assert.equal(await page.locator('#detail').getByRole('button', { name: 'Réessayer · Image de départ, scène 9' }).count(), 1);
  const group = page.getByRole('button', { name: 'Générer 12 images et la miniature' });
  const hint = await group.getAttribute('aria-describedby');
  assert.ok(hint);
  assert.match(await page.locator('#' + hint).innerText(), /scène 9/);
  const bounds = await strip.boundingBox(),
    box = await shot.boundingBox();
  assert.ok(box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width, 'la scène en panne doit être entièrement visible');
});

test('les actions restent dans leur carte et le menu de scène reste dans la fenêtre', async (page) => {
  await importFilm(page, film);
  await page.locator('#detail [aria-haspopup=menu]').first().click();
  const menu = await page.locator('#detail [role=menu]:visible').boundingBox();
  assert.ok(menu.x + menu.width <= (await page.evaluate(() => innerWidth)), 'le menu ne doit pas obliger à faire défiler la page de côté');
  await page.keyboard.press('Escape');
  const strip = page.getByRole('group', { name: 'Frise du film' });
  const first = strip.getByRole('button').first();
  await first.focus();
  await page.keyboard.press('End');
  assert.equal(await strip.getByRole('button').last().getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Tab');
  assert.ok(await strip.evaluate((el) => !el.contains(document.activeElement)));
  await page.keyboard.press('Shift+Tab');
  assert.ok(
    await strip
      .getByRole('button')
      .last()
      .evaluate((el) => el === document.activeElement),
  );
  assert.ok(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth), 'les trois scènes tiennent côte à côte');
  await ouvrirMiniature(page);
  const mini = page.locator('#job-mini');
  const edge = await mini.boundingBox();
  const dessiner = await mini.locator('#action-mini').boundingBox();
  assert.ok(dessiner.x + dessiner.width <= edge.x + edge.width, 'l’action de la miniature ne doit pas déborder du studio');
  assert.ok(dessiner.y + dessiner.height <= (await page.evaluate(() => innerHeight)), 'l’action principale se voit sans défiler');
});

test('au clavier la source explique le bouton inactif et le film importé reprend le focus', async (page) => {
  await page.getByRole('button', { name: 'Adapter un lien TikTok' }).click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'cUrl');
  const get = page.getByRole('form', { name: 'Vidéo source' }).getByRole('button', { name: 'Récupérer' });
  assert.ok(await get.isDisabled());
  const hint = await get.getAttribute('aria-describedby');
  assert.ok(hint);
  assert.match(await page.locator('#' + hint).innerText(), /Colle.*TikTok/);
  await page.locator('#cUrl').fill('https://www.tiktok.com/@demo/video/1');
  assert.ok(await get.isEnabled());
  assert.equal(await get.getAttribute('aria-describedby'), null);
  await importFilm(page, film, false);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H1');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('main').evaluate((el) => el.contains(document.activeElement)));
});

test('une vidéo qui arrive sans pouvoir être copiée ne déplace ni la frise ni la scène choisie', async (page, downloads) => {
  // Une vidéo se reçoit pendant que le créateur vise une autre scène : le rappel de copie poussait la frise de 36 px sous sa souris.
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2'])
      await window.seed('media', id + ':' + key, await window.studioDemo.image(key));
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('list', { name: 'Étapes du film' }).getByText('4/5', { exact: true }).waitFor();
  await page.getByRole('button', { name: /^Scène 1,/ }).click();
  const video = page.locator('#detail').getByRole('button', { name: /^Ajouter la vidéo, scène 1/ });
  await video.waitFor();
  const hauteurs = () =>
    page.evaluate(() =>
      ['[aria-label="Frise du film"]', '#detail'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top + scrollY)),
    );
  const avant = await hauteurs();
  // Un fichier à la place du dossier de sortie : la copie échoue comme sur un disque refusé.
  await rm(downloads, { recursive: true });
  await writeFile(downloads, '');
  await video.evaluate(async (el) => {
    window.studioDemo.drop(el, await window.studioDemo.video(undefined, undefined, 0.5));
  });
  const etape = page.getByRole('region', { name: 'Étape en cours' });
  await etape.getByText('Copie à terminer', { exact: true }).waitFor();
  assert.deepEqual(await hauteurs(), avant);
});

test('au montage le titre se retrouve en entier et refaire une vidéo exige un accord', async (page) => {
  const title = 'La robe volée et le mystère des trois témoins qui avaient tout vu depuis leur fenêtre';
  await importFilm(page, film.replace('La Robe Volée', title));
  await seedImages(page);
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
  // Un seul geste à l’écran : les contrôles détaillés attendent, repliés.
  await finish.getByRole('button', { name: 'Demander à l’IA de vérifier' }).waitFor();
  assert.equal(await finish.getByRole('button', { name: /^Contrôle qualité/ }).count(), 0);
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
  // Images validées : Visuels montre tout sur une page, ouverte sur la première image, sans onglets à parcourir.
  await progress.getByRole('button', { name: /3 Visuels/ }).click();
  const fiche = page.getByRole('region', { name: 'Visuel choisi' });
  assert.match(await fiche.innerText(), /Scène 1/);
  assert.equal(await onglets.count(), 0);
  await page.getByRole('button', { name: /^Maëlle/ }).click();
  assert.match(await fiche.innerText(), /Maëlle/);
  await progress.getByRole('button', { name: /5 Montage/ }).click();
  await play.waitFor();
  await page.getByRole('button', { name: /terminée 4 Animation/ }).press('Enter');
  // Toutes les actions de la scène sont des boutons : rien ne se cache dans un menu à cette étape.
  await page.locator('#detail').getByRole('button', { name: 'Comparer une variante' }).waitFor();
  assert.equal(await page.locator('#detail [aria-haspopup=menu]').count(), 0);
  const top = await page.locator('header.sticky').first().boundingBox();
  const detail = await page.locator('#detail').boundingBox();
  assert.ok(
    detail.y >= top.y + top.height && detail.y + detail.height <= (await page.evaluate(() => innerHeight)),
    'la scène reste entièrement visible sous le bandeau',
  );
  await page.getByRole('button', { name: 'Retour au montage' }).press('Enter');
  await play.waitFor();
  const manuel = finish.getByText('Régler moi-même', { exact: true });
  await manuel.click();
  for (const name of [/^Contrôle qualité/, 'Caler les sous-titres du film']) {
    const btn = finish.getByRole('button', { name, exact: true });
    const hint = await btn.getAttribute('aria-describedby');
    assert.ok(hint);
    assert.ok((await finish.locator('[id="' + hint + '"]').innerText()).length > 10);
  }
  await page.locator('#nextStep').click();
  assert.match(await onglets.locator('[aria-current=step]').innerText(), /Export/);
  // La miniature se règle dans Visuels : l’export ne garde pas une carte qui renvoie ailleurs.
  assert.equal(await page.locator('#job-mini').count(), 0);
  await onglets.getByRole('button', { name: /Montage/ }).click();
  const verify = finish.getByRole('button', { name: 'Contrôle qualité', exact: true });
  await manuel.click();
  await finish.getByText('3 vidéos à vérifier', { exact: true }).waitFor();
  const strip = page.getByRole('group', { name: 'Frise du film' });
  assert.ok(await strip.evaluate((el) => el.clientWidth >= el.scrollWidth), 'les trois vidéos tiennent sans défilement');
  const h1 = page.locator('h1');
  assert.match(await h1.innerText(), /fenêtre/);
  // Le bandeau garde une ligne pour laisser la place au film : un titre long se coupe, son infobulle le donne en entier.
  assert.equal(await h1.getAttribute('title'), title);
  assert.ok(await h1.evaluate((el) => el.clientHeight < 2 * parseFloat(getComputedStyle(el).lineHeight)), 'le titre tient sur une ligne');
  // Atteindre le bas du calage ne doit pas faire perdre la scène de vue.
  await strip.getByRole('button', { name: /^Scène 1,/ }).press('Enter');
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
  await verify.click();
  await page.getByRole('button', { name: 'Refaire la vidéo de la scène 2' }).click();
  const confirm = page.getByRole('dialog', { name: 'Nouvelle génération' });
  assert.match(await confirm.innerText(), /Vidéo, scène 2/);
  assert.match(await confirm.innerText(), /une génération de plus/);
  await page.keyboard.press('Escape');
  await confirm.waitFor({ state: 'hidden' });
  await page.getByRole('dialog', { name: 'Contrôle qualité' }).waitFor();
});

test('ouvrir les comptes depuis le bas du film ramène aux premières consignes', async (page) => {
  // Sur un grand écran le film tient sans défiler, et ce test ne prouverait plus rien.
  await page.setViewportSize({ width: await page.evaluate(() => innerWidth), height: 800 });
  await importFilm(page, film);
  await page.locator('#tFiles').scrollIntoViewIfNeeded();
  assert.ok(await page.evaluate(() => window.scrollY > 0));
  await page.getByRole('button', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: 'Comptes', exact: true }).click();
  await page.locator('#tGrok').waitFor();
  assert.equal(await page.locator('#tCal').count(), 0, 'Aucun calibrage de page en mode ACP');
  assert.equal(await page.evaluate(() => window.scrollY), 0);
});

// La miniature se règle dans son studio, onglet de Visuels ouvert dès les planches.
async function ouvrirMiniature(page) {
  await page.getByRole('navigation', { name: 'Onglets : Visuels' }).getByRole('button', { name: 'Miniature', exact: true }).click();
  await page.locator('#job-mini').waitFor();
}

const grande = (page) => page.getByRole('group', { name: 'Miniature en grand' }).locator('img').first();
const versions = (page) => page.getByRole('group', { name: 'Versions', exact: true });

async function seedImages(page) {
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3', 'mini'])
      await window.seed('media', id + ':' + key, blob);
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  // L’ancien écran reste cliquable pendant la relecture du film, qui choisit ensuite l’onglet. Sur une machine lente,
  // un clic donné avant serait annulé : attendre que l’étape Visuels compte les cinq images ajoutées.
  await page.getByRole('list', { name: 'Étapes du film' }).getByText('5/5', { exact: true }).waitFor();
}

test('au montage, la file et le bandeau signalent une miniature en échec et mènent à son remède', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3']) await window.seed('media', id + ':' + key, blob);
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: { mini: { st: 'err', err: 'Image non reçue. Réessaie la miniature.' } } });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
  // Au montage aussi, la file de production reste en bas avec la cause : rien n’attend sans être vu.
  const file = page.getByRole('region', { name: 'Avancement' });
  await file.getByLabel('À régler', { exact: true }).getByText('Miniature TikTok').waitFor();
  await file.getByRole('button', { name: 'Replier la file' }).click();
  const badge = page.locator('header').getByRole('button', { name: '1 tâche attend ton intervention · Voir la première', exact: true });
  assert.equal(await badge.innerText(), '1 à régler');
  // Même repliée, la file se rouvre depuis le bandeau et le focus arrive sur le premier remède.
  await badge.click();
  await page.waitForFunction(() => !!document.activeElement?.closest('[aria-label="À régler"]'));
  assert.match(await page.evaluate(() => document.activeElement.textContent), /Réessayer|Voir/);
  // Même au montage, « Voir » ouvre le studio de miniatures : la seule place où la régler. En sortir rend le montage.
  await file.getByRole('button', { name: 'Voir · Miniature TikTok' }).click();
  await page.locator('#job-mini').waitFor();
  await page.getByRole('button', { name: 'Retour au montage' }).click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
});

test('remplacer une planche sur un film fini annonce ce qu’il perd, puis l’ancienne se reprend dans les prises', async (page) => {
  await importFilm(page, film);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3', 'mini'])
      await window.seed('media', id + ':' + key, await window.studioDemo.image(key));
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: {} });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'Lecture du montage' }).waitFor();
  await page.getByRole('button', { name: /3 Visuels/ }).click();
  await page.getByRole('button', { name: /^Inès/ }).click();
  const fiche = page.getByRole('region', { name: 'Visuel choisi' });
  const grand = fiche.locator('button[id^="thumb-"] img');
  const avant = await grand.evaluate((img) => img.src);
  const deposer = () =>
    fiche.locator('input[type=file]').evaluate(async (input) => {
      const data = new DataTransfer();
      data.items.add(await window.studioDemo.image('Nouvelle Inès', '#259984'));
      input.files = data.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await deposer();
  const accord = page.getByRole('dialog', { name: 'Remplacer cette image' });
  assert.match(await accord.innerText(), /les vidéos des scènes 2 et 3 et la miniature/);
  // Refuser ne touche à rien : le film garde sa planche et toutes ses vidéos.
  await page.keyboard.press('Escape');
  await accord.waitFor({ state: 'hidden' });
  assert.equal(await grand.evaluate((img) => img.src), avant);
  await page.getByRole('button', { name: 'Retour au montage' }).waitFor();
  await deposer();
  await accord.getByRole('button', { name: 'Remplacer l’image' }).click();
  await accord.waitFor({ state: 'hidden' });
  const onglets = page.getByRole('navigation', { name: 'Onglets : Visuels' });
  await onglets.waitFor();
  const prises = await page.evaluate(async () =>
    (await window.studio.projets.cles('media')).filter((cle) => cle.includes(':take:')).map((cle) => cle.split(':').slice(3).join(':')),
  );
  assert.deepEqual(prises.sort(), ['char:INES', 'mini', 'scene:2', 'scene:3', 'video:2', 'video:3']);
  // Le film repasse en production. C’est là qu’on regrette : l’ancienne planche doit se reprendre sans attendre la suite.
  await page
    .getByRole('navigation', { name: 'Onglets : Visuels' })
    .getByRole('button', { name: /Planches/ })
    .click();
  await page.getByRole('button', { name: 'Plus d’actions · Planche d’Inès' }).click();
  await page.getByRole('menuitem', { name: /^Voir les prises/ }).click();
  await page.getByRole('button', { name: 'Retenir cette prise' }).click();
  await page.waitForFunction((url) => document.querySelector('[id="thumb-char:INES"] img')?.src === url, avant);
});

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

test('dans la galerie, le menu d’une image reste lisible en entier à côté du rail et au-dessus de la file', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  const galerie = page.getByRole('group', { name: 'Images du film' });
  const bouton = galerie.getByRole('button', { name: /^Plus d’actions/ }).first();
  // La première colonne touche le rail et le menu est plus large qu’elle : coupé, il cache le début de ses actions.
  const coupees = () =>
    page.getByRole('menuitem').evaluateAll((items) =>
      items
        .filter((el) => {
          const { left, right, top, bottom } = el.getBoundingClientRect();
          const x = (left + right) / 2;
          const y = (top + bottom) / 2;
          // Le milieu de chaque bord : les coins arrondis ne reçoivent pas le clic.
          const bords = [
            [left + 2, y],
            [right - 2, y],
            [x, top + 2],
            [x, bottom - 2],
          ];
          return bords.some((bord) => !el.contains(document.elementFromPoint(...bord)));
        })
        .map((el) => el.textContent.trim()),
    );
  await bouton.click();
  assert.ok((await page.getByRole('menuitem').count()) >= 2);
  assert.deepEqual(await coupees(), []);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-menu-rail.png' });
  await page.keyboard.press('Escape');
  assert.equal(await page.getByRole('menuitem').count(), 0);
  // Bouton amené juste au-dessus de la file, collée en bas : le menu s’ouvre là où il reste de la place.
  await bouton.evaluate((el) => {
    document.querySelector('main').style.paddingTop = '100vh';
    const file = document.querySelector('section[aria-label="Avancement"]').getBoundingClientRect().top;
    window.scrollBy(0, el.getBoundingClientRect().bottom - file + 8);
  });
  await bouton.click();
  assert.deepEqual(await coupees(), []);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-menu-file.png' });
});

test('les images à valider défilent sur une ligne, et l’accord reste visible en bas sans couvrir la file', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  const galerie = page.getByRole('group', { name: 'Images du film' });
  const accord = page.getByRole('button', { name: 'Valider ces 4 images' });
  // En haut puis en bas de la page : le créateur valide sans chercher le bouton, et lit toujours la file de production.
  for (const y of [0, 1e6]) {
    await page.evaluate((haut) => window.scrollTo(0, haut), y);
    const [bouton, file, bas] = [
      await accord.boundingBox(),
      await page.locator('section[aria-label="Avancement"]').boundingBox(),
      await page.evaluate(() => innerHeight),
    ];
    assert.ok(bouton.y >= 0 && bouton.y + bouton.height <= file.y, 'le bouton reste entre les images et la file');
    assert.ok(file.y + file.height <= bas + 1);
  }
  // La fenêtre « Vérifie les images », fermée, porte la même galerie : seule celle de la page a des fiches.
  const defile = (minimum) =>
    page.waitForFunction((n) => document.querySelector('[aria-label="Images du film"]:has(article)').scrollLeft > n, minimum, {
      timeout: 5000,
    });
  const remettre = () => galerie.evaluate((el) => (el.scrollLeft = 0));
  // Une bande étroite assure que les quatre images dépassent, quel que soit l’écran de la machine.
  await galerie.evaluate((el) => (el.style.width = '700px'));
  const suivantes = page.getByRole('button', { name: 'Suivantes' });
  await suivantes.waitFor();
  assert.ok(await page.getByRole('button', { name: 'Précédentes' }).isDisabled());
  await galerie.hover();
  await page.mouse.wheel(0, 200);
  await defile(100);
  await remettre();
  await suivantes.click();
  await defile(300);
  await remettre();
  await galerie.focus();
  await page.keyboard.press('ArrowRight');
  await defile(0);
});

test('les vidéos Grok attendent la validation des images et la voix reste testable', async (page) => {
  await importFilm(page, film);
  const generate = page.getByRole('button', { name: /^Générer (les \d+ vidéos( restantes)?|la dernière vidéo|la vidéo)$/ });
  const individual = page.locator('#detail').getByText('Générer', { exact: true });
  assert.equal(await individual.count(), 0);
  await seedImages(page);
  const validate = page.getByText('Valider ces 4 images', { exact: true });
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
  const panneau = page.locator('#detail details', { hasText: 'Prompt Higgsfield' });
  await panneau.locator('summary').click();
  // Sans planche ni image, écrire consommerait l’abonnement pour un prompt aveugle.
  assert.ok(await panneau.getByRole('button', { name: 'Écrire le prompt' }).isDisabled());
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
  await panneau.getByRole('button', { name: 'Écrire le prompt' }).click();
  // Le panneau ne se replie pas quand la réponse arrive : c’est le moment de la relire.
  const texte = panneau.getByRole('textbox', { name: 'Prompt Higgsfield de la scène 1' });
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
  await panneau.getByText('✓ Prêt').waitFor();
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
  await page.getByText('Valider ces 4 images', { exact: true }).click();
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
  await page.getByRole('button', { name: 'Générer les 3 vidéos', exact: true }).click();
  await prix.getByRole('button', { name: /^Payer 1,10/ }).click();
  await prix.waitFor({ state: 'hidden' });
  while (!(await win.evaluate((w) => w.ordres.length))) await page.waitForTimeout(20);
  const [{ action, prix: accepte }] = await win.evaluate((w) => w.ordres);
  assert.deepEqual(action, { etape: 3 });
  assert.deepEqual(accepte, { moteur: 'wan', definition: '480p', usd: { 'vid:1': 0.3, 'vid:2': 0.3, 'vid:3': 0.5 } });
});

test('Le Studio ne copie que l’image de la scène demandée, après le clic sur Télécharger', async (page, downloads) => {
  await importFilm(page, film);
  await page.locator('button[aria-label^="Scène 2,"]').click();
  const image = await readFile('src/public/icon128.png');
  await page.locator('#detail input[accept="image/*"]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: image });
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 2', { exact: true }).waitFor({ state: 'attached' });
  assert.deepEqual(await readdir(downloads), []);
  await page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 2' }).click();
  await page.getByRole('menuitem', { name: 'Télécharger' }).click();
  await page.getByText(/Image téléchargée.*02-scene-image.png/).waitFor();
  const images = (await readdir(downloads, { recursive: true })).filter((name) => name.endsWith('.png'));
  assert.equal(images.length, 1);
  assert.match(images[0], /02-scene-image\.png$/);
  assert.deepEqual(await readFile(resolve(downloads, images[0])), image);
});

test('restaurer une sauvegarde recrée les médias dans un nouveau film sans relancer les IA', async (page, downloads) => {
  await importFilm(page, film);
  const image = await readFile('src/public/icon128.png');
  await page.locator('#detail input[accept="image/*"]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: image });
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  await page.locator('#detail input[accept="image/*"]').setInputFiles('src/public/icon48.png');
  const menuImage = page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 1' });
  const voirPrises = page.getByRole('menuitem', { name: 'Voir les prises (2)', includeHidden: true });
  await voirPrises.waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Musique et sous-titres' }).click();
  // Le réglage s’ouvre sur place, dans la colonne de l’inspecteur : la frise reste visible, aucune fenêtre ne la couvre.
  const mixage = page.getByRole('region', { name: 'Musique et sous-titres' });
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.ok(await page.getByRole('group', { name: 'Frise du film' }).isVisible());
  // Le choix TikTok persiste sans ajouter de piste au MP4.
  const ouvrirSons = page.getByRole('button', { name: 'Explorer les musiques TikTok' });
  await ouvrirSons.click();
  const sons = page.getByRole('dialog', { name: 'Musiques TikTok', exact: true });
  await sons.getByLabel('Titre, artiste ou style').fill('Kamin');
  await sons.getByRole('button', { name: /Favori/ }).click();
  await sons.getByText('Choisir', { exact: true }).click();
  await sons.getByText(/Pour ce film/).waitFor();
  await sons.getByText('Fermer').click();
  await ouvrirSons.click();
  await sons.getByLabel('Filtrer les musiques').selectOption({ label: 'Favoris' });
  await sons.getByText('Retirer', { exact: true }).waitFor();
  // Échap ferme la bibliothèque de musiques, pas le réglage en cours autour d’elle.
  await page.keyboard.press('Escape');
  await sons.waitFor({ state: 'hidden' });
  assert.ok(await mixage.isVisible());
  await mixage.getByRole('radio', { name: 'Jaune' }).press('Space');
  await page.getByText('Enregistrer les réglages').click();
  await page.getByText('Texte jaune', { exact: true }).waitFor();
  await page.getByText('Sauvegarder le projet (.studio)', { exact: true }).click();
  await page
    .getByText(/Sauvegarde créée/)
    .first()
    .waitFor();
  const file = (await readdir(downloads, { recursive: true })).find((f) => f.endsWith('.studio'));
  assert.match(file, /Film - La Robe Volée - \d{4}-\d\d-\d\d \d\d-\d\d-\d\d - [a-f0-9]{8}\.studio$/);
  // Même depuis les réglages, un film isolé reste une copie à confirmer, sans remplacer le studio.
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
  await page.locator('input[accept=".clipclap,.studio-local,.studio"]').setInputFiles(resolve(downloads, file));
  await page.getByText('Restaurer une copie', { exact: true }).waitFor();
  assert.equal(await page.locator('nav [data-film]').count(), 1);
  await page.getByText('Restaurer une copie', { exact: true }).click();
  await page.locator('nav [data-film]').nth(1).waitFor({ state: 'attached' });
  const restored = await page.evaluate(async () => {
    const all = (store) => window.studio.projets.cles(store);
    const [media, pkgs] = await Promise.all([all('media'), all('pkgs')]);
    return pkgs.map((id) => media.includes(id + ':scene:1'));
  });
  await page.getByText('Texte jaune', { exact: true }).waitFor();
  await menuImage.click();
  await voirPrises.click();
  // Les prises s’ouvrent dans l’inspecteur : la frise reste visible, aucune fenêtre ne recouvre le film.
  const prises = page.getByRole('region', { name: 'Prises · image de départ' });
  const images = prises.locator('img');
  await images.nth(1).waitFor();
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.ok(await page.getByRole('group', { name: 'Frise du film' }).isVisible());
  await images.evaluateAll((nodes) => Promise.all(nodes.map((img) => img.decode())));
  assert.deepEqual(await images.evaluateAll((nodes) => nodes.map((img) => img.naturalWidth)), [48, 128]);
  // Échap rend la fiche de la scène et le focus au menu qui a ouvert les prises.
  await page.keyboard.press('Escape');
  await prises.waitFor({ state: 'detached' });
  assert.ok(await menuImage.evaluate((el) => document.activeElement === el));
  assert.deepEqual(restored, [true, true]);
});

test('comparer une variante conserve l’image validée tant que le créateur ne choisit pas le remplacement', async (page) => {
  await importFilm(page, film);
  const input = page.locator('#detail input[accept="image/*"]');
  await input.setInputFiles('src/public/icon128.png');
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  const thumb = page.locator('#detail img').first();
  const original = await thumb.getAttribute('src');
  const menu = page.getByRole('button', { name: 'Plus d’actions · Image de départ, scène 1' });
  const comparer = async () => {
    await menu.click();
    await page.getByRole('menuitem', { name: 'Comparer une variante' }).click();
  };
  await comparer();
  // La comparaison s’ouvre dans l’inspecteur, sans fenêtre : la frise reste visible pendant le choix.
  const modal = page.getByRole('region', { name: 'Comparer une variante · image de départ' });
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.ok(await page.getByRole('group', { name: 'Frise du film' }).isVisible());
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('128 × 128 px', { exact: false }).waitFor();
  await modal.getByText('48 × 48 px', { exact: false }).waitFor();
  await modal.getByText('Garder l’image actuelle').click();
  assert.equal(await thumb.getAttribute('src'), original);
  assert.ok(await menu.evaluate((el) => document.activeElement === el), 'le focus revient au menu');
  // Échap garde aussi l’image actuelle, même avec une variante prête.
  await comparer();
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('48 × 48 px', { exact: false }).waitFor();
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'detached' });
  assert.equal(await thumb.getAttribute('src'), original);
  await comparer();
  await modal.locator('input[type=file]').setInputFiles('src/public/icon48.png');
  await modal.getByText('Utiliser la variante').click();
  await page.waitForFunction(() => document.querySelector('#detail img')?.naturalWidth === 48);
  assert.notEqual(await thumb.getAttribute('src'), original);
});
// Un ancien refus des planches ou un délai d’une minute n’ont plus d’écran : gardés, ils abîmeraient chaque vidéo sans recours.
test('les anciens réglages retirés s’effacent au premier choix et le moteur survit au rechargement', async (page) => {
  await page.evaluate(() =>
    window.studio.stockage.ecrire({ settings: { folder: 'Travail', botRefs: false, continuity: false, botTimeout: 2, imgTimeout: 1 } }),
  );
  await page.reload();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Dossier des films', exact: true }).click();
  await page.getByText('Téléchargements/Travail', { exact: true }).waitFor();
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

async function saveStudio(page, downloads) {
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await page.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
  await page.getByRole('button', { name: 'Tout sauvegarder' }).click();
  await page.getByText(/Sauvegarde créée ✓/).waitFor();
  await page.locator('dialog[open]').getByText('Fermer').click();
  return resolve(
    downloads,
    (await readdir(downloads)).find((name) => name.endsWith('.clipclap')),
  );
}

test('la sauvegarde complète se vérifie dans le studio source sans dupliquer le film', async (page, downloads) => {
  await importFilm(page, film);
  const archive = await saveStudio(page, downloads);
  // Un fichier tronqué ne doit ni écraser le film ni obliger à quitter le dialogue pour reprendre.
  await page
    .locator('input[accept=".clipclap,.studio-local,.studio"]')
    .setInputFiles({ name: 'cassé.studio-local', mimeType: 'application/octet-stream', buffer: Buffer.from('x') });
  const dialog = page.getByRole('dialog', { name: 'Sauvegarde illisible' });
  await dialog.getByRole('alert').waitFor();
  assert.match(await dialog.innerText(), /cassé\.studio-local/);
  assert.match(await dialog.innerText(), /refais la sauvegarde/i);
  assert.match(await dialog.innerText(), /Un seul film.*\.studio/);
  assert.match(await dialog.innerText(), /Sauvegarde complète.*\.clipclap.*\.studio-local/);
  const next = page.waitForEvent('filechooser');
  await dialog.getByRole('button', { name: 'Choisir un autre fichier' }).click();
  await (await next).setFiles(archive);
  await page.getByText(/Sauvegarde vérifiée ✓ 1 film/).waitFor();
  await page
    .getByRole('dialog')
    .getByText(/autre session.*ordinateur/)
    .waitFor();
  assert.match(await page.getByRole('dialog').innerText(), /Importer un film ou un scénario IA/);
  assert.doesNotMatch(await page.getByRole('dialog').innerText(), /cassé\.studio-local/);
  // Une autre archive ne rendrait pas cette installation vide.
  assert.deepEqual(await page.getByRole('dialog').getByRole('button').allInnerTexts(), ['Fermer']);
  await page.keyboard.press('Escape');
  await ouvrirImport(page);
  await page.locator('dialog[open] input[type=file]').setInputFiles(archive);
  await page
    .getByRole('dialog')
    .getByText(/autre session.*ordinateur/)
    .waitFor();
  assert.match(await page.getByRole('dialog').innerText(), /Importer un film ou un scénario IA/);
  assert.equal(await page.locator('dialog[open]').count(), 1);
  assert.equal(await page.getByRole('button', { name: 'Tout restaurer' }).count(), 0);
  assert.equal(await page.locator('nav [data-film]').count(), 1);
});

async function studioData(page) {
  return page.evaluate(async () => {
    const data = { pkgs: {}, state: {}, media: {} };
    for (const [store, key, value] of await window.studio.projets.instantane()) {
      if (key === '__restoreSettings' && value === 'null') continue;
      data[store][key] =
        store === 'media'
          ? {
              name: value.nom,
              lastModified: value.modifie,
              type: value.type,
              bytes: [...new Uint8Array(await (await fetch('/media/' + value.id)).arrayBuffer())],
            }
          : JSON.parse(value);
    }
    data.local = await window.studio.stockage.lire(null);
    return data;
  });
}

test('migration entre deux profils distincts avec interruption de la copie puis des réglages', async (page, downloads) => {
  await importFilm(page, film);
  await page.locator('#detail input[accept="image/*"]').setInputFiles('src/public/icon128.png');
  await page.getByText('Fichier ajouté à la main : Image de départ, scène 1', { exact: true }).waitFor({ state: 'attached' });
  await importFilm(page, film);
  await page.evaluate(async () => {
    await window.seed('state', '__name:draft:ancien', 'Titre personnalisé');
    await window.seed('state', 'draft:ancien', {
      id: 'ancien',
      desc: 'Montagne',
      transcript: 'Bonjour',
      turns: [],
      frames: [],
      phase: 'source',
    });
    await window.seed('media', 'draft:ancien:video', new File(['vidéo'], 'Ma vidéo.mp4', { type: 'video/mp4', lastModified: 42 }));
    await window.seed('media', 'partagée', new Blob(['planche'], { type: 'image/png' }));
    await window.studio.stockage.ecrire({
      settings: { folder: 'Travail', imgTimeout: 14, botTemplate: 'Test {prompt}' },
      cal_gpt: { composer: '#abc' },
      cal_grok: { send: '.test' },
      cal_claude: { reply: 'p' },
    });
  });
  const archive = await saveStudio(page, downloads);
  const source = await studioData(page);
  const { app } = await lancer(resolve(downloads, 'nouveau'));
  try {
    const fresh = await app.firstWindow();
    fresh.setDefaultTimeout(7500);
    assert.equal(fresh.url(), page.url());
    await fresh.getByRole('heading', { name: 'Nouveau projet' }).waitFor();
    assert.deepEqual(await studioData(fresh), { pkgs: {}, state: {}, media: {}, local: { comptes } });
    await fresh.getByRole('button', { name: 'Réglages', exact: true }).click();
    await fresh.getByRole('button', { name: 'Sauvegarde', exact: true }).click();
    const picker = fresh.locator('input[accept=".clipclap,.studio-local,.studio"]');
    await picker.setInputFiles(archive);
    await fresh.getByText(/Sauvegarde vérifiée ✓ 2 films · 1 brouillon · 3 médias/).waitFor();
    const restore = fresh.getByRole('button', { name: 'Tout restaurer' });
    // Un réglage enregistré après l’aperçu doit aussi bloquer la restauration.
    await fresh.evaluate(() => window.studio.stockage.ecrire({ settings: { folder: 'Ne pas remplacer' } }));
    await restore.click();
    await fresh.getByText(/ClipClap contient déjà des données/).waitFor();
    assert.equal((await studioData(fresh)).local.settings.folder, 'Ne pas remplacer');
    await fresh.evaluate(() => window.studio.stockage.retirer('settings'));
    const win = await app.browserWindow(fresh);
    await win.evaluate((w) =>
      w.webContents.ipc.handleOnce('studio:projets:bloc', () => {
        throw new Error('ENOSPC');
      }),
    );
    await restore.click();
    await fresh.getByText('Espace disque insuffisant. Libère de la place puis réessaie.', { exact: true }).waitFor();
    assert.deepEqual(await studioData(fresh), { pkgs: {}, state: {}, media: {}, local: { comptes } });
    // Le premier redémarrage ne peut pas écrire les réglages. Le suivant doit les reprendre sans l’archive.

    await win.evaluate((w) => {
      w.webContents.ipc.handleOnce('studio:stockage:ecrire', () => {
        throw new Error('Indisponible');
      });
    });
    await restore.click();
    await fresh.getByText(/terminer la restauration des réglages/).waitFor();
    await rm(archive);
    await fresh.reload();
    await fresh.getByText(/Sauvegarde restaurée ✓ 2 films · 1 brouillon · 3 médias/).waitFor();
    const projets = await ouvrirProjets(fresh);
    assert.equal(await projets.locator('[data-project]').count(), 3);
    await projets.locator('[data-project]').filter({ hasText: 'Titre personnalisé' }).waitFor();
    const expected = structuredClone(source);
    // Une sauvegarde antérieure reste lisible, mais le Studio ne pilote plus la page Grok.
    delete expected.local.cal_grok;
    // Un compte vérifié sur l’ancien ordinateur n’est pas connecté sur le nouveau : chacun garde les siens.
    expected.local.comptes = comptes;
    assert.deepEqual(await studioData(fresh), expected);
    assert.deepEqual(await studioData(page), source);
    await fresh.reload();
    await fresh.getByRole('button', { name: 'Réglages', exact: true }).click();
    await fresh.getByRole('button', { name: 'Dossier des films' }).click();
    await fresh.getByText('Téléchargements/Travail', { exact: true }).waitFor();
    assert.equal(await fresh.getByText(/Sauvegarde restaurée/).count(), 0);
  } finally {
    await app.close();
  }
});

test('la touche Entrée ouvre directement l’import et le mouvement réduit conserve seulement le fondu', async (page) => {
  const button = await allerImport(page);
  const modal = page.getByRole('dialog');
  await button.press('Enter');
  assert.equal(await modal.evaluate((el) => el.getAnimations().length), 0);
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button.click();
  assert.equal(await modal.evaluate((el) => getComputedStyle(el).transitionProperty), 'opacity');
  assert.equal(await modal.evaluate((el) => getComputedStyle(el).transform), 'none');
});

test('l’aperçu suit la fin de la réponse, sauf quand on remonte pour relire', async (page) => {
  await page.evaluate(() => {
    window.simuler = (_q, reply) => {
      window.reply = reply;
      reply({ started: true, stream: true });
      reply({ part: 'Un quai désert.\n'.repeat(30) });
    };
  });
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Au bord de la mer');
  await allerEcran(page, 'Demande');
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  const preview = page.getByRole('region', { name: 'Réponse en cours de ChatGPT' });
  const follows = () => preview.evaluate((el) => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 2);
  assert.ok(await follows());
  await page.evaluate(() => window.reply({ part: 'Le bateau approche.\n' }));
  assert.ok(await follows());
  await preview.evaluate((el) => (el.scrollTop = 0));
  await page.evaluate(() => window.reply({ part: 'La sirène retentit.' }));
  assert.equal(await preview.evaluate((el) => el.scrollTop), 0);
  await page.evaluate(() => window.reply({ done: true }));
  await page.getByText('La proposition de ChatGPT').waitFor();
  // La proposition s’affiche avant son enregistrement ; l’aperçu ne part qu’une fois celui-ci fini.
  await preview.waitFor({ state: 'detached' });
  assert.match(await page.locator('#turns').innerText(), /Le bateau approche\.\s*La sirène retentit\./);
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
  await page.getByRole('button', { name: 'Décrire mon personnage' }).click();
  const free = page.getByRole('dialog', { name: 'Décris ton personnage' });
  await free.getByRole('textbox').fill('Flacon de parfum');
  await page.keyboard.press('Escape');
  assert.match(await selected.innerText(), /Dragons miniatures/);
  await page.getByRole('button', { name: 'Décrire mon personnage' }).click();
  assert.equal(await free.getByRole('textbox').inputValue(), '');
  await free.getByRole('textbox').fill('Flacon de parfum');
  await free.getByRole('button', { name: 'Utiliser ma description' }).click();
  assert.match(await selected.innerText(), /Flacon de parfum/);
  assert.equal(await library.locator('button[aria-pressed=true] img').count(), 0);
});

test('essayer les personnages du Kit UI dans une autre fenêtre préserve le brouillon du studio', async (page, _downloads, app) => {
  await page.getByRole('button', { name: 'Partir d’une transcription' }).click();
  await page.locator('#cTr').fill('Un train entre en gare.');
  const link = await lienKit(page);
  assert.equal(await link.count(), 1);
  const [kit] = await Promise.all([page.context().waitForEvent('page', { timeout: 5000 }), link.click()]);
  kit.setDefaultTimeout(5000);
  await kit.waitForURL(new URL('/kit.html', page.url()).href);
  assert.equal(await kit.evaluate(() => typeof window.studio), 'undefined');
  for (const screen of [page, kit]) {
    await screen.evaluate(() => document.fonts.ready);
    assert.ok(await screen.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), screen.url());
  }
  const toc = kit.getByRole('navigation', { name: 'Sommaire du Kit' });
  assert.equal(await toc.count(), 1);
  const subtitles = kit.getByRole('heading', { level: 3 });
  assert.equal(await subtitles.filter({ hasText: 'Bibliothèque de personnages' }).count(), 1);
  assert.deepEqual(
    await subtitles.evaluateAll((titles) =>
      titles.filter((h) => !h.closest('section[aria-labelledby],section[aria-label]')).map((h) => h.textContent),
    ),
    [],
  );
  const links = toc.getByRole('link');
  assert.deepEqual(await links.allTextContents(), await kit.locator('main h2[id^=k]').allTextContents());
  await links.last().press('Enter');
  await kit.waitForFunction(() => document.activeElement === document.querySelector('main h2#kEdit'));
  assert.ok(await toc.evaluate((nav) => nav.getBoundingClientRect().top >= 0 && nav.getBoundingClientRect().bottom <= innerHeight));
  await links.first().press('Enter');
  await kit.waitForFunction(() => document.activeElement === document.getElementById('kAdapt'));
  const examples = kit.getByRole('region', { name: 'Adaptation' });
  const library = examples.getByRole('region', { name: 'Bibliothèque de personnages' });
  const selected = examples.getByRole('region', { name: 'Personnage choisi' });
  await library.getByRole('button', { name: 'Drama', exact: true }).click();
  assert.equal(await library.locator('button[aria-pressed] img').count(), 18);
  await library.getByRole('button', { name: 'Holographique', exact: true }).click();
  await examples.getByRole('button', { name: 'Avec de l’humour' }).click();
  await library.getByRole('button', { name: 'Objets', exact: true }).click();
  assert.match(await selected.innerText(), /Holographique/);
  assert.equal(await library.locator('button[aria-pressed] img').count(), 4);
  await library.getByRole('searchbox').fill('recuperation');
  assert.equal(await library.locator('button[aria-pressed] img').count(), 1);
  await library.getByRole('button', { name: 'Robots de récupération', exact: true }).click();
  assert.match(await selected.locator('img').getAttribute('src'), /22-robots-recuperation\.jpg$/);
  assert.equal(await examples.getByRole('button', { name: 'Avec de l’humour' }).getAttribute('aria-pressed'), 'true');
  await library.getByRole('searchbox').fill('café');
  await library.getByRole('button', { name: 'Voir les 48 styles' }).click();
  assert.equal(await library.locator('button[aria-pressed] img').count(), 48);
  assert.equal(await library.locator('button[aria-pressed=true]:has(img)').innerText(), 'Robots de récupération');
  await verifierDiscretion(app, 2);
  await kit.close();
  // Le lien est dans Réglages : revenir au brouillon pour constater qu'il n'a pas bougé.
  await ouvrirProjets(page);
  await page.locator('[data-project]').first().click();
  assert.equal(await page.locator('#cTr').inputValue(), 'Un train entre en gare.');
  await allerEcran(page, 'Personnages');
  assert.equal(await page.locator('[aria-label="Styles de personnages"] button[aria-pressed=true]').count(), 0);
  await allerEcran(page, 'Ton');
  assert.equal(await page.getByRole('button', { name: 'Avec de l’humour' }).getAttribute('aria-pressed'), 'false');
});

test('avant toute génération, le storyboard suit les scènes et le titre provisoire reste modifiable sans créer de média', async (page) => {
  await importFilm(page, film);
  await page.getByRole('button', { name: 'Aperçu TikTok' }).click();
  const preview = page.getByRole('dialog', { name: 'Aperçu TikTok' });
  const phone = preview.locator('figure');
  assert.match(await phone.innerText(), /On découvre que la robe a disparu/);
  await preview.getByRole('button', { name: 'Scène suivante' }).click();
  assert.match(await phone.innerText(), /Le Témoin/);
  await preview.getByRole('button', { name: 'Voir la miniature' }).click();
  await page.getByLabel('Titre sur l’image').waitFor();
  assert.equal(await preview.isVisible(), false);
  await page.getByRole('group', { name: 'Miniature en grand' }).getByRole('img', { name: 'La Robe Volée' }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.studio.projets.cles('media')), []);
});

test('l’aperçu TikTok d’un film aux titres longs tient dans sa fenêtre, avec l’état de chaque scène', async (page) => {
  // Un titre long élargissait la liste : une barre de défilement apparaissait et l’état des scènes sortait de l’écran.
  await importFilm(page, await readFile('test/fixtures/pire-cas.md', 'utf8'));
  await page.getByRole('button', { name: 'Aperçu TikTok' }).click();
  const preview = page.getByRole('dialog', { name: 'Aperçu TikTok' });
  const etat = preview.getByRole('list', { name: 'Scènes du film' }).getByText('storyboard').first();
  await etat.waitFor();
  assert.ok(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth), 'aucun défilement horizontal');
  const [cadre, dernier] = [await preview.boundingBox(), await etat.boundingBox()];
  assert.ok(dernier.x + dernier.width <= cadre.x + cadre.width, 'l’état de la scène se lit en entier');
});

test('régler la miniature sans générer conserve le moment et les planches en rouvrant le film', async (page) => {
  await importFilm(page, await readFile('test/fixtures/miniature.md', 'utf8'));
  await ouvrirMiniature(page);
  const studio = page.locator('#job-mini');
  const badge = studio.getByLabel('Partie', { exact: true });
  assert.equal(await badge.inputValue(), '2');
  assert.match(await studio.getByLabel('Moment à illustrer').inputValue(), /clé brisée/);
  // Aucun bouton « Enregistrer » : un réglage impossible se signale sur place, le suivant part dès qu’il est bon.
  await studio.getByLabel('Léandre').uncheck();
  await studio.getByRole('alert').filter({ hasText: 'Choisis au moins un personnage' }).waitFor();
  await studio.getByLabel('Léa', { exact: true }).check();
  await badge.fill('');
  await studio.getByLabel('Titre sur l’image').fill('Qui a la clé ?');
  await studio.getByLabel('Moment à illustrer').fill('Léa tend la clé.');
  // Partir tout de suite, avant la fin du délai d’écriture : quitter la page garde le travail.
  await ouvrirProjets(page);
  await attendre(page, async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    return JSON.stringify(await window.studio.projets.lire('state', id)).includes('Léa tend la clé.');
  });
  await page.reload();
  await ouvrirProjets(page);
  await page.locator('[data-project]').filter({ hasText: 'La clé oubliée' }).first().click();
  await ouvrirMiniature(page);
  assert.equal(await badge.inputValue(), '');
  assert.equal(await studio.getByLabel('Titre sur l’image').inputValue(), 'Qui a la clé ?');
  assert.equal(await studio.getByLabel('Moment à illustrer').inputValue(), 'Léa tend la clé.');
  assert.ok(await studio.getByLabel('Léa', { exact: true }).isChecked());
  assert.ok(!(await studio.getByLabel('Léandre').isChecked()));
});

test('ChatGPT reçoit le titre et le numéro réglés, et son affiche est gardée telle quelle', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.getByRole('group', { name: 'Affichage des images' }).getByRole('button', { name: 'Par scène' }).click();
  // Une couleur unie : tout titre posé par le Studio par-dessus l’affiche changerait un pixel.
  await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 90;
    canvas.height = 160;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, 0, 90, 160);
    const png = canvas.toDataURL().split(',')[1];
    window.simuler = (question, reply) => {
      window.demande = question.text;
      reply({ started: true });
      reply({ part: png });
      reply({ done: true });
    };
  });
  await ouvrirMiniature(page);
  const image = grande(page);
  const studio = page.locator('#job-mini');
  await studio.getByLabel('Titre sur l’image').fill('La clé dorée');
  await studio.getByLabel('Partie', { exact: true }).fill('3');
  await studio.getByLabel('Idée d’affiche').fill('Clé géante, lettres en or fondu.');
  await studio.getByRole('group', { name: 'Couleur de la série' }).getByRole('button', { name: 'Turquoise' }).click();
  const before = await image.evaluate((img) => img.src);
  const redo = studio.getByRole('button', { name: 'Dessiner une nouvelle version', exact: true });
  await redo.click();
  const confirmation = page.getByRole('dialog', { name: 'Nouvelle génération' });
  await confirmation.getByRole('button', { name: 'Annuler' }).click();
  assert.equal(await image.evaluate((img) => img.src), before, 'Annuler ne doit ni remplacer la miniature ni envoyer la demande.');
  assert.equal(await page.evaluate(() => window.demande), undefined);
  await redo.click();
  await confirmation.getByRole('button', { name: 'Confirmer la génération' }).click();
  await page.waitForFunction((url) => document.querySelector('[aria-label="Miniature en grand"] img')?.src !== url, before);
  const demande = await page.evaluate(() => window.demande);
  for (const attendu of ['« La clé dorée »', '« PARTIE 3 »', 'Clé géante, lettres en or fondu. Couleur dominante : turquoise.'])
    assert.ok(demande.includes(attendu), attendu);
  const autres = await image.evaluate(async (img) => {
    await img.decode();
    const ctx = new OffscreenCanvas(img.naturalWidth, img.naturalHeight).getContext('2d');
    ctx.drawImage(img, 0, 0);
    const { data } = ctx.getImageData(0, 0, img.naturalWidth, img.naturalHeight);
    let n = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] || data[i + 1] !== 255 || data[i + 2]) n++;
    return n;
  });
  assert.equal(autres, 0);
  // L’ancienne affiche reste une version : la reprendre ne redemande rien à ChatGPT.
  await versions(page)
    .getByRole('button', { name: /Version 1/ })
    .click();
  await studio.getByRole('button', { name: 'Retenir cette version' }).click();
  await page.waitForFunction((url) => document.querySelector('[aria-label="Miniature en grand"] img')?.naturalWidth !== 90, before);
  assert.equal(await versions(page).getByRole('button').count(), 2);
});

// Un seul essai ici suit les trois demandes jusqu’au moteur : il refuse une tâche dont il ne connaît pas le nom.
test('au premier épisode, trois affiches se génèrent et celle qu’on choisit devient la miniature du film', async (page) => {
  const idees = ['Clé géante.', 'Serrure en larmes.', 'Pluie de clés.'];
  const bloc = ['Moment : Inès retrouve la robe.', ...idees.map((idee, i) => `Affiche ${i + 1} : ${idee}`)].join('\n');
  const debut = film.split('## 🖼️ MINIATURE')[0];
  await importFilm(page, `${debut}## 🖼️ MINIATURE\n🎭 Planches à joindre : INÈS\n\`\`\`\n${bloc}\n\`\`\`\n[FIN DU PACKAGE]\n`);
  await page.evaluate(async (idees) => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'scene:3']) await window.seed('media', id + ':' + key, blob);
    window.demandes = [];
    window.simuler = (question, reply) => {
      const n = idees.findIndex((idee) => question.text.includes(idee));
      window.demandes.push(n);
      const canvas = document.createElement('canvas');
      canvas.width = 90;
      canvas.height = 160;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = ['#ff0000', '#00ff00', '#0000ff'][n];
      ctx.fillRect(0, 0, 90, 160);
      reply({ started: true });
      reply({ part: canvas.toDataURL().split(',')[1] });
      reply({ done: true });
    };
  }, idees);
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.locator('#nextStep').filter({ hasText: 'Générer 3 miniatures au choix' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer les 3 générations' }).click();
  await page.locator('#nextStep').filter({ hasText: 'Choisir la miniature' }).click();
  await page.getByRole('heading', { name: 'Choisis ta miniature' }).waitFor();
  assert.deepEqual((await page.evaluate(() => window.demandes)).sort(), [0, 1, 2]);
  // Refaire une proposition la garde aussi dans les prises : après le choix, son propre emplacement disparaît.
  await page.locator('#menu-mini\\:3').click();
  await page.getByRole('menuitem', { name: /^Demander une nouvelle image/ }).click();
  await page.getByRole('dialog', { name: 'Nouvelle génération' }).getByRole('button', { name: 'Confirmer la génération' }).click();
  await page.waitForFunction(() => window.demandes.length === 4);
  await page.locator('button:enabled', { hasText: 'Choisir celle-ci' }).nth(2).waitFor();
  await page.getByRole('button', { name: 'Choisir la proposition 2', exact: true }).click();
  await page.getByRole('heading', { name: 'Ta miniature est prête' }).waitFor();
  const pixel = await grande(page).evaluate(async (img) => {
    await img.decode();
    const ctx = new OffscreenCanvas(90, 160).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [...ctx.getImageData(45, 80, 1, 1).data];
  });
  assert.deepEqual(pixel, [0, 255, 0, 255]);
  // Les trois affiches écartées ont coûté une génération : elles restent dans les prises.
  await versions(page).getByRole('button').nth(3).waitFor();
  assert.equal(await versions(page).getByRole('button').count(), 4);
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
    window.simuler = ({ agent }, reply) => {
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

test('TikTok garde les répliques françaises et demande la version suivante si la première vidéo est illisible', async (page) => {
  const url = 'https://www.tiktok.com/@studio/video/123';
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  const clip = Buffer.from(
    await page.evaluate(async () => Array.from(new Uint8Array(await (await window.studioDemo.video()).arrayBuffer()))),
  ).toString('base64');
  const vtt = (text) => `WEBVTT\n\n00:00.500 --> 00:01.500\n${text}`;
  // La liaison locale lit TikTok : aucun onglet ne s'ouvre et le Studio ne contacte aucun site.
  await page.evaluate(
    ({ clip, subs, broken }) => {
      window.requests = [];
      window.open = () => {
        throw new Error('aucun onglet attendu');
      };
      window.simuler = (message, reply) => {
        window.requests.push(message);
        const { essai } = message;
        reply({
          info: { desc: 'Qui ?', author: 'studio', duration: 2, son: { id: '876', titre: 'Son original', artiste: 'studio' } },
          subs: essai ? [] : subs,
          video: { index: essai, total: 3 },
        });
        reply({ part: essai ? clip : broken });
        reply({ done: true });
      };
    },
    {
      clip,
      subs: [
        { lang: 'en', text: vtt('Who?') },
        { lang: 'fr-FR', text: vtt('Qui est là ?') },
      ],
      broken: Buffer.alloc(30000).toString('base64'),
    },
  );
  await page.getByRole('button', { name: 'Adapter un lien TikTok' }).click();
  await page.locator('#cUrl').fill(url);
  // La transcription complète les sous-titres absents sans réglage : il n’y a rien à activer.
  assert.equal(await page.getByRole('switch').count(), 0);
  await page.getByRole('button', { name: 'Récupérer', exact: true }).click();
  await page.locator('#cTr').waitFor();
  await attendre(page, async () => (await window.studio.stockage.lire('musiques')).musiques?.imports.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests), [
    { agent: 'tiktok', url, essai: 0 },
    { agent: 'tiktok', url, essai: 1 },
  ]);
  assert.equal(await page.locator('#cTr').inputValue(), 'Qui est là ?');
  await page.getByLabel('Retrouver une réplique dans la source').selectOption('0.5');
  await page.waitForFunction(() => document.querySelector('#sourcePanel video')?.currentTime === 0.5);
  assert.equal(await page.locator('#sourcePanel img').count(), 6);
  await page.evaluate(() => window.scrollTo(0, 0));
  const ask = await page.getByRole('button', { name: 'Continuer', exact: true }).boundingBox();
  assert.ok(
    ask.y >= 0 && ask.y + ask.height <= (await page.evaluate(() => innerHeight)),
    'la vidéo et les six images ne repoussent pas la prochaine action sous la fenêtre',
  );
  // Une décision par écran : les personnages attendent le leur.
  assert.equal(await page.getByLabel('Personnage choisi', { exact: true }).count(), 0);
});

test('une variante reprend la source du film et attend le choix du concept après rechargement', async (page) => {
  const button = (name) => page.getByRole('button', { name });
  const concepts = await readFile('test/fixtures/concepts.md', 'utf8');
  const simulate = async (responses) =>
    page.evaluate((answers) => {
      window.simuler = ({ text }, reply) => {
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
  await button('Créer une variante · La Robe Volée').click();
  await page.locator('h1', { hasText: 'Variante · La Robe Volée' }).waitFor();
  // Tout est déjà choisi : la variante s’ouvre sur sa demande.
  assert.equal(await button('Réinventer le concept').getAttribute('aria-pressed'), 'true');
  assert.match(await page.locator('main dl').innerText(), /Verre/);
  await allerEcran(page, 'Source');
  assert.equal(await page.locator('#cTr').inputValue(), 'Qui a caché la robe ?');
  await allerEcran(page, 'Ton');
  await button('Avec de l’humour').click();
  await allerEcran(page, 'Demande');
  await button(/Demander trois concepts à/).click();
  await button(/Développer ce concept · 2/).waitFor();
  assert.doesNotMatch(await page.evaluate(() => window.lastRequest), /Le secret est révélé/);
  await page.reload();
  await simulate(['Le piano continue de jouer tout seul.']);
  await ouvrirProjets(page);
  await page.locator('nav [data-project]', { hasText: 'Variante · La Robe Volée' }).click();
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
  const describe = page.getByRole('button', { name: 'Décrire mon personnage' });
  for (let i = 0; i < 16 && !(await describe.evaluate((b) => b.matches(':focus'))); i++) await page.keyboard.press('Tab');
  assert.ok(await describe.evaluate((b) => b.matches(':focus')));
  const grid = page.getByRole('group', { name: 'Styles de personnages' });
  const choices = grid.locator('button[aria-pressed]');
  await choices.first().focus();
  await page.keyboard.press('ArrowRight');
  assert.ok(await choices.nth(1).evaluate((b) => b.matches(':focus')));
  assert.equal(await choices.nth(1).getAttribute('aria-pressed'), 'false');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.locator('dialog[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await current().evaluate((b) => b.getAttribute('aria-label')?.startsWith('Agrandir')));
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  assert.equal(await choices.nth(1).getAttribute('aria-pressed'), 'true');
});

test('une copie vidéo absente laisse la relance payante au second plan sans renvoyer de demande', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    await window.seed('state', id, {
      imagesApproved: true,
      jobs: { 'vid:1': { st: 'err', pendingResult: true, request: { id: 'initiale' }, sent: 123 } },
    });
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push(q);
      reply({ error: 'Copie locale indisponible.' });
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /Récupérer la vidéo/ })
    .click();
  await page.getByText(/Dernière recherche/).waitFor();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /^Chercher à nouveau/ })
    .waitFor();
  await page.getByRole('button', { name: 'Ajouter le fichier à la main' }).waitFor();
  const paid = page.getByRole('button', { name: /Nouvelle vidéo · 1 génération/ });
  assert.equal(await paid.isVisible(), false);
  await page.getByText('Refaire cette vidéo · 1 génération de plus').click();
  await paid.click();
  await page.getByRole('dialog', { name: 'Nouvelle génération' }).waitFor();
  await page.keyboard.press('Escape');
  assert.deepEqual(await page.evaluate(() => window.envois), [{ agent: 'grok', collect: 'initiale' }]);
  // La file s’est ouverte seule sur la demande à récupérer : la replier marque ses erreurs comme lues.
  await page.getByRole('button', { name: /^Replier la file.*erreurs? non lues?/ }).click();
  await page.getByRole('button', { name: 'Déplier la file', exact: true }).click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /^Chercher à nouveau/ })
    .waitFor();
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

test('le menu ne peut pas faire perdre la demande en attente sur un clic ou sur Échap', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2']) await window.seed('media', id + ':' + key, sheet);
    await window.seed('state', id, {
      jobs: {
        'vid:2': {
          st: 'err',
          err: 'Vidéo non reçue après 15 min. Récupère le résultat sans nouvelle génération.',
          pendingResult: true,
          request: { id: 'initiale' },
        },
        'img:3': { st: 'err', err: 'Compte déconnecté.' },
      },
    });
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const top = page.getByRole('region', { name: 'Avancement' });
  await top.getByText('Compte déconnecté.').waitFor({ timeout: 3000 });
  assert.equal(await page.getByRole('button', { name: /^Récupérer la vidéo/ }).count(), 1);
  assert.equal(await top.locator('button.bg-drama').count(), 1);
  const menu = page.getByRole('button', { name: 'Plus d’actions · Vidéo, scène 2' });
  assert.equal(await menu.count(), 1);
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  await menu.focus();
  await page.keyboard.press('Enter');
  assert.equal(await menu.getAttribute('aria-expanded'), 'true');
  const items = page.getByRole('menuitem');
  const focused = (el) => el === document.activeElement;
  assert.ok(await items.first().evaluate(focused));
  await page.keyboard.press('ArrowUp');
  const upload = page.getByRole('menuitem', { name: 'Remplacer par un fichier' });
  assert.ok(await upload.evaluate(focused));
  await page.keyboard.press('ArrowDown');
  assert.ok(await items.first().evaluate(focused));
  await page.keyboard.press('End');
  await page.waitForFunction(
    () => {
      const el = document.querySelector('#detail [role=menuitem]:focus');
      if (!el) return false;
      const { left, right, bottom } = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint((left + right) / 2, bottom - 2));
    },
    undefined,
    { timeout: 2000 },
  );
  await page.keyboard.press('Escape');
  assert.ok(await menu.evaluate((el) => el === document.activeElement));
  await menu.click();
  const action = page.getByRole('menuitem', { name: /Abandonner la demande de vidéo/ });
  await action.click();
  const dialog = page.getByRole('dialog', { name: /Abandonner la demande/ });
  assert.ok(await dialog.isVisible(), 'le menu doit demander confirmation');
  assert.match(await dialog.innerText(), /Vidéo, scène 2/);
  await page.keyboard.press('Escape');
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page
    .getByRole('region', { name: 'Avancement' })
    .getByRole('button', { name: /Récupérer la vidéo/ })
    .waitFor();
  await menu.click();
  await action.click();
  await dialog.getByRole('button', { name: 'Confirmer l’abandon' }).click();
  await page.getByText('Générer 1 image et la miniature', { exact: true }).first().waitFor();
});

test('une vidéo sans copie ne bloque plus les images après abandon explicite, sans achat automatique', async (page) => {
  await importFilm(page, film);
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const blob = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    for (const key of ['char:MAELLE', 'char:INES', 'scene:1', 'scene:2', 'mini']) await window.seed('media', id + ':' + key, blob);
    await window.seed('state', id, {
      jobs: { 'vid:2': { st: 'err', pendingResult: true, request: { id: 'initiale' }, sent: 123, collectionFailed: true } },
    });
    window.envois = [];
    window.simuler = (q) => window.envois.push(q);
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  const top = page.getByRole('region', { name: 'Avancement' });
  const current = page.getByRole('group', { name: 'Frise du film' }).getByRole('button', { pressed: true });
  assert.match(await current.getAttribute('aria-label'), /introuvable/);
  const badge = current.locator('.badge').filter({ hasText: 'Vidéo' });
  assert.equal(await badge.evaluate((el) => getComputedStyle(el).whiteSpace), 'nowrap');
  assert.ok(await badge.evaluate((el) => el.getBoundingClientRect().right <= el.closest('button').getBoundingClientRect().right));
  const missing = top.getByText('Image de départ, scène 3', { exact: true });
  assert.equal(await missing.isVisible(), false);
  const choose = page.waitForEvent('filechooser');
  await page
    .locator('#detail')
    .getByRole('button', { name: /^Ajouter la vidéo, scène 2/ })
    .click();
  const picker = await choose;
  assert.equal(await picker.element().getAttribute('accept'), 'video/*');
  await picker.setFiles([]);
  assert.equal(await top.locator('details').evaluate((el) => el.open), false);
  await top.getByText(/Refaire cette vidéo/).click();
  await missing.waitFor();
  await top.getByText('Voir l’image à ajouter').click();
  await page.waitForFunction(() => document.activeElement?.id === 'thumb-img:3');
  assert.equal(await top.locator('details').evaluate((el) => el.open), true);
  const resume = top.getByRole('button', { name: 'Abandonner la demande de vidéo' });
  await resume.click();
  assert.match(await page.getByRole('dialog').innerText(), /À faire/);
  await page.keyboard.press('Escape');
  await top.getByText(/Chercher à nouveau/).waitFor();
  await resume.click();
  await page.getByRole('button', { name: 'Confirmer l’abandon' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'action-img:3');
  await page.getByRole('region', { name: 'Étape en cours' }).getByText('Générer 1 image', { exact: true }).waitFor();
  assert.deepEqual(await page.evaluate(() => window.envois), []);
});

test('arrêter la vérification d’une archive laisse le film intact et permet de réessayer', async (page, downloads) => {
  await importFilm(page, film);
  const archive = await saveStudio(page, downloads);
  // Retenir le premier calcul pour essayer le bouton même sur un petit film.
  await page.evaluate(() => {
    const digest = crypto.subtle.digest.bind(crypto.subtle);
    crypto.subtle.digest = (...args) => {
      crypto.subtle.digest = digest;
      return new Promise((resolve) => {
        window.continuer = () => resolve(digest(...args));
      });
    };
  });
  const picker = page.locator('input[accept=".clipclap,.studio-local,.studio"]');
  await picker.setInputFiles(archive);
  await page.waitForFunction(() => !!window.continuer);
  const dialog = page.getByRole('dialog');
  assert.doesNotMatch(await dialog.getByRole('status').innerText(), /%/);
  assert.ok(await dialog.getByRole('button', { name: 'Fermer' }).isDisabled());
  await dialog.getByRole('button', { name: 'Arrêter' }).click();
  await page.evaluate(() => window.continuer());
  await dialog.getByText(/Opération arrêtée/).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Tout restaurer' }).count(), 0);
  assert.equal(await page.locator('nav [data-film]').count(), 1);
  await picker.setInputFiles(archive);
  await dialog.getByText(/Sauvegarde vérifiée ✓ 1 film/).waitFor();
});

test('vérifier le compte avant l’adaptation conserve le brouillon sans rien envoyer à l’IA', async (page) => {
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('La clé du jardin');
  await allerEcran(page, 'Demande');
  await page.evaluate(() => {
    window.envois = [];
    window.simuler = (q, reply) => {
      window.envois.push(q);
      reply({ done: true });
    };
  });
  const guide = page.getByRole('group', { name: 'Écriture (ChatGPT)' });
  assert.equal(await guide.count(), 1);
  await guide.getByRole('button', { name: 'Connecter ChatGPT' }).press('Enter');
  await guide.getByText(/Termine la connexion/).waitFor();
  await guide.getByRole('button', { name: 'Vérifier ChatGPT' }).press('Enter');
  await guide.waitFor({ state: 'hidden' });
  assert.deepEqual(await page.evaluate(() => window.envois), [{ agent: 'codex-text', check: true }]);
  assert.equal(await page.locator('#askAdaptation').evaluate((el) => document.activeElement === el), true);
  await allerEcran(page, 'Source');
  assert.equal(await page.locator('#cTr').inputValue(), 'La clé du jardin');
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
  await dialog.getByText('1 mot · 0,2 mot/s', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: 'Enregistrer les répliques' }).press('Enter');
  await input.waitFor({ state: 'hidden' });
  await page.keyboard.press('Escape');
  await ouvrirProjets(page);
  await page.locator('nav [data-project]').first().click();
  await page.getByRole('button', { name: 'Voir tout le film' }).click();
  await page.getByRole('group', { name: 'Frise du film' }).getByText('Jamais !').waitFor();
});

test('une série reprend son style après redémarrage et exporte deux parties sans génération ni écrasement', async (page, downloads, app) => {
  const open = page.getByRole('button', { name: 'Studio de miniatures' });
  const studio = page.locator('#main');
  const braise = versions(page).getByRole('button', { name: /Braise/ });
  await open.click();
  await studio.getByLabel('Titre sur l’image').fill('La clé');
  await braise.click();
  await studio.getByLabel('Partie', { exact: true }).fill('12');
  await studio.getByRole('button', { name: 'Mémoriser la série' }).click();
  await studio.getByText(/Série mémorisée\./).waitFor();
  // Un autre style ensuite : reprendre la série doit rendre le sien.
  await versions(page)
    .getByRole('button', { name: /Glacier/ })
    .click();
  await studio.locator('input[type=file]').setInputFiles(resolve('src/public/icon128.png'));
  await studio.getByText('PNG · 1 080 × 1 920').waitFor();
  await page.getByRole('button', { name: 'Réglages', exact: true }).click();
  await relancer(page, app);
  await open.click();
  // Le brouillon et son image sont retrouvés : quitter la page puis l’app n’a rien perdu.
  await studio.getByText('PNG · 1 080 × 1 920').waitFor();
  assert.equal(await studio.getByLabel('Titre sur l’image').inputValue(), 'La clé');
  await studio
    .getByRole('group', { name: 'Mes séries' })
    .getByRole('button', { name: /La clé/ })
    .click();
  assert.equal(await braise.getAttribute('aria-pressed'), 'true');
  await studio.getByRole('button', { name: 'Sur ton profil' }).click();
  await studio.getByRole('group', { name: 'Grille du profil' }).waitFor();
  for (const n of [12, 13]) {
    if (n === 13) await studio.getByText('Partie suivante').click();
    await studio.getByText('Exporter en PNG').click();
    const name = 'Miniature - La clé - PARTIE ' + n + '.png';
    await studio.getByText(name, { exact: false }).waitFor();
    const bytes = await readFile(resolve(downloads, name));
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1920]);
  }
  assert.notDeepEqual(
    await readFile(resolve(downloads, 'Miniature - La clé - PARTIE 12.png')),
    await readFile(resolve(downloads, 'Miniature - La clé - PARTIE 13.png')),
  );
});

test('une image de scène donne un épisode complet, et ne devient la miniature du film que sur demande', async (page, downloads) => {
  await importFilm(page, film);
  await seedImages(page);
  await ouvrirMiniature(page);
  const before = await grande(page).evaluate((img) => img.src);
  const studio = page.locator('#job-mini');
  await studio.getByRole('button', { name: 'Sans ChatGPT' }).click();
  await studio.getByRole('group', { name: 'Image du film' }).getByRole('button', { name: 'Scène 1' }).click();
  await studio.getByLabel('Titre sur l’image').fill('Le lycée');
  await versions(page)
    .getByRole('button', { name: /Glacier/ })
    .click();
  await studio.getByLabel('Partie', { exact: true }).fill('12');
  await studio.getByRole('group', { name: 'Mention' }).getByRole('button', { name: 'Épisode complet' }).click();
  assert.equal(await studio.getByLabel('Partie', { exact: true }).inputValue(), '');
  await studio.getByText('Exporter en PNG').click();
  await studio.getByText(/ÉPISODE COMPLET.png enregistré/).waitFor();
  assert.ok((await readdir(downloads)).some((name) => name.normalize() === 'Miniature - Le lycée - ÉPISODE COMPLET.png'));
  await studio.getByRole('button', { name: 'Affiche ChatGPT' }).click();
  assert.equal(await grande(page).evaluate((img) => img.src), before, 'exporter ne touche pas au film');
  await studio.getByRole('button', { name: 'Sans ChatGPT' }).click();
  await studio.getByRole('button', { name: 'Utiliser pour ce film' }).click();
  await studio.getByRole('button', { name: 'Affiche ChatGPT' }).click();
  // La miniature d’avant rejoint les versions.
  await versions(page)
    .getByRole('button', { name: /Version 1/ })
    .waitFor();
  assert.notEqual(await grande(page).evaluate((img) => img.src), before);
});

test('trois calques en parallèle, seule la proposition manquante est relancée et le choix reste exportable après réouverture', async (page, downloads) => {
  const open = page.getByRole('button', { name: 'Studio de miniatures' });
  await open.click();
  const studio = page.locator('#main');
  await studio.getByLabel('Titre sur l’image').fill('La clé perdue');
  await studio.locator('input[type=file]').setInputFiles(resolve('src/public/icon128.png'));
  await studio.getByLabel('Ambiance du lettrage').fill('Éclairs');
  await page.evaluate(
    (data) => {
      window.calls = [];
      const pending = [];
      window.simuler = (q, reply) => {
        window.calls.push(q);
        pending.push(reply);
        reply({ started: true, stream: true });
      };
      window.finishChoice = (i, valid = true) => {
        const example = JSON.parse(data);
        // Un dessin différent par demande : deux calques identiques ne feraient qu’une version.
        if (i !== 4) example.shapes[0].fill = `#0102${10 + i}`;
        pending[i]({ part: valid ? JSON.stringify(example) : '{}' });
        pending[i]({ done: true });
      };
    },
    await readFile('test/fixtures/calque.json', 'utf8'),
  );
  const create = studio.getByText('Créer 3 calques avec ChatGPT', { exact: true });
  const choices = versions(page);
  await create.click();
  // Aucune réponse avant les trois départs. L’annulation conserve la première arrivée.
  await page.waitForFunction(() => window.calls.length === 3);
  await page.evaluate(() => window.finishChoice(2));
  await choices.getByText('Mystère').waitFor();
  await studio.getByText('Arrêter la création').click();
  await choices.getByText('Mystère').click();
  await create.click();
  await page.waitForFunction(() => window.calls.length === 6);
  const calls = await page.evaluate(() => window.calls.slice(3));
  assert.equal(new Set(calls.map((c) => c.text)).size, 3);
  for (const call of calls) {
    assert.match(call.text, /Éclairs/);
    assert.match(call.images[0], /^data:image\/jpeg;base64,/);
  }
  await page.evaluate(() => {
    window.finishChoice(4);
    window.finishChoice(5, false);
    window.finishChoice(3);
  });
  await studio.getByText(/Relancer Mystère/).click();
  await page.waitForFunction(() => window.calls.length === 7);
  assert.equal(await page.evaluate(() => window.calls[6].text), calls[2].text);
  await page.evaluate(() => window.finishChoice(6));
  await choices.getByText('Mystère').waitFor();
  // Le dessin déjà choisi reste appliqué, à côté des trois nouveaux.
  assert.match(await choices.locator('[aria-pressed=true]').innerText(), /Calque gardé/);
  await choices.getByText('Pop').click();
  await choices.locator('[aria-pressed=true]').filter({ hasText: 'Pop' }).waitFor();
  // Un nouveau lot entièrement illisible ne doit effacer ni la sélection ni les autres propositions.
  await create.click();
  await page.waitForFunction(() => window.calls.length === 10);
  await page.evaluate(() => {
    for (const i of [7, 8, 9]) window.finishChoice(i, false);
  });
  await studio.getByText(/Calque incomplet/).waitFor();
  assert.equal(await choices.getByRole('button').count(), 6, 'trois styles et trois calques');
  assert.match(await choices.locator('[aria-pressed=true]').innerText(), /Pop/);
  await studio.getByRole('button', { name: 'Mémoriser la série' }).click();
  await studio.getByText(/Série mémorisée/).waitFor();
  await page.reload();
  await open.click();
  await studio.getByRole('group', { name: 'Mes séries' }).getByRole('button').first().click();
  await studio.getByText('Partie suivante').click();
  await studio.getByText('Exporter le calque en PNG').click();
  await studio.getByText(/Calque - La clé perdue - PARTIE 2.png enregistré/).waitFor();
  const file = await readFile(resolve(downloads, 'Calque - La clé perdue - PARTIE 2.png'));
  const pixels = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + data;
    await img.decode();
    const ctx = new OffscreenCanvas(img.width, img.height).getContext('2d');
    ctx.drawImage(img, 0, 0);
    return [ctx.getImageData(540, 200, 1, 1).data[3], ...ctx.getImageData(540, 1190, 1, 1).data];
  }, file.toString('base64'));
  assert.deepEqual(pixels, [0, 39, 8, 68, 255]);
});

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

test('une idée originale reste modifiable après réouverture sans vidéo', async (page) => {
  await page.getByRole('button', { name: 'Partir d’une idée' }).click();
  const idea = page.getByLabel('Ton idée de film');
  assert.equal(await idea.evaluate((el) => el === document.activeElement), true);
  await idea.fill('Une patineuse vend ses patins');
  await idea.blur();
  const projet = page.locator('nav[aria-label=Projets] [data-project]').filter({ hasText: 'patineuse' });
  await page.locator('nav [data-film]').waitFor();
  await page.reload();
  await ouvrirProjets(page);
  await projet.click();
  assert.equal(await idea.inputValue(), 'Une patineuse vend ses patins');
  assert.equal(await page.getByRole('button', { name: 'Continuer', exact: true }).isEnabled(), true);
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
  await page.getByText('Texte jaune', { exact: true }).waitFor();
  const ouvrir = page.getByRole('button', { name: 'Musique et sous-titres' });
  await ouvrir.click();
  const editeur = page.getByRole('region', { name: 'Musique et sous-titres' });
  await editeur.getByText('Le MP4 garde le son des scènes.', { exact: false }).waitFor();
  assert.equal(await editeur.locator('audio, input[type=file], input[type=range]').count(), 0);
  await editeur.getByRole('radio', { name: 'Blanc' }).press('Space');
  await editeur.getByText('Annuler').click();
  assert.ok(await ouvrir.evaluate((el) => el === document.activeElement), 'Annuler rend le focus au bouton');
  await page.getByText('Texte jaune', { exact: true }).waitFor();
  assert.ok(await page.evaluate(async () => (await window.studio.projets.cles('media')).some((c) => c.endsWith(':music'))));
});

test('traduire et exporter les répliques sans devoir produire un film ni écraser la source', async (page, downloads) => {
  await page.getByText('Partir d’une transcription').click();
  await page.evaluate(() => {
    let incomplete = true;
    window.simuler = (_, reply) => {
      reply({ started: true, stream: true });
      reply({ part: incomplete ? '["Salut !"]' : '["Salut !","Au revoir !"]' });
      incomplete = false;
      reply({ done: true });
    };
  });
  await page.locator('input[accept=".srt,.vtt"]').setInputFiles({
    name: 'source.srt',
    mimeType: 'text/plain',
    buffer: Buffer.from('1\n00:00:01,250 --> 00:00:03,000\nHi!\n\n2\n00:00:06,000 --> 00:00:08,000\nBye!'),
  });
  await page.getByRole('button', { name: 'Traduire', exact: true }).click();
  await page.getByRole('button', { name: 'Traduire en français' }).click();
  const error = page.getByText(/Traduction incomplète/).first();
  await error.waitFor();
  await page.getByRole('button', { name: 'Traduire en français' }).click();
  const french = page.getByRole('group', { name: 'Traduction française' });
  await french.waitFor();
  assert.equal(await error.isVisible(), false);
  const use = page.getByLabel('Utiliser le français pour la prochaine adaptation');
  await use.check();
  await nouveauProjet(page);
  await page.getByRole('button', { name: 'Partir d’une transcription' }).waitFor();
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('button', { name: 'Voir la traduction' }).click();
  await french.waitFor();
  assert.ok(await use.isChecked());
  await french.getByText('SRT', { exact: true }).click();
  await page
    .getByText(/Traduction.srt enregistré/)
    .first()
    .waitFor();
  assert.match(await readFile(resolve(downloads, 'Traduction.srt'), 'utf8'), /00:00:06,000 --> 00:00:08,000\nAu revoir !/);
  assert.equal(await page.locator('#cTr').inputValue(), 'Hi!\nBye!');
  await page.locator('#cTr').fill('Hello');
  await french.waitFor({ state: 'detached' });
  assert.equal(await page.getByText('VTT', { exact: true }).count(), 0);
});

test('créer la suite conserve les secrets après fermeture sans écraser le film précédent', async (page) => {
  await importFilm(page, await readFile('test/fixtures/realisation.md', 'utf8'), false);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const sheet = await new Promise((resolve) => document.createElement('canvas').toBlob(resolve));
    await window.seed('media', id + ':char:LINA', sheet);
    await window.seed('media', id + ':video:3', await window.studioDemo.video(undefined, undefined, 0.6));
    await window.seed('state', id, { jobs: {}, imagesApproved: true });
  });
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await ouvrirProjets(page);
  await bouton('Créer l’épisode suivant · La dernière place').click();
  await page.getByText('Dernier plan', { exact: true }).waitFor();
  await page.getByText('LINA', { exact: true }).first().waitFor();
  await page.getByRole('switch', { name: 'Reprendre les images de l’épisode précédent' }).click();
  await bouton('Bible de série').click();
  const dialogue = page.getByRole('dialog', { name: 'Bible de série' });
  assert.match(await dialogue.getByLabel('Personnages, voix et relations').inputValue(), /timbre grave/);
  await dialogue.getByLabel('Secrets').fill('Ne pas dévoiler le billet.');
  await bouton('Enregistrer la bible').click();
  await dialogue.waitFor({ state: 'hidden' });
  await page.reload();
  // Les deux épisodes se rangent sur la ligne de leur série : elle garde l’ordre et mène à chacun.
  await ouvrirProjets(page);
  const serie = page.getByRole('region', { name: 'La dernière place', exact: true });
  assert.match((await serie.locator('[data-project]').allInnerTexts()).join('|'), /Épisode 1.*\|.*Épisode 2/s);
  await bouton('Reprendre l’épisode 2').click();
  await page.getByRole('switch', { name: 'Reprendre les images de l’épisode précédent', checked: false }).waitFor();
  await bouton('Bible de série').click();
  assert.equal(await dialogue.getByLabel('Secrets').inputValue(), 'Ne pas dévoiler le billet.');
  await dialogue.getByLabel('Secrets').fill('Autre version');
  await bouton('Annuler').click();
  await bouton('Bible de série').click();
  assert.equal(await dialogue.getByLabel('Secrets').inputValue(), 'Ne pas dévoiler le billet.');
  await bouton('Annuler').click();
  await ouvrirProjets(page);
  assert.equal(await serie.locator('[data-project]').count(), 2);
});

test('relier deux films les range dans l’ordre choisi, le garde après réouverture, et l’un d’eux peut en sortir', async (page) => {
  await importFilm(page, film.replace('La Robe Volée', 'Le garage de Tino : Viré'), false);
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  const projets = await ouvrirProjets(page);
  // Seul, un film n’a personne à qui se relier : la raison se lit au survol.
  const relier = bouton('Relier à une autre vidéo · Le garage de Tino : Viré');
  assert.ok(await relier.isDisabled());
  assert.match(await relier.getAttribute('title'), /deuxième vidéo/);
  await importFilm(page, film.replace('La Robe Volée', 'Le garage de Tino : Embauché'), false);
  await ouvrirProjets(page);
  await relier.click();
  const fenetre = page.getByRole('dialog', { name: 'Relier à une autre vidéo' });
  const ordre = fenetre.getByRole('list', { name: 'Ordre des épisodes' }).getByRole('listitem');
  // Une seule autre vidéo possible : elle est déjà choisie, avec le plus ancien film en premier et leur nom commun.
  assert.match((await ordre.allInnerTexts()).join('|'), /Épisode 1\s+.*Viré\|Épisode 2\s+.*Embauché/s);
  assert.equal(await fenetre.getByLabel('Nom de la série').inputValue(), 'Le garage de Tino');
  await fenetre.getByRole('button', { name: 'Monter · Le garage de Tino : Embauché' }).click();
  await fenetre.getByRole('button', { name: 'Relier les vidéos' }).click();
  await fenetre.waitFor({ state: 'hidden' });
  await page.reload();
  await ouvrirProjets(page);
  const serie = page.getByRole('region', { name: 'Le garage de Tino', exact: true });
  assert.match((await serie.locator('[data-project]').allInnerTexts()).join('|'), /Épisode 1.*Embauché.*\|.*Épisode 2.*Viré/s);
  await bouton('Retirer de la série · Le garage de Tino : Viré').click();
  await serie.waitFor({ state: 'detached' });
  assert.equal(await projets.locator('[data-project]').count(), 2);
});

test('l’ambiance et la caméra se retrouvent après réouverture, et les réglages d’un ancien brouillon se retirent', async (page) => {
  const bouton = (name) => page.getByRole('button', { name, exact: true });
  await bouton('Partir d’une idée').click();
  await page.getByLabel('Ton idée de film').fill('La patineuse et son juge');
  await allerEcran(page, 'Ambiance');
  await bouton('Nuit urbaine').click();
  await allerEcran(page, 'Caméra');
  await bouton('Dynamique').click();
  await page.locator('nav [data-film]').waitFor();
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

test('le contrôle visuel attend ton accord et distingue trois scènes même avec une seule vidéo', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  await page.evaluate(async () => {
    const [id] = await window.studio.projets.cles('pkgs');
    const video = await window.studioDemo.video(undefined, undefined, 0.5);
    for (const n of [1, 2, 3]) await window.seed('media', id + ':video:' + n, video);
    await window.seed('state', id, { imagesApproved: true, jobs: {} });
    window.analyses = [];
    window.simuler = ({ agent, images }, reply) => {
      window.analyses.push({ agent, jpeg: images.length >= 2 && images.every((v) => v.startsWith('data:image/jpeg;base64,')) });
      reply({ part: JSON.stringify({ alertes: window.analyses.length === 2 ? [{ vue: 7, detail: 'Deux badges apparaissent.' }] : [] }) });
      reply({ done: true });
    };
  });
  await ouvrirProjets(page);
  await page.locator('nav[aria-label=Projets] [data-project]').click();
  await page.getByRole('region', { name: 'À vérifier' }).getByText('Régler moi-même', { exact: true }).click();
  await page.getByRole('button', { name: /^Contrôle qualité/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Contrôle qualité' });
  await dialog.getByText('Visuel', { exact: true }).click();
  assert.deepEqual(await page.evaluate(() => window.analyses), []);
  await dialog.getByText('Activer le contrôle automatique').click();
  await dialog.getByText(/Vidéos vérifiées · 3 sur 3/).waitFor();
  assert.equal(await dialog.getByText(/Aucun écart repéré/).count(), 2);
  assert.match(await dialog.locator('article').nth(1).innerText(), /Deux badges/);
  await dialog.getByText('Arrêter le contrôle automatique').click();
  assert.deepEqual(await page.evaluate(() => window.analyses), Array(3).fill({ agent: 'codex-text', jpeg: true }));
  // La relecture rapprochée consomme du quota : une demande par clic, même quand le contrôle automatique est arrêté.
  await dialog.getByRole('button', { name: 'Regarder de plus près' }).click();
  await dialog.getByText(/Non confirmé de plus près · .*Deux badges/).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Regarder de plus près' }).count(), 0);
  assert.equal(await page.evaluate(() => window.analyses.length), 4);
});

test('« Demander à l’IA de vérifier » passe les contrôles, garde les résultats et ne dépense rien sans accord', async (page) => {
  await importFilm(page, film);
  await seedImages(page);
  await page.evaluate(await readFile('scripts/preview/demo.js', 'utf8'));
  // `localiser` : le modèle d’écoute est injoignable, la réponse des deux IA est simulée.
  const simuler = () => {
    window.demandes = [];
    window.simuler = ({ agent, text, images }, reply) => {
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
  const verifier = zone.getByRole('button', { name: 'Demander à l’IA de vérifier' });
  // Le compte des demandes est lu avant le clic, qui en est l’accord.
  const annonce = page.locator(`[id="${await verifier.getAttribute('aria-describedby')}"]`);
  await annonce.getByText(/3 vidéos.*sur ton abonnement/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.demandes), []);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-verifier.png' });
  await verifier.click();
  const liste = zone.getByRole('list', { name: 'Propositions' });
  await liste.getByText(/Un seul badge sur la veste\.\s»/).waitFor();
  await zone.getByText('L’IA vérifie ton film').waitFor({ state: 'hidden' });
  const { length: demandes } = await page.evaluate(() => window.demandes);
  // Les clips d’essai n’ont pas de son : rien à écouter. Trois vidéos, puis les images en un seul groupe.
  assert.equal(demandes, 4);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-propositions.png' });
  await zone.getByRole('button', { name: /^Appliquer · Scène 1/ }).click();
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
  assert.equal(await verifier.count(), 0);
  // Trois propositions d’abord : la liste reste courte, le reste attend un clic.
  assert.equal(await liste.getByRole('listitem').count(), 3);
  await zone.getByRole('button', { name: /^Voir les? .*autres?/ }).click();
  // Les images d’essai sont horizontales : l’app le mesure elle-même, sans l’avis de l’IA.
  await liste
    .getByText(/Image verticale 9:16/)
    .first()
    .waitFor();
  assert.equal(await zone.getByRole('button', { name: /^Garder tel quel · Scène 1/ }).count(), 0);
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
