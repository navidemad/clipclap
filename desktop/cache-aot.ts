import { createHash } from 'node:crypto';
import { accessSync, constants, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// Le manifeste et le graphe restent hors de liaison/, copié tel quel dans le paquet.
export function compilerLiaison(acp: string, binaire: string, executer: (args: string[]) => void, revisionDev?: string) {
  const installer = ['install', '--frozen-lockfile', '--ignore-scripts', '--omit=optional'];
  const compiler = ['compile', 'entree.mjs', '--outfile', binaire];
  if (!revisionDev) {
    executer(installer);
    executer(compiler);
    return;
  }
  const cache = resolve(dirname(binaire), '../liaison-dev.json');
  const meta = `${cache}.${process.pid}.meta`;
  function empreinte(entrees: string[]) {
    accessSync(binaire, constants.X_OK);
    const hash = createHash('sha256');
    hash.update(JSON.stringify([revisionDev, process.platform, process.arch, installer, compiler, entrees]));
    for (const fichier of ['package.json', 'bun.lock', ...entrees, binaire]) {
      hash.update(
        createHash('sha256')
          .update(readFileSync(resolve(acp, fichier)))
          .digest(),
      );
    }
    return hash.digest('hex');
  }
  try {
    const { entrees, sha256 } = JSON.parse(readFileSync(cache, 'utf8'));
    if (Array.isArray(entrees) && entrees.includes('entree.mjs') && empreinte(entrees) === sha256) {
      console.log('Cache AOT du développement réutilisé');
      return;
    }
  } catch {
    // Une entrée absente ou un cache illisible imposent une construction complète.
  }
  executer(installer);
  try {
    executer([...compiler, `--metafile=${meta}`]);
    // Bun suit aussi les imports hors de scripts/acp (Radar et Qwen).
    const entrees = Object.keys(JSON.parse(readFileSync(meta, 'utf8')).inputs);
    writeFileSync(cache, JSON.stringify({ entrees, sha256: empreinte(entrees) }));
  } finally {
    rmSync(meta, { force: true });
  }
}
