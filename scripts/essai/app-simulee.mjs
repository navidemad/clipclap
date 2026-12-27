// Ouvre l’app sur « Le garage de Tino » pour cliquer chaque étape d’Happy Wan sans compte ni dépense.
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { construire, ouvrirSimulee } from './simulee.mjs';

process.chdir(resolve(import.meta.dirname, '../..'));
construire();

const COMMANDES = {
  refus: 'la prochaine vidéo est refusée pour son contenu (non facturée)',
  echec: 'la prochaine vidéo échoue (non facturée)',
  perdue: 'la prochaine commande est acceptée, mais sa réponse se perd',
  hausse: 'le prix double',
  pause: 'les vidéos en cours restent en préparation',
  suite: 'les vidéos en cours reprennent',
};
// STUDIO_VISIBLE=0 garde la fenêtre masquée, pour vérifier ce script sans déranger.
process.env.STUDIO_VISIBLE ??= '1';
const { app, faux, telechargements, fermer } = await ouvrirSimulee({
  journal(ligne, { videos, usd }) {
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

try {
  const fermee = new Promise((ok) => app.once('close', ok));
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
  await fermer();
}
