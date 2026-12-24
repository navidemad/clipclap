// Le parcours complet du film dans l’app de développement : transcription, coupure du moteur, montage, sauvegarde et restauration.
// Il suit les mêmes libellés que le paquet installé (desktop/essai/film.mjs). Un bouton renommé échoue donc ici,
// sans construire ni installer deux versions de l’app. Lancement : bun run test:film (scripts/ci/film.mjs fournit FFmpeg).
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { ecrireFilm, installerVideo } from '../../desktop/essai/preparation.mjs';
import { dossierJetable } from '../../scripts/ci/jetable.mjs';
import { lancerElectron, verifierDiscretion } from '../electron/lancement.mjs';

const executer = promisify(execFile);
const electron = createRequire(resolve('desktop/package.json'))('electron');
const lot = process.env.STUDIO_OUTILS_REELS;
const sortie = resolve('desktop/out-essai');
const liaison = join(sortie, 'simulation');

// Une coquille d’essai à part : les autres parcours lisent desktop/out au même moment.
function construire(dir) {
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  const config = join(dir, 'config.json');
  // Hors paquet, l’app ne cherche aucune mise à jour. L’adresse locale fermée le garantit.
  writeFileSync(config, JSON.stringify({ sortie, parcours: true, depot: 'http://127.0.0.1:9', cles: {}, delai: 1e8, intervalle: 1e8 }));
  const bun = (args) =>
    execFileSync('bun', args, {
      cwd: 'desktop',
      stdio: ['ignore', 'pipe', 'inherit'],
      env: { ...process.env, STUDIO_ESSAI_CONFIG: config },
    });
  bun(['construire.ts']);
  bun(['compile', 'essai/simulation/entree.mjs', '--outfile', liaison]);
  const { name, productName, version } = JSON.parse(readFileSync('desktop/package.json', 'utf8'));
  writeFileSync(join(sortie, 'package.json'), JSON.stringify({ name, productName, version, type: 'module', main: 'main.js' }));
}

async function ouvrir(profil, fichier) {
  const app = await lancerElectron({
    executablePath: electron,
    args: [sortie, fichier],
    env: {
      STUDIO_DONNEES: profil,
      STUDIO_CONTENU: resolve('.output/studio'),
      STUDIO_LIAISON: liaison,
      STUDIO_SERVICES: liaison,
      STUDIO_OUTILS: installerVideo(lot, profil),
    },
  });
  return { app, page: await app.firstWindow() };
}

// Les pilotes du paquet installé parlent à l’app par ce port.
async function piloter(script, profil) {
  const port = [profil, join(profil, 'session')].map((d) => join(d, 'DevToolsActivePort')).find((f) => existsSync(f));
  assert.ok(port, 'Port de pilotage absent du profil');
  const { stdout } = await executer('node', [join('desktop/essai', script), electron, profil, port], {
    env: { ...process.env, STUDIO_OUTILS_REELS: lot },
    maxBuffer: 1e7,
  });
  assert.match(stdout, /✔/);
}

test('du MP4 à la restauration, le film suit les mêmes gestes que dans l’app installée', { skip: !lot, timeout: 240_000 }, async () => {
  const dir = dossierJetable('studio-film');
  const profil = join(dir, 'profil');
  let app;
  try {
    construire(dir);
    const film = join(dir, 'Film du jour.studio');
    ecrireFilm(film);
    let page;
    ({ app, page } = await ouvrir(profil, film));
    await page.locator('dialog[open]').getByText('Restaurer une copie', { exact: true }).click();
    await page.locator('nav [data-project][aria-current=page]').filter({ hasText: 'La clé oubliée' }).waitFor({ state: 'attached' });
    await verifierDiscretion(app, 1);
    await piloter('film.mjs', profil);
    await app.close();
    app = undefined;
    const vierge = join(dir, 'vierge');
    ({ app } = await ouvrir(vierge, readFileSync(join(profil, 'sauvegarde'), 'utf8')));
    await piloter('restaurer.mjs', vierge);
  } finally {
    await app?.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});
