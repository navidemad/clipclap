import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { avecCache, sourcesStudio } from '../../desktop/cache-dev.ts';
import { lireManifeste } from '../../desktop/src/outils.ts';
import { empreinteOutils } from '../../desktop/src/outils-recette.ts';
import { prepareMacTools } from './cache-essai.mjs';
import { lancer } from './lancer.mjs';
import { toolName } from './qualifier.mjs';
import { servirVite } from './vite.mjs';

// Le Mac de développement ne dépend pas des cibles publiées dans outils.json.
export function devTools(dir, env, platform, arch) {
  if (env.STUDIO_OUTILS || platform !== 'darwin' || arch !== 'arm64') return env;
  const cible = 'darwin-arm64';
  const empreinte = empreinteOutils(join(dir, 'scripts/acp'));
  const root = join(dir, '.output', 'outils-dev');
  const dest = join(root, empreinte);
  const check = (path) => lireManifeste(path, { empreinte, cible });
  try {
    check(dest);
  } catch {
    mkdirSync(root, { recursive: true });
    const temp = mkdtempSync(join(root, 'assemblage-'));
    try {
      prepareMacTools(dir, temp);
      const tools = join(temp, 'outils');
      mkdirSync(tools);
      execFileSync('/usr/bin/tar', ['xf', join(temp, toolName(empreinte, cible)), '-C', tools]);
      check(tools);
      rmSync(dest, { recursive: true, force: true });
      renameSync(tools, dest);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }
  return { ...env, STUDIO_OUTILS: dest };
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../..');
  const bureau = join(root, 'desktop');
  const seul = process.argv.includes('--desktop');
  const chaud = process.argv.includes('--vite');
  if (!seul && !chaud) {
    const vite = async () => {
      execFileSync(process.execPath, ['run', 'build'], { cwd: root, stdio: 'inherit' });
      return [];
    };
    if (process.env.CI || process.env.STUDIO_ESSAI_CONFIG) await vite();
    else
      await avecCache(
        root,
        'Vite',
        join(root, '.output/studio'),
        sourcesStudio(root),
        [
          execFileSync('node', ['--version'], { encoding: 'utf8' }),
          process.env.NODE_ENV,
          Object.entries(process.env)
            .filter(([k]) => k.startsWith('VITE_'))
            .sort(),
        ],
        vite,
      );
  }
  const env = seul ? process.env : devTools(root, process.env, process.platform, process.arch);
  execFileSync(process.execPath, ['construire.ts', '--dev'], { cwd: bureau, env, stdio: 'inherit' });
  const electron = createRequire(join(bureau, 'package.json'))('electron');
  const vite = chaud ? await servirVite(root) : undefined;
  if (vite) console.log('Les retouches de src/ s’affichent dans l’app. Après une retouche de desktop/src/, relance la commande.');
  try {
    process.exitCode = await lancer(electron, ['.'], { cwd: bureau, env: vite ? { ...env, STUDIO_VITE: String(vite.port) } : env });
  } finally {
    await vite?.fermer();
  }
}
