// @vitest-environment node
// Les commandes d'installation lisent le même canal que la mise à jour de l'app : si le canal, ses cibles
// ou le nom des paquets changent, les scripts doivent changer avec eux, sinon l'installation casse sans bruit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { cible } from '../desktop/src/index-signe.ts';
import { urlFichier, urlIndex } from '../desktop/src/mise-a-jour.ts';

const racine = join(import.meta.dirname, '..');
const lire = (f) => readFileSync(join(racine, f), 'utf8');
const build = JSON.parse(lire('desktop/package.json')).build;
const scripts = {
  'scripts/installer/mac.sh': { cible: cible('darwin', 'arm64'), paquet: build.mac.artifactName, fichier: '$nom' },
  'scripts/installer/windows.ps1': { cible: cible('win32', 'x64'), paquet: build.win.artifactName, fichier: '$($fichier.nom)' },
};

test.each(Object.entries(scripts))('%s suit le canal de mise à jour de l’app et vérifie l’empreinte', (chemin, attendu) => {
  const texte = lire(chemin);
  const r = { depot: '$depot', canal: 'coquille' };
  expect(texte).toContain(urlIndex(r));
  expect(texte).toContain(urlFichier(r, '$version', attendu.fichier));
  expect(texte).toContain(attendu.cible);
  expect(texte).toContain('sha256');
  // Le nom attendu du paquet suit artifactName d'electron-builder.
  const motif = attendu.paquet.replace('${version}', '').replace('${arch}', '').replace('.${ext}', '');
  for (const morceau of motif.split('-').filter(Boolean)) expect(texte).toContain(morceau);
});
