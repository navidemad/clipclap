import assert from 'node:assert/strict';
import { allerImport, ouvrirImport } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { film, importFilm } from '../commun.mjs';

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

test('la fenêtre d’import dit ce que chaque fichier ajoute, et accepte chacun de ceux qu’elle annonce', async (page) => {
  await ouvrirImport(page);
  const types = page.getByRole('list', { name: 'Ce que fait chaque fichier' });
  assert.equal(await types.getByRole('listitem').count(), 3);
  const annonces = (await types.innerText()).match(/\.[a-z-]+(?=,|\s|$)/g).filter((x) => /^\.[a-z]/.test(x));
  const acceptes = (await page.locator('dialog input[type=file]').getAttribute('accept')).split(',').map((x) => x.trim());
  assert.deepEqual(annonces.sort(), acceptes.sort());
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

test('la touche Entrée ouvre directement l’import et le mouvement réduit conserve seulement le fondu', async (page) => {
  const button = await allerImport(page);
  const modal = page.getByRole('dialog');
  // Les parcours tournent en mouvement réduit : revenir au réglage courant pour voir que le clavier, lui, n’anime rien.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await button.press('Enter');
  assert.equal(await modal.evaluate((el) => el.getAnimations().length), 0);
  await page.keyboard.press('Escape');
  await modal.waitFor({ state: 'hidden' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button.click();
  assert.equal(await modal.evaluate((el) => getComputedStyle(el).transitionProperty), 'opacity');
  assert.equal(await modal.evaluate((el) => getComputedStyle(el).transform), 'none');
});
