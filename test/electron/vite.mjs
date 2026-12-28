// `bun run app:dev` : la vraie app affiche les pages de Vite et reçoit les retouches en direct.
// Les retouches se font dans une copie des sources : ce test ne modifie jamais le worktree.
// Prérequis : `bun run --cwd=desktop build`.
import assert from 'node:assert/strict';
import { constants, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { servirVite } from '../../scripts/release/vite.mjs';
import { attendreStudio, lancerElectron, ouvrirProjets } from './lancement.mjs';

const racine = resolve(import.meta.dirname, '../..');
const electron = createRequire(join(racine, 'desktop/package.json'))('electron');
// Hors de la copie : Tailwind y relit ses classes à chaque fichier écrit.
const donnees = mkdtempSync(join(tmpdir(), 'studio-vite-'));
let copie;
let vite;

before(async () => {
  mkdirSync(join(racine, '.output'), { recursive: true });
  // Sous .output, la copie est ignorée par Git et retrouve les dépendances du worktree.
  copie = mkdtempSync(join(racine, '.output/essai-vite-'));
  for (const nom of ['src', 'studio.html', 'kit.html', 'atelier.html', 'transcription.html', 'vite.config.ts'])
    cpSync(join(racine, nom), join(copie, nom), { recursive: true, mode: constants.COPYFILE_FICLONE });
  // Son propre manifeste donne à la copie son cache Vite, à part de celui d’un `bun run dev` ouvert.
  // macOS signale les fichiers copiés avec retard, et Vite les prendrait pour des retouches : attendre que le dernier soit vu.
  await new Promise((ok) => {
    const ecrire = () => writeFileSync(join(copie, 'package.json'), '{"type":"module"}');
    const relance = setInterval(ecrire, 500);
    const veille = watch(copie, { recursive: true }, (_type, nom) => {
      if (nom !== 'package.json') return;
      clearInterval(relance);
      veille.close();
      ok();
    });
    ecrire();
  });
  vite = await servirVite(copie);
});
after(async () => {
  await vite?.fermer();
  for (const dossier of [donnees, copie]) if (dossier) rmSync(dossier, { recursive: true, force: true, maxRetries: 5 });
});

function retoucher(nom, avant, apres) {
  const texte = readFileSync(join(copie, nom), 'utf8');
  assert.ok(texte.includes(avant), `${nom} ne contient plus « ${avant} »`);
  writeFileSync(join(copie, nom), texte.replace(avant, apres));
}

test('une retouche s’affiche sans recharger la page, et ne touche jamais une production en cours', async () => {
  // Des comptes déjà vérifiés : sinon « Projets » mène à la préparation.
  mkdirSync(join(donnees, 'profil'));
  writeFileSync(join(donnees, 'profil/reglages.json'), JSON.stringify({ comptes: { verifies: ['gpt', 'grok', 'claude', 'wan'] } }));
  const { app, page, erreurs } = await attendreStudio(
    await lancerElectron({
      executablePath: electron,
      args: [join(racine, 'desktop'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env: {
        STUDIO_DONNEES: join(donnees, 'profil'),
        STUDIO_TELECHARGEMENTS: join(donnees, 'sortie'),
        STUDIO_CONTENU: '',
        STUDIO_VITE: String(vite.port),
      },
    }),
    'vite',
    // Sans build, le premier affichage transforme 500 modules.
    60000,
  );
  try {
    // Le vrai pont, sous la vraie origine : le faux pont de `bun run dev` cacherait les erreurs de la coquille.
    assert.deepEqual(await page.evaluate(() => [location.href, window.studio.pont, 'studioDemo' in window]), [
      'studio://app/studio.html',
      3,
      false,
    ]);

    // Cet écran n’est pas enregistré : un rechargement reviendrait au point de départ.
    await ouvrirProjets(page);
    await page.evaluate(() => {
      window.temoin = true;
    });
    const debut = performance.now();
    retoucher('src/components/ProjectsView.svelte', 'Nouveau projet', 'Nouveau film retouché');
    await page.getByRole('button', { name: 'Nouveau film retouché', exact: true }).waitFor();
    console.log(`Retouche affichée en ${Math.round(performance.now() - debut)} ms`);
    assert.equal(await page.evaluate(() => window.temoin), true, 'La page s’est rechargée');

    // Les pages du moteur s’ouvrent hors de la fenêtre. Sans ordre de travail, elles chargent leur code et attendent.
    // Importer leur entrée échoue si un seul de leurs modules manque.
    const ouvrirMoteur = (nom, entree) =>
      app.evaluate(
        async ({ WebContentsView }, [nom, entree]) => {
          const vue = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } });
          globalThis.moteurs ??= [];
          globalThis.moteurs.push(vue);
          await vue.webContents.loadURL(`studio://app/${nom}.html`);
          await vue.webContents.executeJavaScript(`import('/src/entrypoints/${entree}').then(() => { window.temoin = true; })`);
        },
        [nom, entree],
      );
    await ouvrirMoteur('atelier', 'atelier.svelte.ts');
    await ouvrirMoteur('transcription', 'transcription.ts');

    // Un module partagé ne se remplace pas à chaud : la fenêtre se recharge, le moteur garde le code de son départ.
    const rechargee = page.waitForEvent('load', { timeout: 30000 });
    for (const nom of ['passages', 'db']) retoucher(`src/lib/${nom}.ts`, 'export', '// retouche\nexport');
    await rechargee;
    await page.getByRole('heading', { name: /^(Nouveau projet|Préparation)$/ }).waitFor();
    assert.equal(await page.evaluate(() => window.temoin), undefined);
    assert.deepEqual(
      await app.evaluate(() => Promise.all(globalThis.moteurs.map((vue) => vue.webContents.executeJavaScript('window.temoin')))),
      [true, true],
    );
    assert.deepEqual(erreurs, []);
  } finally {
    await app.close();
  }
});
