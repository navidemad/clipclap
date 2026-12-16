import { execFileSync, spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const publicFiles = [
  'metaprompt.txt',
  'prompt-imagine.txt',
  'prompt-miniature.txt',
  'lib/transformers.min.js',
  'lib/ort-wasm-simd-threaded.jsep.mjs',
  'lib/ort-wasm-simd-threaded.jsep.wasm',
];

export function verifyBuild(root, read = readFileSync) {
  for (const name of publicFiles) {
    const source = read(join(root, 'src/public', name));
    if (!source.equals(read(join(root, '.output/studio', name)))) throw new Error(`Fichier modifié pendant le build : ${name}`);
  }
}

// Attendre aussi les autres profils en cas d'échec. Ils lisent encore le même build.
export async function scenarios(run) {
  const shards = ['coquille', '1/3', '2/3', '3/3'];
  const results = await Promise.allSettled(shards.map(run));
  const failures = results.flatMap((result, i) =>
    result.status === 'rejected' ? [new Error(`Parcours ${shards[i]} en échec`, { cause: result.reason })] : [],
  );
  if (failures.length) throw new AggregateError(failures, 'Échec des parcours Electron');
}

function runShard(part) {
  return new Promise((resolve, reject) => {
    const desktop = part === 'coquille';
    const child = spawn('bun', ['run', desktop ? 'test:electron' : 'test:parcours'], {
      env: desktop ? process.env : { ...process.env, STUDIO_PARTIE: part },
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
  console.time('CI du Studio');
  bun('install', '--frozen-lockfile');
  bun('install', '--cwd', 'desktop', '--frozen-lockfile');
  bun('run', 'lint');
  bun('run', 'check');
  // Un environnement DOM par processus. Limiter la mémoire quand plusieurs worktrees tournent.
  bun('run', 'test', '--maxWorkers', String(Math.min(4, availableParallelism())));
  bun('run', 'build');
  verifyBuild('.');
  for (const check of ['check', 'build']) bun('run', '--cwd=desktop', check);
  // Déclencher le téléchargement à la demande avant que les quatre processus ne réclament le même binaire.
  createRequire(resolve('desktop/package.json'))('electron');
  await scenarios(runShard);
  if (options.includes('--montage')) bun('run', 'test:montage');
  console.timeEnd('CI du Studio');
}
