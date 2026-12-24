import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { empreinteOutils } from '../../desktop/src/outils-recette.ts';

export const montage = 'sources-ffmpeg-montage-8.1.4.tar.gz';
export const sourceName = (dir) =>
  `sources-ffmpeg-electron-${JSON.parse(readFileSync(join(dir, 'desktop/package.json'), 'utf8')).devDependencies.electron}.tar.gz`;
export const toolName = (id, target) => `outils-${id}-${target}.tar.gz`;
export const macNames = (version) => ['zip', 'dmg'].map((ext) => `ClipClap-${version}-mac-arm64.${ext}`);
export const exeName = (version) => `ClipClap-${version}-windows-x64.exe`;

function run(cwd, args, extra = {}) {
  const env = { ...process.env, CSC_FOR_PULL_REQUEST: 'true', COPYFILE_DISABLE: '1', ...extra };
  for (const key of ['STUDIO_ESSAI_CONFIG', 'STUDIO_UPDATE_KEY', 'GH_TOKEN', 'GITHUB_TOKEN', 'STUDIO_LIAISON', 'STUDIO_OUTILS'])
    delete env[key];
  const start = performance.now();
  execFileSync(args[0], args.slice(1), { cwd, env, stdio: 'inherit' });
  // Sans ces durées, une qualification lente ne dit pas quelle étape a dérivé.
  console.log(`[${((performance.now() - start) / 1000).toFixed(1)} s] ${args.slice(0, 4).join(' ')}`);
}

export function archiveSources(video, output) {
  run(video, ['tar', 'czf', join(output, montage), '-C', 'win32-x64', 'sources', 'licences']);
  run(video, ['tar', 'tzf', join(output, montage), 'sources/ffmpeg.tar.xz', 'licences/COPYING.GPLv3', 'sources/construire.sh']);
}

export function assembleTarget(dir, output, id, video, target) {
  const temp = join(dir, '.output', 'assemblage');
  run(dir, ['bun', 'desktop/outils/assembler.ts', 'assembler', target, temp], { STUDIO_VIDEO: video });
  run(dir, ['bun', 'desktop/outils/assembler.ts', 'archiver', temp, join(output, toolName(id, target))]);
  rmSync(temp, { recursive: true, force: true });
}

function notices(dir, output, tar) {
  const source = join(output, sourceName(dir));
  run(dir, [tar, 'tzf', source, 'ffmpeg/BUILD.gn', 'avis/COPYING.LGPLv2.1', 'link_with_loader_path.patch']);
  const dest = join(dir, '.output/studio/licences');
  mkdirSync(dest, { recursive: true });
  run(dir, [tar, 'xzf', source, '-C', dest, '--strip-components=1', 'avis']);
  copyElectronNotices(dir, dest);
  return dest;
}

export function copyElectronNotices(dir, dest) {
  // Le processus Bun démarre avant l’installation. Résoudre à neuf avec le même Node que les tests Electron.
  const manifest = execFileSync('node', ['-p', "require.resolve('electron/package.json')"], {
    cwd: join(dir, 'desktop'),
    encoding: 'utf8',
  });
  const dist = join(dirname(manifest.trim()), 'dist');
  copyFileSync(join(dist, 'LICENSE'), join(dest, 'Electron.txt'));
  copyFileSync(join(dist, 'LICENSES.chromium.html'), join(dest, 'LICENSES.chromium.txt'));
}

export function verifyNotices(desktop, expected, mac) {
  const path = mac ? 'mac-arm64/ClipClap.app/Contents/Resources' : 'win-unpacked/resources';
  for (const name of ['FFmpeg.txt', 'COPYING.LGPLv2.1', 'CREDITS.chromium', 'LICENSES.chromium.txt', 'Electron.txt']) {
    const notice = readFileSync(join(desktop, 'paquets', path, 'contenu/licences', name));
    if (!notice.length || !notice.equals(readFileSync(join(expected, name)))) throw new Error(`Avis différent : ${name}`);
  }
}

function prepareTools(dir, output, tools, tar) {
  const id = empreinteOutils(join(dir, 'scripts/acp'));
  const archive = join(output, toolName(id, `${process.platform}-${process.arch}`));
  mkdirSync(tools, { recursive: true });
  run(dir, [tar, '-xzf', archive, '-C', tools]);
  const installed = JSON.parse(readFileSync(join(tools, 'outils.json'), 'utf8'));
  if (installed.empreinte !== id || installed.cible !== `${process.platform}-${process.arch}`)
    throw new Error('Lot incompatible avec cette application.');
  run(dir, ['bun', 'desktop/outils/assembler.ts', 'verifier', tools]);
}

// Sans option, la publication exécute les deux parties en série sur le même poste.
export function qualify(dir, output, version, mode) {
  const mac = process.platform === 'darwin';
  const electronOnly = mode === '--electron';
  const installerOnly = mode === '--installation';
  const avecMontage = mac && mode === '--montage';
  if (mode && mode !== '--mesures' && !avecMontage && (process.platform !== 'win32' || !(electronOnly || installerOnly))) {
    throw new Error(`Mode de qualification inconnu : ${mode}`);
  }
  const desktop = join(dir, 'desktop');
  const tools = join(dir, '.output', 'outils');
  const tar = mac ? '/usr/bin/tar' : join(process.env.SystemRoot, 'System32', 'tar.exe');
  if (!electronOnly) prepareTools(dir, output, tools, tar);
  if (mac) {
    run(dir, ['bun', 'run', 'ci', ...(avecMontage ? ['--montage'] : [])], { STUDIO_QUALIFICATION: '1' });
  } else {
    run(dir, ['bun', 'install', '--frozen-lockfile']);
    run(dir, ['bun', 'run', 'build']);
    if (!installerOnly) run(desktop, ['bun', 'run', 'check']);
    run(desktop, ['bun', 'run', 'build']);
    if (!installerOnly) run(dir, ['bun', 'run', 'test:electron']);
  }
  if (!installerOnly) run(dir, ['node', '--test', 'test/electron/sources.mjs']);
  if (electronOnly) return;

  const real = { STUDIO_OUTILS_REELS: tools, CODEX_HOME: join(dir, '.output', 'codex-vide') };
  run(dir, ['node', '--test', 'test/electron/rendu.mjs', 'test/electron/film.mjs'], real);
  if (mode === '--mesures') {
    run(dir, ['node', '--test', 'test/electron/transcription.mjs'], { STUDIO_VOIX: '1' });
    run(dir, ['node', '--test', 'test/electron/medias.mjs'], real);
    if (!mac) run(dir, ['pwsh', '-File', 'desktop/essai/whisper.ps1'], real);
  }
  run(desktop, ['bun', 'essai/mise-a-jour.ts'], real);
  run(desktop, ['bun', 'run', 'build']);
  packageApp(dir, output, version, tar, installerOnly);
  const resources = mac ? 'mac-arm64/ClipClap.app/Contents/Resources' : 'win-unpacked/resources';
  run(dir, ['bun', 'test/electron/verifier-aot.mjs', join(desktop, 'paquets', resources, 'liaison', mac ? 'liaison' : 'liaison.exe')]);
  run(dir, ['node', '--test', '--test-name-pattern=le vrai hôte', 'test/electron/liaison.mjs'], real);
}

export function packageApp(dir, output, version, tar, uncompressed = false) {
  const desktop = join(dir, 'desktop');
  const mac = process.platform === 'darwin';
  const licenses = notices(dir, output, tar);
  const targets = mac ? ['--mac', 'zip', 'dmg', '--arm64'] : ['--win', 'nsis', '--x64'];
  if (!mac && uncompressed) targets.push('-c.compression=store');
  // Le Mac n’est pas publié : le niveau 7 du ZIP prenait 39 s pour gagner 8 Mio sur 173. Windows garde la compression du manifeste.
  const level = mac ? { ELECTRON_BUILDER_COMPRESSION_LEVEL: '1' } : {};
  run(desktop, ['bun', 'run', 'electron-builder', ...targets, '--publish', 'never'], level);
  verifyNotices(desktop, licenses, mac);
  for (const name of mac ? macNames(version) : [exeName(version)]) copyFileSync(join(desktop, 'paquets', name), join(output, name));
}

if (import.meta.main) {
  const { version } = await Bun.file('desktop/package.json').json();
  qualify(process.cwd(), resolve(process.argv[2]), version, process.argv[3]);
}
