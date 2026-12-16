// Prépare la publication d'un canal dans les Releases du dépôt : écrit son index signé à partir des fichiers
// construits par la CI.
//   STUDIO_UPDATE_KEY=<clé privée PEM> bun publier.ts coquille <dossier> <version> [id de clé] → coquille.json
//   STUDIO_UPDATE_KEY=<clé privée PEM> bun publier.ts outils <dossier> <empreinte> [id de clé]  → outils.json
// Le workflow téléverse ensuite les fichiers, puis l'index (jamais l'inverse : l'index ne pointe que vers des fichiers présents).
import { createHash, createPrivateKey } from 'node:crypto';
import { createReadStream, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { CLES } from './src/cles.ts';
import { type Fichier, signerIndex, verifierIndex } from './src/index-signe.ts';
import { CIBLES } from './src/outils-recette.ts';

const [canal, dossier, version, idCle = 'principale'] = process.argv.slice(2);
if (!['coquille', 'outils'].includes(canal) || !dossier || !version)
  throw new Error('Usage : bun publier.ts <coquille|outils> <dossier> <version ou empreinte> [id de clé]');
const cle = process.env.STUDIO_UPDATE_KEY;
if (!cle) throw new Error('STUDIO_UPDATE_KEY manquant');

// Chaque machine reçoit le fichier que la coquille sait installer : zip sous Mac, installateur NSIS sous Windows,
// et une archive d'outils par plateforme.
const attendus: Record<string, string> =
  canal === 'coquille'
    ? {
        'darwin-arm64': `Studio-local-${version}-mac-arm64.zip`,
        'darwin-x64': `Studio-local-${version}-mac-x64.zip`,
        'win32-x64': `Studio-local-${version}-windows-x64.exe`,
      }
    : Object.fromEntries(CIBLES.map((cible) => [cible, `outils-${version}-${cible}.tar.gz`]));

async function empreinte(chemin: string) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(chemin), hash);
  return hash.digest('hex');
}

const presents = new Set(readdirSync(dossier));
const fichiers: Record<string, Fichier> = {};
for (const [cible, nom] of Object.entries(attendus)) {
  if (!presents.has(nom)) throw new Error(`Fichier manquant : ${nom}`);
  const chemin = join(dossier, nom);
  fichiers[cible] = { nom, taille: statSync(chemin).size, sha256: await empreinte(chemin) };
}
const index = signerIndex({ format: 1, canal, version, publie: new Date().toISOString(), fichiers }, createPrivateKey(cle), idCle);
// La clé du secret doit correspondre à une clé que les coquilles installées acceptent.
verifierIndex(index, CLES, canal);
writeFileSync(join(dossier, `${canal}.json`), index);
for (const [cible, f] of Object.entries(fichiers)) console.log(`${cible}\t${f.nom}\t${f.taille} octets\tsha256 ${f.sha256}`);
