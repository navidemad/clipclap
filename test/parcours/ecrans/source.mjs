import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { nouveauProjet, ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { attendre, film, importFilm } from '../commun.mjs';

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
