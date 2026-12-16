import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Cible, VIDEO } from '../src/outils-recette.ts';

async function obtenir(chemin: string, url: string, attendue: string) {
  const reponse = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!reponse.ok) throw new Error(`Téléchargement de ${url} impossible (${reponse.status})`);
  const octets = Buffer.from(await reponse.arrayBuffer());
  if (createHash('sha256').update(octets).digest('hex') !== attendue) throw new Error(`Empreinte invalide pour ${url}`);
  writeFileSync(chemin, octets, { flag: 'wx' });
}

// Les trois archives portables upstream ne contiennent que ffmpeg et ffprobe.
// La licence et les sources de la même révision accompagnent les programmes dans le lot signé.
export async function installerVideo(cible: Cible, sortie: string) {
  const repertoire = join(sortie, 'video');
  mkdirSync(repertoire);
  const [suffixe, somme] = VIDEO[cible];
  const tag = 'v' + VIDEO.version;
  const projet = 'jellyfin/jellyfin-ffmpeg';
  const url = `https://github.com/${projet}/releases/download/${tag}/jellyfin-ffmpeg_${VIDEO.version}_portable_${suffixe}`;
  const archive = join(repertoire, suffixe);
  await obtenir(archive, url, somme);
  const exe = cible.startsWith('win32') ? '.exe' : '';
  const programmes = ['ffmpeg' + exe, 'ffprobe' + exe];
  if (exe && process.platform === 'linux') execFileSync('unzip', ['-q', archive, ...programmes, '-d', repertoire]);
  else {
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';
    execFileSync(tar, ['-xf', archive, '-C', repertoire, ...programmes]);
  }
  rmSync(archive);
  await obtenir(join(repertoire, 'COPYING.GPLv3'), `https://raw.githubusercontent.com/${projet}/${tag}/COPYING.GPLv3`, VIDEO.licence);
  await obtenir(join(repertoire, 'sources.tar.gz'), `https://codeload.github.com/${projet}/tar.gz/refs/tags/${tag}`, VIDEO.sources);
  writeFileSync(
    join(repertoire, 'PROVENANCE.txt'),
    [
      'FFmpeg et ffprobe, programmes indépendants (GPL version 3 ou ultérieure).',
      'Copyright FFmpeg developers. Binaires sans modification, sans garantie.',
      url,
      'SHA-256 ' + somme,
      `Sources et scripts de construction : sources.tar.gz et https://github.com/${projet}/tree/${tag}`,
      'Consulter COPYING.GPLv3 pour la licence et ffmpeg -buildconf pour les options de construction.',
    ].join('\n'),
  );
}
