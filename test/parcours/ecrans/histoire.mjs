import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { nouveauProjet, ouvrirProjets } from '../../electron/lancement.mjs';
import { testStudio as test } from '../app.mjs';
import { allerEcran, attendre } from '../commun.mjs';

test('l’aperçu suit la fin de la réponse, sauf quand on remonte pour relire', async (page) => {
  await page.evaluate(() => {
    window.simuler = ({ check }, reply) => {
      // Ouvrir « Demande » vérifie d’abord le compte.
      if (check) return reply({ done: true });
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

test('la relecture arrive sans clic, s’annonce en haut et ne déplace aucun bouton sous la souris', async (page) => {
  await page.evaluate(() => {
    window.simuler = ({ check }, reply) => {
      if (!check) reply({ part: 'Un quai désert.\n\n'.repeat(5) });
      reply({ done: true });
    };
    window.relireHistoire = (_, reply) => {
      window.relectures = (window.relectures ?? 0) + 1;
      window.finir = () => {
        const points = [{ titre: 'Scène 2 trop chargée', pourquoi: 'Trois gestes.', demande: 'Garde un seul geste.' }];
        reply({ part: JSON.stringify({ verdict: 'a_retoucher', avis: 'Presque.', points }) });
        reply({ done: true });
      };
    };
  });
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Au bord de la mer');
  await allerEcran(page, 'Demande');
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  await page.getByText(/relit ton histoire…/).waitFor();
  // Rien n’attend la relecture : on peut déjà valider ou modifier.
  const boutons = [page.locator('#writeFilm'), page.getByRole('button', { name: /3 accroches/ }), page.locator('#cAsk')];
  for (const b of boutons) assert.ok(await b.isEnabled());
  const places = () => Promise.all(boutons.map((b) => b.evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY))));
  const avant = await places();
  await page.evaluate(() => window.finir());
  await page.getByText(/propose une retouche/).waitFor();
  assert.deepEqual(await places(), avant);
  await page.getByRole('link', { name: 'Voir la relecture' }).click();
  await page.getByRole('button', { name: 'Appliquer cette retouche' }).waitFor();
  if (process.env.STUDIO_CAPTURES) await page.screenshot({ path: process.env.STUDIO_CAPTURES + '-relecture.png' });
  assert.equal(await page.evaluate(() => window.relectures), 1);
});

test('remonter dans une scène la garde ouverte quand l’IA passe à la suivante, sans faire défiler la page', async (page) => {
  await page.evaluate(() => {
    window.simuler = ({ check }, reply) => {
      if (check) return reply({ done: true });
      window.reply = reply;
      reply({ started: true, stream: true });
    };
  });
  const recevoir = (part) => page.evaluate((part) => window.reply({ part }), part);
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Au bord de la mer');
  await allerEcran(page, 'Demande');
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  await attendre(page, () => !!window.reply);
  await recevoir('Un quai désert.');
  await page.evaluate(() => {
    window.reply({ done: true });
    window.reply = undefined;
  });
  await page.locator('#writeFilm').click();
  await attendre(page, () => !!window.reply);
  const image = '### PROMPT IMAGE\n```\n' + 'Un quai désert.\n'.repeat(80);
  await recevoir('# HISTOIRE : Le quai\nScènes : 3\n## SCÈNE 1 — Le quai — 6 secondes\n' + image);
  const texte = page.getByRole('region', { name: /^Réponse en cours/ });
  const suit = () => texte.evaluate((el) => el.scrollTop > 0 && el.scrollHeight - el.clientHeight - el.scrollTop < 5);
  assert.ok(await suit());
  await recevoir('Le bateau approche.\n');
  assert.ok(await suit());
  assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight), 'Le panneau tient dans la fenêtre');
  // L’événement de défilement n’arrive qu’à l’image suivante, et la suite du texte peut passer avant lui sur une machine chargée.
  // Le retenir jusqu’à l’arrivée de la scène 2 rend cet ordre certain.
  await texte.evaluate((el) => {
    const retenir = (e) => e.stopImmediatePropagation();
    window.addEventListener('scroll', retenir, true);
    window.relacher = () => {
      window.removeEventListener('scroll', retenir, true);
      el.dispatchEvent(new Event('scroll'));
    };
    el.scrollTop = 100;
  });
  await recevoir('```\n### Version normale : 6 s\n```\nIl attend.\n```\n## SCÈNE 2 — Le train — 6 secondes\n' + image);
  await page.getByRole('button', { name: 'Scène 2, en cours d’écriture' }).waitFor();
  await page.evaluate(() => window.relacher());
  await texte.getByRole('heading', { name: /^Le quai/ }).waitFor();
  assert.equal(await texte.evaluate((el) => el.scrollTop), 100, 'Le créateur reste à la ligne qu’il relisait');
  await page.getByRole('button', { name: 'Revenir au passage en cours' }).click();
  await texte.getByRole('heading', { name: /^Le train/ }).waitFor();
  assert.ok(await suit());
  await page.getByRole('button', { name: 'Arrêter', exact: true }).click();
  await texte.waitFor({ state: 'detached' });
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

test('la modification amène le clavier à la dernière réponse et laisse la validation au créateur', async (page) => {
  await page.evaluate(() => {
    window.envois = 0;
    window.simuler = ({ check }, reply) => {
      // Ouvrir « Demande » vérifie d’abord le compte.
      if (check) return reply({ done: true });
      const phrase = ++window.envois === 1 ? 'Ils reviennent plus.' : 'Ils ne reviennent plus.';
      reply({ started: true, stream: true });
      reply({
        part:
          Array.from({ length: 60 }, (_, i) => 'Plan ' + i + ' sur le quai.').join('\n\n') +
          '\n\n## Répliques\n**Scène 1**\nTino : ' +
          phrase,
      });
      reply({ done: true });
    };
  });
  await page.getByText('Partir d’une transcription').click();
  await page.locator('#cTr').fill('Au bord de la mer');
  await allerEcran(page, 'Demande');
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  await page.locator('#cAsk').fill('Lève l’ambiguïté.');
  await page.getByRole('button', { name: 'Envoyer la modification' }).press('Enter');
  const cible = page.locator('#derniereReponse');
  await cible.waitFor();
  await attendre(page, () => document.activeElement.id === 'derniereReponse');
  const y = (await cible.boundingBox()).y;
  assert.ok(y > 0 && y < (await page.evaluate(() => innerHeight)) / 2);
  assert.equal((await page.locator('#turns mark').innerText()).trim(), 'ne');
  await page.getByText('Lire la proposition complète et les échanges').click();
  await page.getByRole('button', { name: 'Aller à la dernière réponse' }).click();
  await cible.waitFor();
  assert.ok(await page.locator('#writeFilm').isEnabled());
  assert.equal(await page.evaluate(() => window.envois), 2);
});
