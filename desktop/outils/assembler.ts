// Assemble, archive et vérifie les outils IA d'une plateforme (lancé par la CI, ou à la main pour essayer).
//   bun outils/assembler.ts empreinte                    → empreinte des outils de cette révision
//   bun outils/assembler.ts assembler <cible> <dossier>  → installe et prépare les outils de <cible>
//   bun outils/assembler.ts archiver <dossier> <fichier> → archive .tar.gz, droits d'exécution compris
//   bun outils/assembler.ts verifier <dossier>           → démarre les exécutables (plateforme native)

import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { CIBLES, cheminsOutils, empreinteOutils, estCible, type Manifeste, OUTILS } from '../src/outils-recette.ts';
import { installerVideo } from './video.ts';

const acp = resolve(import.meta.dir, '..', '..', 'scripts', 'acp');

function liens(dossier: string): string[] {
  const trouves: string[] = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    const infos = lstatSync(chemin);
    if (infos.isSymbolicLink()) trouves.push(chemin);
    else if (infos.isDirectory()) trouves.push(...liens(chemin));
  }
  return trouves;
}

async function assembler(cible: string, sortie: string) {
  if (!estCible(cible)) throw new Error(`Cible inconnue : ${cible} (attendu : ${CIBLES.join(', ')})`);
  const [os, cpu] = cible.split('-');
  rmSync(sortie, { recursive: true, force: true });
  mkdirSync(sortie, { recursive: true });
  for (const f of ['package.json', 'bun.lock']) cpSync(join(acp, f), join(sortie, f));
  // --ignore-scripts : aucun postinstall ne tourne, ni ici ni chez l'utilisateur.
  const installation = spawnSync(process.execPath, ['install', '--frozen-lockfile', '--ignore-scripts', `--os=${os}`, `--cpu=${cpu}`], {
    cwd: sortie,
    stdio: 'inherit',
  });
  if (installation.status !== 0) throw new Error('bun install a échoué');
  await installerVideo(cible, sortie);
  const chemins = cheminsOutils(cible);
  // Grok n'est livré que compressé ; son postinstall, non lancé, l'aurait décompressé.
  const nomGrok = chemins.grok;
  const archive = join(sortie, 'node_modules', '@xai-official', `grok-${cible}`, 'bin', `${nomGrok}.br`);
  writeFileSync(join(sortie, nomGrok), brotliDecompressSync(readFileSync(archive)), { mode: 0o755 });
  rmSync(archive);
  // Les raccourcis de .bin sont des liens : inutiles ici (la liaison refuse node_modules/.bin) et refusés
  // par l'extraction sous Windows. Aucun autre lien ne doit rester.
  rmSync(join(sortie, 'node_modules', '.bin'), { recursive: true, force: true });
  const restants = liens(sortie);
  if (restants.length) throw new Error(`Liens symboliques inattendus : ${restants.join(', ')}`);
  for (const outil of OUTILS) {
    const chemin = join(sortie, chemins[outil]);
    if (!existsSync(chemin)) throw new Error(`${outil} absent : ${chemins[outil]}`);
    if (!cible.startsWith('win32')) chmodSync(chemin, 0o755);
  }
  const manifeste: Manifeste = { format: 1, empreinte: empreinteOutils(acp), cible, chemins };
  writeFileSync(join(sortie, 'outils.json'), `${JSON.stringify(manifeste, null, 2)}\n`);
  console.log(`Outils ${manifeste.empreinte} assemblés pour ${cible} dans ${sortie}`);
}

function archiver(dossier: string, fichier: string) {
  mkdirSync(dirname(resolve(fichier)), { recursive: true });
  // Format pax : noms longs de node_modules et droits d'exécution relus par tar sous Mac et Windows.
  const r = spawnSync('tar', ['--format=pax', '-czf', resolve(fichier), '-C', dossier, '.'], { stdio: 'inherit' });
  if (r.status !== 0) throw new Error('Archivage impossible');
}

function verifier(dossier: string) {
  const manifeste = JSON.parse(readFileSync(join(dossier, 'outils.json'), 'utf8')) as Manifeste;
  for (const outil of OUTILS) {
    const r = spawnSync(join(dossier, manifeste.chemins[outil]), [outil === 'ffmpeg' || outil === 'ffprobe' ? '-version' : '--version'], {
      encoding: 'utf8',
      timeout: 60_000,
    });
    const sortie = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n')[0];
    if (r.status !== 0) throw new Error(`${outil} ne démarre pas (${r.status ?? r.error?.message}) : ${sortie}`);
    console.log(`${outil} : ${sortie}`);
  }
}

const [commande, a, b] = process.argv.slice(2);
if (commande === 'empreinte') console.log(empreinteOutils(acp));
else if (commande === 'assembler' && a && b) await assembler(a, resolve(b));
else if (commande === 'archiver' && a && b) archiver(resolve(a), b);
else if (commande === 'verifier' && a) verifier(resolve(a));
else {
  console.error('Usage : empreinte | assembler <cible> <dossier> | archiver <dossier> <fichier> | verifier <dossier>');
  process.exit(2);
}
