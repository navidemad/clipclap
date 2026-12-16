// Prépare la publication d'une coquille dans le dépôt public des versions :
// écrit l'index signé `coquille.json` à partir des paquets construits par la CI.
// Usage : STUDIO_UPDATE_KEY=<clé privée PEM> bun publier.ts <dossier des paquets> <version> [id de clé]
// Le workflow téléverse ensuite les paquets, puis l'index (jamais l'inverse : l'index ne pointe que vers des fichiers présents).
import { createHash, createPrivateKey } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLES } from './src/cles.ts';
import { type Fichier, signerIndex, verifierIndex } from './src/index-signe.ts';

const [dossier, version, idCle = 'principale'] = process.argv.slice(2);
if (!dossier || !version) throw new Error('Usage : bun publier.ts <dossier> <version> [id de clé]');
const cle = process.env.STUDIO_UPDATE_KEY;
if (!cle) throw new Error('STUDIO_UPDATE_KEY manquant');

// Chaque machine reçoit le fichier que la coquille sait installer : zip sous Mac, installateur NSIS sous Windows.
const attendus: Record<string, string> = {
  'darwin-arm64': `Studio-local-${version}-mac-arm64.zip`,
  'darwin-x64': `Studio-local-${version}-mac-x64.zip`,
  'win32-x64': `Studio-local-${version}-windows-x64.exe`,
};
const presents = new Set(readdirSync(dossier));
const fichiers: Record<string, Fichier> = {};
for (const [cible, nom] of Object.entries(attendus)) {
  if (!presents.has(nom)) throw new Error(`Paquet manquant : ${nom}`);
  const octets = readFileSync(join(dossier, nom));
  fichiers[cible] = { nom, taille: octets.length, sha256: createHash('sha256').update(octets).digest('hex') };
}
const index = signerIndex(
  { format: 1, canal: 'coquille', version, publie: new Date().toISOString(), fichiers },
  createPrivateKey(cle),
  idCle,
);
// La clé du secret doit correspondre à une clé que les coquilles installées acceptent.
verifierIndex(index, CLES, 'coquille');
writeFileSync(join(dossier, 'coquille.json'), index);
for (const [cible, f] of Object.entries(fichiers)) console.log(`${cible}\t${f.nom}\t${f.taille} octets\tsha256 ${f.sha256}`);
