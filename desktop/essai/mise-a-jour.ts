// Essai de bout en bout de la mise à jour de la coquille, sur la machine qui le lance (Mac ou Windows).
// Construit deux vraies versions d'essai (0.1.0 puis 0.1.1) liées à un dépôt local et à une clé jetable,
// installe la première, attend qu'elle télécharge et vérifie la seconde, la ferme comme un utilisateur,
// puis contrôle que la seconde a pris sa place et démarre.
// Prérequis : `bun run build` à la racine (contenu Vite) et `bun install` dans desktop/. Lancement : bun essai/mise-a-jour.ts
import { execFileSync, spawn } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FuseState, FuseV1Options, getCurrentFuseWire } from '@electron/fuses';
import { cible, signerIndex } from '../src/index-signe.ts';

const ici = resolve(import.meta.dirname, '..');
const mac = process.platform === 'darwin';
if (!(mac && process.arch === 'arm64') && !(process.platform === 'win32' && process.arch === 'x64'))
  throw new Error('Essai prévu pour Mac Apple Silicon ou Windows x64.');
const travail = mkdtempSync(join(tmpdir(), 'studio-maj-'));
const lot = process.env.STUDIO_OUTILS_REELS;
const profil = join(travail, 'profil');
const journal = join(profil, 'journal.log');
const attendre = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const etape = (texte: string) => console.log(`\n▸ ${texte}`);

async function jusqua<T>(quoi: string, essai: () => T | undefined | false, delai = 180_000): Promise<T> {
  const fin = Date.now() + delai;
  while (Date.now() < fin) {
    const r = essai();
    if (r) return r;
    await attendre(1000);
  }
  throw new Error(`Délai dépassé : ${quoi}\n${existsSync(journal) ? readFileSync(journal, 'utf8').slice(-3000) : '(pas de journal)'}`);
}

// Dépôt local qui imite les adresses des Releases GitHub.
const fichiers = new Map<string, string>();
const serveur = Bun.serve({
  port: 0,
  hostname: '127.0.0.1',
  fetch(req) {
    const chemin = fichiers.get(new URL(req.url).pathname);
    return chemin ? new Response(Bun.file(chemin)) : new Response('absent', { status: 404 });
  },
});
const depot = `http://127.0.0.1:${serveur.port}`;
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const config = join(travail, 'config.json');
writeFileSync(
  config,
  JSON.stringify({
    depot,
    parcours: !!lot,
    // Sous Windows, taskkill doit pouvoir envoyer WM_CLOSE à une fenêtre ouverte.
    fenetresEssai: process.env.STUDIO_VISIBLE === '1' ? 'visible' : mac ? 'masquee' : 'inactive',
    cles: { essai: publicKey.export({ type: 'spki', format: 'der' }).subarray(-32).toString('base64') },
    delai: 1000,
    intervalle: 600_000,
  }),
);

async function piloter(app: string, script: string, profilEssai = profil) {
  const port = await jusqua(
    'pilotage du profil jetable',
    () => [profilEssai, join(profilEssai, 'session')].map((d) => join(d, 'DevToolsActivePort')).find((f) => existsSync(f)),
    15000,
  );
  const pilote = Bun.spawn(['node', join(ici, 'essai', script), app, profilEssai, port], { stdout: 'inherit', stderr: 'inherit' });
  if (await pilote.exited) throw new Error('Échec du pilote ' + script);
}

const temoin = join(ici, '../test/electron/temoin');
const version45 = JSON.parse(readFileSync(join(temoin, 'package.json'), 'utf8')).devDependencies.electron;
function construire(version: string) {
  etape(`Construction de la version d’essai ${version}`);
  const debut = performance.now();
  // CSC_FOR_PULL_REQUEST : sans lui, electron-builder ne signe pas sur une PR et codesign refuserait la nouvelle app.
  const env: NodeJS.ProcessEnv = { ...process.env, STUDIO_ESSAI_CONFIG: config, CSC_FOR_PULL_REQUEST: 'true' };
  // Cette variable primerait sur la configuration des deux paquets jetables.
  delete env.ELECTRON_BUILDER_COMPRESSION_LEVEL;
  execFileSync('bun', ['construire.ts'], { cwd: ici, env, stdio: 'inherit' });
  const cibleBuilder = mac ? ['--mac', 'zip', '--arm64'] : ['--win', 'nsis', '--x64'];
  const sortie = join(travail, `v${version}`);
  const options = JSON.parse(readFileSync(join(ici, 'package.json'), 'utf8')).build;
  // Ces ZIP et NSIS ne quittent pas la machine. La construction finale relit le manifeste inchangé.
  options.compression = 'store';
  // La page du témoin 45 ne doit pas migrer une bibliothèque vide avant la mise à jour.
  if (version === '0.1.0') {
    const contenu = join(travail, 'contenu');
    mkdirSync(contenu);
    writeFileSync(join(contenu, 'studio.html'), '<meta charset="utf-8"><h1>Profil témoin</h1>');
    options.extraResources[0].from = contenu;
    options.electronVersion = version45;
  }
  if (lot) options.extraResources[1].from = join(ici, 'essai', 'simulation');
  const construction = join(travail, 'construction.json');
  writeFileSync(construction, JSON.stringify(options));
  // Bun ne crée pas de lanceur .cmd sous Windows : `bun run` trouve electron-builder sur les deux systèmes.
  execFileSync(
    'bun',
    [
      'run',
      'electron-builder',
      ...cibleBuilder,
      '--config',
      construction,
      '--publish',
      'never',
      `-c.extraMetadata.version=${version}`,
      `-c.directories.output=${sortie}`,
    ],
    { cwd: ici, env, stdio: 'inherit' },
  );
  const nom = readdirSync(sortie).find((n) => (mac ? n.endsWith('.zip') : n.endsWith('.exe')));
  if (!nom) throw new Error(`Artefact ${version} introuvable`);
  const fichier = join(sortie, nom);
  console.log(`${nom} — ${(statSync(fichier).size / 2 ** 20).toFixed(1)} Mio en ${((performance.now() - debut) / 1000).toFixed(1)} s`);
  return fichier;
}

function versionInstallee(app: string) {
  try {
    return mac
      ? execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', '-o', '-', join(app, 'Contents', 'Info.plist')])
          .toString()
          .trim()
      : // electron-builder écrit une version Windows en quatre parties (0.1.0.0) : seules les trois premières comptent.
        execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Item -LiteralPath '${app}').VersionInfo.ProductVersion`])
          .toString()
          .trim()
          .split('.')
          .slice(0, 3)
          .join('.');
  } catch {
    return '';
  }
}

function lancer(app: string, args: string[] = [], profilEssai = profil) {
  const executable = mac ? join(app, 'Contents', 'MacOS', 'Studio local') : app;
  for (const d of [profilEssai, join(profilEssai, 'session')]) rmSync(join(d, 'DevToolsActivePort'), { force: true });
  const p = spawn(executable, [`--user-data-dir=${profilEssai}`, ...args], { stdio: 'ignore', detached: !mac });
  return p;
}

// Fermeture d'utilisateur : SIGTERM déclenche app.quit() sous Mac, WM_CLOSE (taskkill sans /F) sous Windows.
function fermer(pid: number) {
  if (mac) process.kill(pid, 'SIGTERM');
  else execFileSync('taskkill', ['/PID', String(pid)], { stdio: 'inherit' });
}

const enVie = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

try {
  const ancienne = construire('0.1.0');
  const nouvelle = construire('0.1.1');
  const nom = nouvelle.split(/[\\/]/).pop() as string;
  const octets = readFileSync(nouvelle);
  const index = signerIndex(
    {
      format: 1,
      canal: 'coquille',
      version: '0.1.1',
      publie: new Date().toISOString(),
      fichiers: {
        [cible(process.platform, process.arch)]: { nom, taille: octets.length, sha256: createHash('sha256').update(octets).digest('hex') },
      },
    },
    privateKey,
    'essai',
  );
  writeFileSync(join(travail, 'coquille.json'), index);
  fichiers.set('/releases/download/canal-coquille/coquille.json', join(travail, 'coquille.json'));
  const url = `/releases/download/coquille-v0.1.1/${nom}`;
  const modifie = join(travail, 'fichier-altere');
  console.log(
    JSON.stringify({
      commit: process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      cible: cible(process.platform, process.arch),
      nom,
      sha256: createHash('sha256').update(octets).digest('hex'),
    }),
  );
  octets[0] ^= 1;
  writeFileSync(modifie, octets);
  fichiers.set(url, modifie);

  etape('Installation de la 0.1.0');
  let app: string;
  if (mac) {
    const applications = join(travail, 'Applications');
    mkdirSync(applications);
    execFileSync('/usr/bin/ditto', ['-x', '-k', ancienne, applications]);
    app = join(applications, 'Studio local.app');
  } else {
    execFileSync(ancienne, ['/S'], { stdio: 'inherit' });
    const programmes = join(process.env.LOCALAPPDATA as string, 'Programs');
    const dossier = readdirSync(programmes).find((n) => existsSync(join(programmes, n, 'Studio local.exe')));
    if (!dossier) throw new Error(`Installation introuvable dans ${programmes}`);
    app = join(programmes, dossier, 'Studio local.exe');
  }
  if (versionInstallee(app) !== '0.1.0') throw new Error(`Version installée : ${versionInstallee(app)}`);

  etape('Créer le profil dans le paquet Electron 45 et refuser le téléchargement altéré');
  const debut45 = lancer(app, ['--remote-debugging-port=0']);
  try {
    await jusqua('refus du paquet', () => existsSync(journal) && readFileSync(journal, 'utf8').includes('Empreinte SHA-256 différente'));
    const log = readFileSync(journal, 'utf8');
    if (!log.includes('(Electron ' + version45 + ',') || log.includes('Mise à jour 0.1.1 prête')) throw new Error(log);
    await piloter(app, 'temoin.mjs');
  } finally {
    fermer(debut45.pid as number);
    await jusqua('fermeture du témoin', () => !enVie(debut45.pid as number), 60000);
  }
  if (versionInstallee(app) !== '0.1.0') throw new Error('Un paquet altéré a été installé');
  fichiers.set(url, nouvelle);
  etape('Lancement : la 0.1.0 doit trouver, télécharger et vérifier la 0.1.1');
  const premier = lancer(app);
  await jusqua('mise à jour prête', () => existsSync(journal) && readFileSync(journal, 'utf8').includes('Mise à jour 0.1.1 prête'));

  etape('Fermeture comme un utilisateur : la 0.1.1 doit prendre la place de la 0.1.0');
  fermer(premier.pid as number);
  await jusqua('fermeture de la 0.1.0', () => !enVie(premier.pid as number), 60_000);
  await jusqua('version 0.1.1 installée', () => versionInstallee(app) === '0.1.1');
  if (mac) {
    execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', app]);
    const restes = readdirSync(join(app, '..')).filter((n) => n !== 'Studio local.app');
    if (restes.length) throw new Error(`Fichiers laissés à côté de l’app : ${restes.join(', ')}`);
  }

  // Le binaire de développement garde les fusibles d’origine. Lire celui réellement installé.
  const fusibles = await getCurrentFuseWire(app);
  for (const option of [
    FuseV1Options.RunAsNode,
    FuseV1Options.EnableNodeOptionsEnvironmentVariable,
    FuseV1Options.EnableNodeCliInspectArguments,
    FuseV1Options.OnlyLoadAppFromAsar,
    FuseV1Options.GrantFileProtocolExtraPrivileges,
  ]) {
    const attendu = option === FuseV1Options.OnlyLoadAppFromAsar ? FuseState.ENABLE : FuseState.DISABLE;
    if (fusibles[option] !== attendu) throw new Error(`Fusible inattendu : ${FuseV1Options[option]}`);
  }
  etape('Fusibles vérifiés. Relance de la 0.1.1');
  const film = join(travail, 'Film du jour.studio');
  const debut = Buffer.from(
    JSON.stringify({ version: 1, items: [], html: readFileSync(join(ici, '../test/fixtures/conforme.md'), 'utf8') }),
  );
  const taille = Buffer.alloc(4);
  taille.writeUInt32BE(debut.length);
  writeFileSync(film, Buffer.concat([taille, debut]));
  if (lot) {
    // Ni agents réels ni clés. Le manifeste ne contient que Node, FFmpeg et ffprobe opérationnels.
    const m = JSON.parse(readFileSync(join(lot, 'outils.json'), 'utf8'));
    const dossier = join(profil, 'outils', m.empreinte);
    mkdirSync(join(dossier, 'node_modules'), { recursive: true });
    writeFileSync(join(dossier, 'inactif'), '');
    for (const nom of ['node', 'ffmpeg', 'ffprobe']) {
      const cible = nom + (mac ? '' : '.exe');
      copyFileSync(join(lot, m.chemins[nom]), join(dossier, cible));
      m.chemins[nom] = cible;
    }
    for (const nom of ['claude', 'codex', 'grok']) m.chemins[nom] = 'inactif';
    writeFileSync(join(dossier, 'outils.json'), JSON.stringify(m));
  }
  const second = lancer(app, ['--remote-debugging-port=0', film]);
  await jusqua('démarrage de la 0.1.1', () => readFileSync(journal, 'utf8').includes('Studio local 0.1.1 démarré'), 60_000);
  await jusqua(
    'moteur SQLite du paquet installé',
    () => readFileSync(journal, 'utf8').includes('Moteur 0.1.1 disponible') && existsSync(join(profil, 'studio.sqlite')),
    60_000,
  );
  const version = JSON.parse(readFileSync(join(ici, 'package.json'), 'utf8')).devDependencies.electron;
  const lancement = readFileSync(journal, 'utf8').split('Studio local 0.1.1 démarré')[1].split('\n')[0];
  if (!lancement.includes(`(Electron ${version},`)) throw new Error(`Mauvais moteur embarqué : ${lancement}`);
  console.log(lancement);
  try {
    await piloter(app, 'archives.mjs');
    if (lot) await piloter(app, 'film.mjs');
  } catch (e) {
    fermer(second.pid as number);
    throw e;
  }
  // Rien de plus récent : la 0.1.1 ne doit rien retélécharger.
  await attendre(3000);
  if (readFileSync(journal, 'utf8').split('Studio local 0.1.1 démarré')[1].includes('prête')) throw new Error('Mise à jour en boucle');
  fermer(second.pid as number);
  await jusqua('fermeture de la 0.1.1', () => !enVie(second.pid as number), 60_000);
  if (lot) {
    const vierge = join(travail, 'vierge');
    const sauvegarde = readFileSync(join(profil, 'sauvegarde'), 'utf8');
    const dernier = lancer(app, ['--remote-debugging-port=0', sauvegarde], vierge);
    try {
      await piloter(app, 'restaurer.mjs', vierge);
    } finally {
      fermer(dernier.pid as number);
      await jusqua('fermeture du profil restauré', () => !enVie(dernier.pid as number), 60000);
    }
    if (mac && process.env.STUDIO_VISIBLE !== '1' && [profil, vierge].some((d) => existsSync(join(d, 'activation')))) {
      throw new Error('Un paquet d’essai a pris le focus pendant la qualification.');
    }
  }
  console.log('\n✔ Mise à jour de la coquille vérifiée de bout en bout');
} finally {
  serveur.stop(true);
  // Remet la construction normale : out/ ne doit pas garder le dépôt local ni la clé d'essai.
  execFileSync('bun', ['construire.ts'], { cwd: ici, stdio: 'inherit' });
  if (!process.env.STUDIO_GARDER) rmSync(travail, { recursive: true, force: true });
}
