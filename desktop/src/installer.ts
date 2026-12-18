// Installation d'une coquille déjà téléchargée et vérifiée, au moment où l'app se ferme.
// Mac : la nouvelle app est extraite et contrôlée à côté de l'actuelle, puis un petit script échange les deux
// une fois l'app quittée. Windows : l'installateur NSIS par utilisateur tourne en silence après la fermeture.
import { execFile, spawn } from 'node:child_process';
import { accessSync, constants, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { promisify } from 'node:util';

const executer = promisify(execFile);

/** Dossier `.app` qui contient l'exécutable de la coquille sous Mac. */
export function bundleMac(executable: string) {
  const bundle = dirname(dirname(dirname(executable)));
  if (!bundle.endsWith('.app')) throw new Error('App introuvable');
  return bundle;
}

/** Raison qui empêche de remplacer l'app sur place, ou `null` si c'est possible. */
export function obstacleMac(bundle: string, ecriture: (dossier: string) => boolean = modifiable) {
  // Gatekeeper lance une app non déplacée depuis une copie en lecture seule : la remplacer n'aurait aucun effet.
  if (bundle.includes('/AppTranslocation/'))
    return 'Glisse ClipClap dans le dossier Applications, puis rouvre-le : la mise à jour se fera ensuite.';
  if (bundle.startsWith('/Volumes/')) return 'ClipClap tourne depuis l’image disque. Glisse-le dans Applications, puis ouvre-le depuis là.';
  if (!ecriture(dirname(bundle))) return `Le dossier ${dirname(bundle)} est protégé. Télécharge la nouvelle version à la main.`;
  return null;
}

function modifiable(dossier: string) {
  try {
    accessSync(dossier, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Extrait l'archive sur le même volume que l'app (le remplacement est alors un simple renommage),
 * vérifie la signature du bundle, son identifiant et sa version. Rend le chemin de la nouvelle app.
 */
export async function preparerMac(zip: string, bundle: string, version: string) {
  const attente = join(dirname(bundle), `.${basename(bundle, '.app')} ${version}.maj`);
  rmSync(attente, { recursive: true, force: true });
  await executer('/usr/bin/ditto', ['-x', '-k', zip, attente]);
  const apps = readdirSync(attente).filter((n) => n.endsWith('.app'));
  if (apps.length !== 1 || apps[0] !== basename(bundle)) throw new Error('Archive inattendue');
  const nouvelle = join(attente, apps[0]);
  await executer('/usr/bin/codesign', ['--verify', '--deep', '--strict', nouvelle]);
  const lire = async (app: string, cle: string) =>
    (await executer('/usr/bin/plutil', ['-extract', cle, 'raw', '-o', '-', join(app, 'Contents', 'Info.plist')])).stdout.trim();
  if ((await lire(nouvelle, 'CFBundleIdentifier')) !== (await lire(bundle, 'CFBundleIdentifier'))) throw new Error('Autre application');
  if ((await lire(nouvelle, 'CFBundleShortVersionString')) !== version) throw new Error('Version inattendue');
  await executer('/usr/bin/xattr', ['-dr', 'com.apple.quarantine', nouvelle]).catch(() => {});
  return nouvelle;
}

/**
 * Script lancé à la fermeture : attend la fin du processus, garde l'ancienne app le temps de l'échange
 * et la remet en place si le second renommage échoue.
 */
export const SCRIPT_MAC = `
while kill -0 "$1" 2>/dev/null; do sleep 0.2; done
ancienne="$2.ancienne"
rm -rf "$ancienne"
if mv "$2" "$ancienne"; then
  if mv "$3" "$2"; then
    rm -rf "$ancienne" "$(dirname "$3")"
    if [ "$4" = relancer ]; then /usr/bin/open "$2"; fi
  else
    mv "$ancienne" "$2"
  fi
fi
`;

export function echangerMac(nouvelle: string, bundle: string, pid: number, relancer: boolean) {
  spawn('/bin/sh', ['-c', SCRIPT_MAC, 'studio-maj', String(pid), bundle, nouvelle, relancer ? 'relancer' : ''], {
    detached: true,
    stdio: 'ignore',
  }).unref();
}

/** Lance l'installateur NSIS en silence ; il attend la fermeture de l'app avant de remplacer ses fichiers. */
export function installerWindows(installateur: string, relancer: boolean) {
  spawn(installateur, ['--updated', '/S', ...(relancer ? ['--force-run'] : [])], { detached: true, stdio: 'ignore' }).unref();
}

/**
 * Hors du dossier Applications (image disque, Téléchargements), macOS lance une copie en lecture seule que la mise
 * à jour ne pourrait pas remplacer. L'app s'y range d'elle-même et se relance : rien à glisser à la main.
 * Une app du même nom déjà présente part à la corbeille. Rend vrai si l'app va se relancer depuis Applications.
 * Jamais pendant un essai : il remplacerait l'app installée de la machine.
 */
export function rangerDansApplications(
  app: { isPackaged: boolean; isInApplicationsFolder(): boolean; moveToApplicationsFolder(): boolean },
  plateforme: string,
  essai: boolean,
  journal: (message: string, e?: unknown) => void,
) {
  if (plateforme !== 'darwin' || !app.isPackaged || essai || app.isInApplicationsFolder()) return false;
  try {
    return app.moveToApplicationsFolder();
  } catch (e) {
    journal('Rangement dans Applications impossible', e);
    return false;
  }
}
