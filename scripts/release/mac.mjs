import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { lireManifeste } from '../../desktop/src/outils.ts';
import { empreinteOutils } from '../../desktop/src/outils-recette.ts';
import { prepareMacTools } from './cache-essai.mjs';
import { toolName } from './qualifier.mjs';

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
  const env = devTools(resolve('.'), process.env, process.platform, process.arch);
  execFileSync('bun', ['run', '--cwd=desktop', 'start'], { env, stdio: 'inherit' });
}
