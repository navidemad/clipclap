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
test('PowerShell suit le canal Windows de l’application et vérifie l’empreinte', () => {
  const texte = lire('scripts/installer/windows.ps1');
  const r = { depot: '$depot', canal: 'coquille' };
  expect(texte).toContain(urlIndex(r));
  expect(texte).toContain(urlFichier(r, '$version', '$($fichier.nom)'));
  expect(texte).toContain(cible('win32', 'x64'));
  expect(texte).toContain('sha256');
  // Le nom attendu du paquet suit artifactName d'electron-builder.
  const motif = build.win.artifactName.replace('${version}', '').replace('${arch}', '').replace('.${ext}', '');
  for (const morceau of motif.split('-').filter(Boolean)) expect(texte).toContain(morceau);
});
