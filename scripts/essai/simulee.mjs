// App ouverte sur « Le garage de Tino » avec un faux Higgsfield et un faux Dreamina. Sert à cliquer à la main (app-simulee.mjs) et à capturer (visite.mjs).
// Le profil est jetable et les agents IA sont absents. Ni la vraie clé, ni les vrais projets, ni les quotas ne servent.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { installerVideo } from '../../desktop/essai/preparation.mjs';
import { fauxDreamina } from '../../test/electron/faux-dreamina.mjs';
import { fauxHiggsfield } from '../../test/electron/faux-higgsfield.mjs';
import { attendreStudio, lancerElectron } from '../../test/electron/lancement.mjs';
import { restaurerTino } from '../../test/electron/tino.mjs';
import { ecrireFilmTino, scenes, videoDe } from '../../test/fixtures/garage-de-tino/film-tino.mjs';
import { dossierJetable } from '../ci/jetable.mjs';
import { prepareMacVideo } from '../release/cache-essai.mjs';

export function construire() {
  for (const args of [
    ['run', 'build'],
    ['run', '--cwd=desktop', 'build'],
  ])
    execFileSync('bun', args, { stdio: ['ignore', 'ignore', 'inherit'] });
}

export async function ouvrirSimulee({ journal } = {}) {
  const dir = dossierJetable('studio-simule');
  const telechargements = join(dir, 'Téléchargements');
  // Sans dossier d’outils, l’app téléchargerait les vrais agents. Un dossier vide les laisse absents.
  let outils = join(dir, 'outils');
  mkdirSync(outils);
  const montage = process.platform === 'darwin' && process.arch === 'arm64';
  if (montage) {
    const lot = join(prepareMacVideo('.', dir), 'darwin-arm64');
    const chemins = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
    writeFileSync(join(lot, 'outils.json'), JSON.stringify({ format: 1, empreinte: 'simule', cible: 'darwin-arm64', chemins }));
    outils = installerVideo(lot, dir);
  }
  const faux = await fauxHiggsfield({ video: videoDe, journal });
  let app;
  const fermer = async () => {
    await app?.close().catch(() => {});
    await faux.fermer();
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  };
  try {
    const film = join(dir, 'Le garage de Tino.studio');
    ecrireFilmTino(film);
    // Seedance rend toujours la même prise : assez pour cliquer chaque étape sans rien télécharger ni dépenser.
    const video = join(dir, 'seedance.mp4');
    writeFileSync(video, scenes[0].video);
    fauxDreamina(join(dir, 'profil', 'dreamina')).regler({ video });
    app = await lancerElectron({
      executablePath: createRequire(resolve('desktop/package.json'))('electron'),
      args: [resolve('desktop'), film],
      env: {
        STUDIO_DONNEES: join(dir, 'profil'),
        STUDIO_CONTENU: resolve('.output/studio'),
        STUDIO_TELECHARGEMENTS: telechargements,
        STUDIO_OUTILS: outils,
        STUDIO_HIGGSFIELD: faux.adresse,
        STUDIO_DREAMINA: resolve('test/electron/faux-dreamina.mjs'),
      },
    });
    // La page de connexion du faux Dreamina n’existe pas : son accord est donné d’avance.
    await app.evaluate(({ shell }) => {
      const ouvrir = shell.openExternal.bind(shell);
      shell.openExternal = async (url, options) => (url.startsWith('https://dreamina.capcut.com/essai') ? undefined : ouvrir(url, options));
    });
    const { page, erreurs } = await attendreStudio(app, 'simulé');
    await restaurerTino(app, page);
    return { app, page, erreurs, faux, telechargements, montage, fermer };
  } catch (e) {
    await fermer();
    throw e;
  }
}
