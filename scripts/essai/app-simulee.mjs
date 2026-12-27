// Ouvre l’app sur « Le garage de Tino » avec un faux Higgsfield : cliquer chaque étape d’Happy Wan sans compte ni dépense.
// Le profil est jetable et les agents IA sont absents. Ni la vraie clé, ni les vrais projets, ni les quotas ne servent.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { installerVideo } from '../../desktop/essai/preparation.mjs';
import { fauxHiggsfield } from '../../test/electron/faux-higgsfield.mjs';
import { attendreStudio, lancerElectron } from '../../test/electron/lancement.mjs';
import { restaurerTino } from '../../test/electron/tino.mjs';
import { ecrireFilmTino, videoDe } from '../../test/fixtures/garage-de-tino/film-tino.mjs';
import { dossierJetable } from '../ci/jetable.mjs';
import { prepareMacVideo } from '../release/cache-essai.mjs';

process.chdir(resolve(import.meta.dirname, '../..'));
for (const args of [
  ['run', 'build'],
  ['run', '--cwd=desktop', 'build'],
])
  execFileSync('bun', args, { stdio: ['ignore', 'ignore', 'inherit'] });

const dir = dossierJetable('studio-simule');
const telechargements = join(dir, 'Téléchargements');
// Sans dossier d’outils, l’app téléchargerait les vrais agents. Un dossier vide les laisse absents.
let outils = join(dir, 'outils');
mkdirSync(outils);
if (process.platform === 'darwin' && process.arch === 'arm64') {
  const lot = join(prepareMacVideo('.', dir), 'darwin-arm64');
  const chemins = { ffmpeg: 'ffmpeg', ffprobe: 'ffprobe' };
  writeFileSync(join(lot, 'outils.json'), JSON.stringify({ format: 1, empreinte: 'simule', cible: 'darwin-arm64', chemins }));
  outils = installerVideo(lot, dir);
}

const COMMANDES = {
  refus: 'la prochaine vidéo est refusée pour son contenu (non facturée)',
  echec: 'la prochaine vidéo échoue (non facturée)',
  perdue: 'la prochaine commande est acceptée, mais sa réponse se perd',
  hausse: 'le prix double',
  pause: 'les vidéos en cours restent en préparation',
  suite: 'les vidéos en cours reprennent',
};
const faux = await fauxHiggsfield({
  video: videoDe,
  journal(ligne) {
    const { videos, usd } = faux.facture;
    console.log(`${ligne}   [${videos} vidéo${videos > 1 ? 's' : ''}, ${usd.toFixed(2).replace('.', ',')} $ fictifs]`);
  },
});
const etapes = new Map();
let fin = 'completed';
let enPause = false;
faux.etapes = ({ id }) => {
  if (!etapes.has(id)) {
    etapes.set(id, ['queued', 'in_progress', fin]);
    fin = 'completed';
  }
  return enPause ? ['in_progress'] : etapes.get(id);
};
const agir = {
  refus: () => {
    fin = 'nsfw';
  },
  echec: () => {
    fin = 'failed';
  },
  perdue: () => faux.panne('envoi', 'perdre'),
  hausse: () => {
    for (const definition in faux.tarifs) faux.tarifs[definition] *= 2;
  },
  pause: () => {
    enPause = true;
  },
  suite: () => {
    enPause = false;
  },
};

// STUDIO_VISIBLE=0 garde la fenêtre masquée, pour vérifier ce script sans déranger.
process.env.STUDIO_VISIBLE ??= '1';
let app;
try {
  const film = join(dir, 'Le garage de Tino.studio');
  ecrireFilmTino(film);
  app = await lancerElectron({
    executablePath: createRequire(resolve('desktop/package.json'))('electron'),
    args: [resolve('desktop'), film],
    env: {
      STUDIO_DONNEES: join(dir, 'profil'),
      STUDIO_CONTENU: resolve('.output/studio'),
      STUDIO_TELECHARGEMENTS: telechargements,
      STUDIO_OUTILS: outils,
      STUDIO_HIGGSFIELD: faux.adresse,
    },
  });
  const fermee = new Promise((ok) => app.once('close', ok));
  const { page } = await attendreStudio(app, 'simulé');
  await restaurerTino(app, page);
  console.log(`\nFaux Happy Wan prêt : aucune vidéo n’est payée. Films exportés, jusqu’à la fermeture : ${telechargements}`);
  for (const [nom, effet] of Object.entries(COMMANDES)) console.log(`  ${nom.padEnd(7)} ${effet}`);
  const terminal = createInterface({ input: process.stdin });
  terminal.on('line', (saisie) => {
    const nom = saisie.trim();
    if (!nom) return;
    if (!Object.hasOwn(agir, nom)) return console.log(`Commandes : ${Object.keys(agir).join(', ')}`);
    agir[nom]();
    console.log(`✔ ${COMMANDES[nom]}`);
  });
  await fermee;
  terminal.close();
} finally {
  await app?.close().catch(() => {});
  await faux.fermer();
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
