// Mise en place commune aux deux essais du film : app installée (mise-a-jour.ts) et app de développement (test/parcours/film.mjs).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const racine = resolve(import.meta.dirname, '../..');
const suffixe = process.platform === 'win32' ? '.exe' : '';

/** Film « La clé oubliée », au format qu’ouvre l’association de fichiers. */
export function ecrireFilm(chemin) {
  const debut = Buffer.from(
    JSON.stringify({ version: 1, items: [], html: readFileSync(join(racine, 'test/fixtures/miniature.md'), 'utf8') }),
  );
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(debut.length);
  writeFileSync(chemin, Buffer.concat([taille, debut]));
}

/** Ni agents réels ni clés. Le manifeste ne contient que FFmpeg et ffprobe opérationnels. Rend le dossier d’outils du profil. */
export function installerVideo(lot, profil) {
  const m = JSON.parse(readFileSync(join(lot, 'outils.json'), 'utf8'));
  const dossier = join(profil, 'outils', m.empreinte);
  mkdirSync(dossier, { recursive: true });
  writeFileSync(join(dossier, 'inactif'), '');
  for (const nom of ['ffmpeg', 'ffprobe']) {
    copyFileSync(join(lot, m.chemins[nom]), join(dossier, nom + suffixe));
    m.chemins[nom] = nom + suffixe;
  }
  for (const nom of ['claude', 'codex', 'grok']) m.chemins[nom] = 'inactif';
  writeFileSync(join(dossier, 'outils.json'), JSON.stringify(m));
  return dossier;
}
