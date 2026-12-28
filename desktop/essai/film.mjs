// Parcours du film, dans le paquet mis à jour ou dans l’app de développement. Vrais moteurs multimédias, réponses synthétiques des agents.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as attendre } from 'node:timers/promises';
import { chromium } from 'playwright';
import { inventaire } from './inventaire.mjs';

const [profil, port] = process.argv.slice(3);
const ici = (nom) => join(profil, nom);
const racine = resolve(import.meta.dirname, '../..');
// Les projets ont leur page, ouverte depuis la barre latérale.
async function ouvrirFilm(page, titre) {
  const menu = page.getByRole('navigation', { name: 'Projets' });
  if (!(await menu.isVisible())) await page.getByRole('button', { name: 'Projets', exact: true }).click();
  await menu.locator('[data-project]').filter({ hasText: titre }).first().click();
}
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
// Les poids et l’archive du moteur sont réutilisés entre deux essais locaux, sans réseau. L’app
// revérifie leurs SHA-256 avant l'inférence. STUDIO_VOIX teste le départ à froid.
const cache = process.platform === 'darwin' && join(homedir(), 'Library/Caches/studio-ci/qwen');
function copierPoids(de, vers) {
  if (!existsSync(de)) return;
  mkdirSync(vers, { recursive: true });
  for (const nom of readdirSync(de)) {
    if (/\.gguf$|^llama-.*\.tar\.gz$/.test(nom)) copyFileSync(join(de, nom), join(vers, nom), constants.COPYFILE_FICLONE);
  }
}
const commandes = () =>
  readFileSync(ici('commandes'), 'utf8')
    .trim()
    .split('\n')
    .map((l) => JSON.parse(l));
const navigateur = await chromium.connectOverCDP('http://127.0.0.1:' + readFileSync(port, 'utf8').split(/\r?\n/)[0]);
const contexte = navigateur.contexts()[0];
contexte.setDefaultTimeout(20000);
let page = contexte.pages().find((p) => p.url().startsWith('studio://app/studio.html'));
// Le détail d’une étape peut reprendre mot pour mot le libellé de son bouton.
const bouton = (name) => page.getByRole('button', { name, exact: true });
try {
  // « Nouveau projet » n’existe que dans la page Projets.
  await bouton('Projets').click();
  await bouton('Nouveau projet').click();
  // Un profil neuf commence par la préparation : elle vérifie les comptes seule, puis laisse la place au point de départ.
  await page.getByRole('button', { name: /^Adapter une vidéo MP4/ }).click();
  await page.locator('input[accept="video/*"]').first().setInputFiles(ici('source.mp4'));
  if (cache) copierPoids(cache, ici('qwen'));
  await bouton('Transcrire la vidéo').click();
  // Le texte affiché confirme la fin de l'écriture et sa relecture par la fenêtre.
  await page.waitForFunction(() => /studio/i.test(document.querySelector('#cTr')?.value), {}, { timeout: 1_800_000, polling: 500 });
  const suivi = await page.evaluate(() => window.studio.transcription.etat());
  assert.equal(suivi.fin, 'ok', suivi.stage);
  assert.equal(suivi.model, 'Qwen3-ASR 1.7B');
  if (cache) copierPoids(ici('qwen'), cache);
  console.log('✔ MP4 importé et transcrit');
  // La source prête ouvre l’étape Histoire, puis sa partie Demande.
  await page
    .getByRole('list', { name: 'Étapes du film' })
    .getByRole('button', { name: /2 Histoire/ })
    .click();
  await page.getByRole('navigation', { name: 'Onglets : Histoire' }).getByRole('button', { name: 'Demande', exact: true }).click();
  await page.getByRole('button', { name: /Demander l.adaptation/ }).click();
  await page.getByRole('button', { name: /Valider l.adaptation/ }).click();
  await bouton('Générer les planches').click();
  await bouton('Confirmer les 2 générations').click();
  for (let i = 0; i < 200 && !existsSync(ici('premiere')); i++) await attendre(100);
  const premier = readFileSync(ici('premiere'), 'utf8');
  await ouvrirFilm(page, 'La clé oubliée');
  await page.locator('nav [data-film][aria-current=page]').filter({ hasText: 'La clé oubliée' }).waitFor({ state: 'attached' });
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
  await ouvrirFilm(page, 'La Robe Volée');
  // La première planche doit revenir sans clic. Le lot et la vérification du compte restent à la main.
  await page.getByText('Prête', { exact: true }).first().waitFor();
  assert.deepEqual(
    commandes()
      .filter((c) => c.phase === 'envoi')
      .map((c) => c.id),
    [premier],
  );
  const verifier = bouton('Vérifier ChatGPT');
  if (await verifier.isVisible()) await verifier.click();
  await bouton('Générer les planches').click();
  // Les planches reçues restent à l’écran jusqu’à ce clic, qui ne génère rien.
  await bouton('Passer aux images').click();
  await bouton('Générer 3 images').click();
  await bouton('Confirmer les 3 générations').click();
  // Les images reçues, la miniature attend son propre clic, dans son studio.
  await bouton('Passer à la miniature').click({ timeout: 60000 });
  await bouton('Dessiner l’affiche').click();
  // L’accord se donne depuis le studio : il ouvre d’abord la revue des trois images et de la miniature.
  await bouton('Valider les images').click({ timeout: 60000 });
  await bouton('Valider les 3 images et la miniature').waitFor();
  assert.ok(commandes().some((c) => c.id === premier && c.phase === 'lecture'));
  assert.ok(!commandes().some((c) => c.agent === 'grok'));
  assert.equal(await bouton('Générer les 3 vidéos').count(), 0);
  await bouton('Valider les 3 images et la miniature').click();
  await bouton('Générer les 3 vidéos').click();
  await bouton('Confirmer les 3 générations').click();
  // Les vidéos reçues, le Studio ouvre le Montage ; le MP4 se crée à l’étape Export.
  await bouton('Passer à l’export').click({ timeout: 60000 });
  await bouton('Créer le MP4').waitFor({ timeout: 60000 });
  await bouton('Créer le MP4').click();
  const film = page.getByRole('region', { name: 'Dernier montage' });
  await film.waitFor({ timeout: 90000 });
  // Les relectures partent sans clic : elles n’ajoutent ni écriture ni génération.
  assert.deepEqual(
    commandes()
      .filter((c) => c.phase !== 'relecture')
      .slice(0, 2)
      .map((c) => c.phase),
    ['adaptation', 'package'],
  );
  const envois = commandes().filter((c) => c.phase === 'envoi');
  assert.equal(new Set(envois.map((c) => c.id)).size, envois.length);
  assert.equal(envois.filter((c) => c.agent === 'grok').length, 3);
  assert.equal(envois.filter((c) => c.agent === 'codex').length, 6);
  console.log('✔ Après coupure, récupération sans nouvel envoi', JSON.stringify(commandes()));
  // Le MP4 se lit à sa place, d’un clic sur l’image.
  await film.getByRole('button', { name: 'Lire le film' }).click();
  await page.waitForFunction(() => document.querySelector('[aria-label="Dernier montage"] figure video')?.currentTime > 0);
  assert.deepEqual(
    await film.locator('figure video').evaluate((v) => [v.videoWidth, v.videoHeight, Math.round(v.duration)]),
    [1080, 1920, 6],
  );
  await page.getByRole('button', { name: 'Réglages' }).click();
  await bouton('Sauvegarde').click();
  await bouton('Tout sauvegarder').click();
  await page.getByText(/Sauvegarde créée/).waitFor();
  const copie = readdirSync(ici('sortie')).find((n) => n.endsWith('.clipclap'));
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
