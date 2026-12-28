import { execFileSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { needsMac } from './versions.mjs';

// Les textes envoyés aux IA sont lus dans le dossier : un nouveau prompt est contrôlé sans l’ajouter ici.
const moteur = ['lib/transformers.min.js', 'lib/ort-wasm-simd-threaded.jsep.mjs', 'lib/ort-wasm-simd-threaded.jsep.wasm'];

export function verifyBuild(root, read = readFileSync) {
  const textes = readdirSync(join(root, 'src/public')).filter((name) => name.endsWith('.txt'));
  for (const name of [...textes, ...moteur]) {
    const source = read(join(root, 'src/public', name));
    if (!source.equals(read(join(root, '.output/studio', name)))) throw new Error(`Fichier modifié pendant le build : ${name}`);
  }
}

// Le film complet demande la vraie transcription et le FFmpeg compilé pour ce Mac. Ailleurs, l’app installée le vérifie.
export function groups(platform = process.platform, arch = process.arch) {
  return ['coquille', '1/3', '2/3', '3/3', ...(platform === 'darwin' && arch === 'arm64' ? ['film'] : [])];
}

// Attendre aussi les autres profils en cas d'échec. Ils lisent encore le même build.
export async function scenarios(run, shards = groups()) {
  const results = await Promise.allSettled(shards.map(run));
  const failures = results.flatMap((result, i) =>
    result.status === 'rejected' ? [new Error(`Parcours ${shards[i]} en échec`, { cause: result.reason })] : [],
  );
  if (failures.length) throw new AggregateError(failures, 'Échec des parcours Electron');
}

// Dit avant d’attendre, puis à la fin, si l’app installée doit aussi être qualifiée. `ci:mac` lance cette suite lui-même.
export function macNotice(git) {
  if (process.platform !== 'darwin' || process.env.CI || process.env.STUDIO_QUALIFICATION) return;
  let files;
  try {
    const base = git('merge-base', 'origin/main', 'HEAD').trim();
    files = [...git('diff', '--name-only', base).split('\n'), ...git('ls-files', '--others', '--exclude-standard').split('\n')];
  } catch {
    return 'Base origin/main introuvable : vérifie toi-même si `bun run ci:mac` s’applique (.agents/rules/distribution.md).';
  }
  const found = files.filter((file) => needsMac([file]));
  if (found.length)
    return `Cette branche touche l’app installée (${found.slice(0, 3).join(', ')}${found.length > 3 ? '…' : ''}).\nCommite puis lance \`bun run ci:mac\`, qui inclut cette suite.`;
}

function runShard(part) {
  return new Promise((resolve, reject) => {
    const script = { coquille: 'test:electron', film: 'test:film' }[part];
    const child = spawn('bun', ['run', script ?? 'test:parcours'], {
      env: script ? process.env : { ...process.env, STUDIO_PARTIE: part },
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code, signal) => (code === 0 ? resolve() : reject(new Error(`Arrêt : ${signal ?? code}`))));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const options = process.argv.slice(2);
  if (options.length && options.join(' ') !== '--montage') throw new Error('Usage : bun run ci [--montage]');
  const bun = (...args) => execFileSync('bun', args, { stdio: 'inherit' });
  const notice = macNotice((...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  if (notice) console.log(notice);
  console.time('CI du Studio');
  bun('install', '--frozen-lockfile');
  // Les avis de Biome n’arrêtent rien : 450 lignes cachaient l’erreur à corriger.
  bun('run', 'lint', '--diagnostic-level=error');
  bun('run', 'check');
  // Un environnement DOM par processus. Limiter la mémoire quand plusieurs worktrees tournent.
  bun('run', 'test', '--maxWorkers', String(Math.min(4, availableParallelism())));
  bun('run', 'build');
  verifyBuild('.');
  for (const check of ['check', 'build']) bun('run', '--cwd=desktop', check);
  // Déclencher le téléchargement à la demande avant que les processus parallèles ne réclament le même binaire.
  createRequire(resolve('desktop/package.json'))('electron');
  await scenarios(runShard);
  if (options.includes('--montage')) bun('run', 'test:montage');
  console.timeEnd('CI du Studio');
  if (notice) console.log(notice);
}
