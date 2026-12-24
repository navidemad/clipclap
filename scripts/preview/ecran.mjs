/* bun run ecran : surface de ClipClap agrandi sur l'écran principal de cette machine, en pixels CSS.
   C'est la taille à donner à tout navigateur qui montre l'interface. */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export function tailleEcran() {
  const racine = resolve(import.meta.dirname, '..', '..');
  const electron = createRequire(join(racine, 'desktop', 'package.json'))('electron');
  const args = [join(import.meta.dirname, 'ecran-electron.mjs'), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])];
  const sortie = execFileSync(electron, args, { encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  const taille = /^ecran=(.+)$/m.exec(sortie)?.[1];
  if (!taille) throw new Error(`Taille de l’écran introuvable : ${sortie}`);
  return JSON.parse(taille);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { width, height } = tailleEcran();
  console.log(`${width} ${height}`);
}
