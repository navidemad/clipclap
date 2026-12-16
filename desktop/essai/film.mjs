// Parcours du paquet mis à jour. Vrais moteurs multimédias, réponses synthétiques des agents.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { chromium } from 'playwright';
import { inventaire } from './inventaire.mjs';

const [profil, port] = process.argv.slice(3);
const ici = (nom) => join(profil, nom);
const racine = resolve(import.meta.dirname, '../..');
const lot = process.env.STUDIO_OUTILS_REELS;
const ffmpeg = join(lot, JSON.parse(readFileSync(join(lot, 'outils.json'), 'utf8')).chemins.ffmpeg);
const video = (nom, source, duree) =>
  execFileSync(ffmpeg, [
    '-v',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    'color=blue:s=144x256:r=30',
    ...source,
    '-c:v',
    'libx264',
    '-c:a',
    'aac',
    '-t',
    duree,
    ici(nom),
  ]);
video('source.mp4', ['-i', join(racine, 'test/fixtures/voix-fr.mp3')], '10');
video('scene.mp4', ['-f', 'lavfi', '-i', 'sine=frequency=440'], '2');
copyFileSync(join(racine, 'src/public/icon128.png'), ici('planche.png'));
copyFileSync(join(racine, 'test/fixtures/conforme.md'), ici('package.md'));
const commandes = () =>
  readFileSync(ici('commandes'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
const navigateur = await chromium.connectOverCDP('http://127.0.0.1:' + readFileSync(port, 'utf8').split(/\r?\n/)[0]);
const contexte = navigateur.contexts()[0];
contexte.setDefaultTimeout(20000);
let page = contexte.pages().find((p) => p.url().startsWith('studio://app/studio.html'));
const texte = (t) => page.getByText(t, { exact: true });
try {
  await page.locator('input[accept="video/*"]').first().setInputFiles(ici('source.mp4'));
  await texte('Transcrire la vidéo').click();
  await page.waitForFunction(() => document.querySelector('#cTr')?.value.trim().length > 5, {}, { timeout: 180000 });
  console.log('✔ MP4 importé et transcrit dans le paquet');
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  await page.getByRole('button', { name: /Valider l.adaptation/ }).click();
  await texte('Générer les planches').click();
  for (let i = 0; i < 200 && !existsSync(ici('premiere')); i++) await attendre(100);
  const premier = readFileSync(ici('premiere'), 'utf8');
  await page.locator('nav [data-project]').filter({ hasText: 'Même titre' }).first().click();
  await page.locator('nav [data-project][aria-current=page]').filter({ hasText: 'Même titre' }).waitFor();
  const ferme = page.waitForEvent('close');
  writeFileSync(ici('couper'), '1');
  await ferme;
  assert.ok(existsSync(ici('panne')));
  for (let i = 0; i < 100; i++) {
    page = contexte.pages().find((p) => p.url().startsWith('studio://app/studio.html'));
    if (page) break;
    await attendre(100);
  }
  assert.ok(page, 'La fenêtre doit pouvoir rouvrir le film après la panne');
  await page.locator('nav [data-project]').filter({ hasText: 'La Robe Volée' }).first().click();
  await page
    .getByText(/^Récupérer :/)
    .first()
    .click();
  await texte('Générer les planches').click();
  await texte('Générer les images et la miniature').click();
  await texte('Valider les images').waitFor({ timeout: 60000 });
  assert.ok(commandes().some((c) => c.id === premier && c.phase === 'lecture'));
  assert.ok(!commandes().some((c) => c.agent === 'grok'));
  assert.equal(await texte('Générer les vidéos').count(), 0);
  await texte('Valider les images').click();
  await texte('Générer les vidéos').click();
  await texte('Créer le MP4').waitFor({ timeout: 60000 });
  // Le dossier de l'ancien profil n'est plus autorisé. Choisir la sortie isolée de l'essai.
  await page.getByRole('button', { name: 'Réglages' }).click();
  await texte('Revenir à Téléchargements').click();
  await texte('Revenir à Téléchargements').waitFor({ state: 'detached' });
  await page.locator('nav [data-project]').filter({ hasText: 'La Robe Volée' }).first().click();
  await texte('Créer le MP4').click();
  await texte('Regarder le film').waitFor({ timeout: 90000 });
  assert.deepEqual(
    commandes()
      .slice(0, 2)
      .map((c) => c.phase),
    ['adaptation', 'package'],
  );
  const envois = commandes().filter((c) => c.phase === 'envoi');
  assert.equal(new Set(envois.map((c) => c.id)).size, envois.length);
  assert.equal(envois.filter((c) => c.agent === 'grok').length, 3);
  assert.equal(envois.filter((c) => c.agent === 'codex').length, 6);
  console.log('✔ Après coupure, récupération sans nouvel envoi', JSON.stringify(commandes()));
  await texte('Regarder le film').click();
  await page.waitForFunction(() => document.querySelector('dialog[open] video')?.readyState >= 2);
  assert.deepEqual(
    await page.locator('dialog[open] video').evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)]),
    [720, 1280, 6],
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Réglages' }).click();
  await texte('Sauvegarder tout le studio').click();
  await page.getByText(/Sauvegarde créée/).waitFor();
  const copie = readdirSync(ici('sortie')).find((n) => n.endsWith('.studio-local'));
  writeFileSync(ici('sauvegarde'), ici(join('sortie', copie)));
  writeFileSync(ici('attendu'), JSON.stringify(await inventaire(page)));
  console.log('✔ Film lu, sauvegarde créée');
} catch (e) {
  if (page && !page.isClosed()) console.error((await page.locator('body').innerText()).slice(0, 2000));
  for (const n of ['commandes', 'diagnostic']) if (existsSync(ici(n))) console.error(readFileSync(ici(n), 'utf8'));
  throw e;
} finally {
  await navigateur.close();
}
