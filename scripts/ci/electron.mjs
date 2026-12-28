import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// `cp -c` clone sur APFS : les blocs restent communs tant que personne ne les modifie.
const cloner = (de, vers) => execFileSync('cp', ['-cR', de, vers]);

/* Bun clone les paquets depuis son cache, mais Electron décompresse lui-même son application : 266 Mo de plus par
   worktree. Un exemplaire par version sert de modèle, chaque worktree en reçoit un clone indépendant. */
export function partagerElectron(paquet, cache) {
  const temoin = join(paquet, 'path.txt');
  if (existsSync(temoin)) return;
  const dist = join(paquet, 'dist');
  const { version } = JSON.parse(readFileSync(join(paquet, 'package.json'), 'utf8'));
  const modele = join(cache, `electron-${version}-${process.arch}`);
  if (existsSync(modele)) {
    rmSync(dist, { recursive: true, force: true });
    cloner(modele, dist);
    // Écrit en dernier : sans ce fichier, Electron reprend son installation habituelle.
    writeFileSync(temoin, 'Electron.app/Contents/MacOS/Electron');
    return;
  }
  execFileSync(process.execPath, [join(paquet, 'install.js')], { stdio: 'inherit' });
  mkdirSync(cache, { recursive: true });
  const temp = mkdtempSync(join(cache, 'préparation-'));
  try {
    cloner(dist, join(temp, 'dist'));
    renameSync(join(temp, 'dist'), modele);
  } catch (error) {
    // Un autre worktree a publié le même modèle entre-temps.
    if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href && process.platform === 'darwin') {
  try {
    const paquet = dirname(createRequire(resolve('desktop/package.json')).resolve('electron/package.json'));
    partagerElectron(paquet, join(homedir(), 'Library/Caches/studio-ci'));
  } catch (error) {
    console.warn(`Electron non partagé, il s’installera au premier lancement : ${error.message}`);
  }
}
