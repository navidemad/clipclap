import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Cible } from '../src/outils-recette.ts';

const recette = join(import.meta.dirname, 'video');

export function verifierSources(dossier: string) {
  const sources = join(dossier, 'sources');
  const liste = readFileSync(join(recette, 'sources.txt'), 'utf8');
  if (readFileSync(join(sources, 'sources.txt'), 'utf8') !== liste) throw new Error('Autre recette vidéo');
  for (const ligne of liste.trim().split('\n')) {
    const [sha, nom] = ligne.split(' ');
    const octets = readFileSync(join(sources, nom));
    if (createHash('sha256').update(octets).digest('hex') !== sha) throw new Error(`Source altérée : ${nom}`);
  }
  for (const nom of ['construire.sh', 'NOTICE.txt', 'unicode.txt']) {
    if (!readFileSync(join(sources, nom)).equals(readFileSync(join(recette, nom)))) throw new Error(`Recette différente : ${nom}`);
  }
  for (const f of ['COPYING.GPLv3', 'fribidi.txt', 'libass.txt', 'harfbuzz.txt', 'libvpx.txt', 'freetype.txt', 'x264.txt', 'zlib.txt']) {
    if (!statSync(join(dossier, 'licences', f)).size) throw new Error(`Licence vide : ${f}`);
  }
  const config = readFileSync(join(sources, 'config.h'), 'utf8').split('\n');
  for (const regle of ['GPLV3 1', 'NONFREE 0', 'LIBFDK_AAC 0', 'LIBX264 1', 'LIBASS 1', 'LIBVPX 1', 'NETWORK 0']) {
    if (!config.includes(`#define CONFIG_${regle}`)) throw new Error(`Configuration FFmpeg inattendue : ${regle}`);
  }
}

// La CI compile sur les machines de construction et transmet un dossier par cible.
// Un développeur peut aussi reconstruire localement depuis les archives d'origine.
export async function installerVideo(cible: Cible, sortie: string) {
  const destination = join(sortie, 'video');
  const dossier = process.env.STUDIO_VIDEO;
  if (dossier) {
    cpSync(join(dossier, cible), destination, { recursive: true });
  } else {
    execFileSync('bash', [join(recette, 'construire.sh'), cible, destination], { stdio: 'inherit' });
  }
  verifierSources(destination);
  execFileSync('shasum', ['-a', '256', '-c', 'SHA256SUMS'], { cwd: destination });
}
