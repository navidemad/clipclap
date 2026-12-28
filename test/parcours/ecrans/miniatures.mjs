import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { attendre, film, importFilm, ouvrirMiniature, relancer, seedImages } from '../commun.mjs';

const grande = (page) => page.getByRole('group', { name: 'Miniature en grand' }).locator('img').first();
const versions = (page) => page.getByRole('group', { name: 'Versions', exact: true });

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
  const couleurs = studio.getByRole('group', { name: 'Couleur de la série' });
  await couleurs.getByRole('button', { name: 'Turquoise' }).click();
  // Une couleur au choix remplace la pastille : deux couleurs dominantes se contrediraient.
  await couleurs.getByLabel('Autre couleur').fill('#5a0f1e');
  assert.equal(await couleurs.getByRole('button', { pressed: true }).count(), 0);
  const before = await image.evaluate((img) => img.src);
  await studio.getByText(/1 demande ChatGPT, comptée dans ton abonnement/).waitFor();
  assert.equal(await page.evaluate(() => window.demande), undefined, 'régler l’affiche ne demande rien à ChatGPT');
  await studio.getByRole('button', { name: 'Dessiner une nouvelle version', exact: true }).click();
  await page.waitForFunction((url) => document.querySelector('[aria-label="Miniature en grand"] img')?.src !== url, before);
  const demande = await page.evaluate(() => window.demande);
  for (const attendu of [
    '« La clé dorée »',
    '« PARTIE 3 »',
    'Clé géante, lettres en or fondu. Couleur dominante : rouge sombre (#5a0f1e).',
  ])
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
    window.relues = [];
    window.relireImages = window.simuler = (question, reply) => {
      // Les images complètes se relisent sans clic : cette demande cite les idées, mais n’est pas une génération.
      if (question.text.includes('"a_relire"')) {
        const { a_relire, a_departager } = JSON.parse(question.text.slice(question.text.lastIndexOf('\n{') + 1));
        window.relues.push(a_relire.map(({ cle }) => cle));
        const avis = a_relire.map(({ cle }) => ({ cle, verdict: 'garder', raison: 'Fidèle au scénario et à ses planches.' }));
        const preferee = { cle: 'mini:2', raison: 'La serrure qui pleure se comprend en une seconde, même en tout petit.' };
        reply({ part: JSON.stringify({ avis, ...(a_departager && { preferee }) }) });
        return reply({ done: true });
      }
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
  const passer = page.getByRole('button', { name: 'Passer aux miniatures', exact: true });
  await passer.waitFor();
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-passer-miniatures.png' });
  await passer.click();
  assert.deepEqual(await page.evaluate(() => window.demandes), [], 'changer d’étape ne génère rien');
  const trois = page.getByRole('button', { name: 'Générer 3 miniatures au choix', exact: true });
  await trois.waitFor();
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-miniatures-a-generer.png' });
  await trois.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmer les 3 générations' }).click();
  await page.getByRole('heading', { name: 'Choisis ta miniature' }).waitFor();
  await page.locator('button:enabled', { hasText: 'Choisir celle-ci' }).nth(2).waitFor();
  assert.deepEqual((await page.evaluate(() => window.demandes)).sort(), [0, 1, 2]);
  // L’IA relit d’abord les images seules, puis compare les trois affiches et dit laquelle elle prendrait.
  await page.getByText(/Conseillée par/).waitFor();
  assert.deepEqual(await page.evaluate(() => window.relues), [
    ['scene:1', 'scene:2', 'scene:3'],
    ['mini', 'mini:2', 'mini:3'],
  ]);
  assert.match(await page.locator('#job-mini\\:2').innerText(), /Conseillée par[\s\S]*Pourquoi celle-ci/);
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-conseil.png' });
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
  // L’accord se donne sans revenir aux images, et la barre ne passe ni sous la file ni hors de la fenêtre.
  const accord = page.getByRole('button', { name: 'Valider les images', exact: true });
  const [barre, reglages, fileBas] = [
    await accord.boundingBox(),
    await page.locator('#action-mini').boundingBox(),
    await page.locator('section[aria-label="Avancement"]').boundingBox(),
  ];
  assert.ok(barre.y + barre.height <= fileBas.y, 'l’accord reste au-dessus de la file');
  assert.ok(reglages.y + reglages.height <= barre.y, 'l’accord ne couvre pas les réglages');
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-miniature-accord.png' });
  await accord.click();
  await page
    .getByRole('dialog', { name: 'Vérifie les images' })
    .getByRole('button', { name: /^Valider les 3 images et la miniature/ })
    .click();
  await page.getByRole('list', { name: 'Étapes du film' }).locator('[aria-current=step]').filter({ hasText: 'Animation' }).waitFor();
});

test('une série reprend son numéro après redémarrage et exporte deux parties sans génération ni écrasement', async (page, downloads, app) => {
  const open = page.getByRole('button', { name: 'Studio de miniatures' });
  const studio = page.locator('#main');
  await open.click();
  await studio.getByLabel('Titre sur l’image').fill('La clé');
  await studio.getByLabel('Partie', { exact: true }).fill('12');
  await studio.getByRole('button', { name: 'Mémoriser la série' }).click();
  await studio.getByText(/Série mémorisée\./).waitFor();
  // Un autre numéro ensuite : reprendre la série doit rendre le sien.
  await studio.getByLabel('Partie', { exact: true }).fill('2');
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
  assert.equal(await studio.getByLabel('Partie', { exact: true }).inputValue(), '12');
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
  // Un épisode complet n’a pas de partie : en garder une écrirait deux mentions qui se contredisent.
  await studio.getByRole('group', { name: 'Mention' }).getByRole('button', { name: 'Épisode complet' }).click();
  assert.equal(await studio.getByLabel('Partie', { exact: true }).inputValue(), '');
  await studio.getByText('Exporter en PNG').click();
  await studio.getByText(/ÉPISODE COMPLET.png enregistré/).waitFor();
});

test('trois titres ChatGPT en parallèle, seul le titre manquant est relancé et le choix reste exportable après réouverture', async (page, downloads) => {
  const open = page.getByRole('button', { name: 'Studio de miniatures' });
  await open.click();
  const studio = page.locator('#main');
  await studio.getByLabel('Titre sur l’image').fill('La clé perdue');
  await studio.locator('input[type=file]').setInputFiles(resolve('src/public/icon128.png'));
  await studio.getByLabel('Ambiance du titre').fill('Éclairs');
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
  const create = studio.getByRole('button', { name: 'Dessiner 3 titres avec ChatGPT' });
  const choices = versions(page);
  await create.click();
  // Aucune réponse avant les trois départs. L’annulation conserve la première arrivée.
  await page.waitForFunction(() => window.calls.length === 3);
  await page.evaluate(() => window.finishChoice(2));
  await choices.getByText('Mystère').waitFor();
  await studio.getByText('Arrêter le dessin').click();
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
  assert.match(await choices.locator('[aria-pressed=true]').innerText(), /Titre gardé/);
  await choices.getByText('Pop').click();
  await choices.locator('[aria-pressed=true]').filter({ hasText: 'Pop' }).waitFor();
  // Un nouveau lot entièrement illisible ne doit effacer ni la sélection ni les autres propositions.
  await create.click();
  await page.waitForFunction(() => window.calls.length === 10);
  await page.evaluate(() => {
    for (const i of [7, 8, 9]) window.finishChoice(i, false);
  });
  await studio.getByText(/Titre incomplet/).waitFor();
  assert.equal(await choices.getByRole('button').count(), 4, 'trois titres de ChatGPT et le titre simple');
  assert.match(await choices.locator('[aria-pressed=true]').innerText(), /Pop/);
  await studio.getByRole('button', { name: 'Mémoriser la série' }).click();
  await studio.getByText(/Série mémorisée/).waitFor();
  await page.reload();
  await open.click();
  await studio.getByRole('group', { name: 'Mes séries' }).getByRole('button').first().click();
  await studio.getByText('Partie suivante').click();
  await studio.getByText('Exporter le titre seul').click();
  await studio.getByText(/Titre - La clé perdue - PARTIE 2.png enregistré/).waitFor();
  const file = await readFile(resolve(downloads, 'Titre - La clé perdue - PARTIE 2.png'));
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
