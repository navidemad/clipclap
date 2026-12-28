/* Met le dossier principal à jour après une fusion. `bun run app` l’appelle avec --signaler pour dire s’il est en retard.
   Usage : bun run maj [--signaler] */
import { execFileSync } from 'node:child_process';

const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Commits de main que ce dossier n’a pas, sans réseau : les autres worktrees partagent la même référence et la rafraîchissent. */
export function retard(cwd = '.') {
  try {
    if (git(cwd, 'branch', '--show-current') !== 'main') return 0;
    return Number(git(cwd, 'rev-list', '--count', 'HEAD..origin/main'));
  } catch {
    return 0;
  }
}

/** Avance main sans jamais fusionner ni écraser. Rend le nombre de commits pris et si les dépendances ont changé. */
export function avancer(cwd = '.') {
  const branche = git(cwd, 'branch', '--show-current');
  if (branche !== 'main')
    throw new Error(`Ce dossier est sur « ${branche || 'aucune branche'} ». Lance la commande depuis celui qui suit main.`);
  if (git(cwd, 'status', '--porcelain', '--untracked-files=no'))
    throw new Error('Ce dossier a des changements non enregistrés. Regarde `git status` avant de le mettre à jour.');
  const avant = git(cwd, 'rev-parse', 'HEAD');
  git(cwd, 'pull', '--quiet', '--ff-only', 'origin', 'main');
  const commits = Number(git(cwd, 'rev-list', '--count', `${avant}..HEAD`));
  return { commits, dependances: !!git(cwd, 'diff', '--name-only', avant, 'HEAD', '--', 'bun.lock') };
}

if (import.meta.main) {
  if (process.argv.includes('--signaler')) {
    const n = retard();
    if (n)
      console.log(`Ce dossier a ${n} commit${n > 1 ? 's' : ''} de retard sur main. Pour ${n > 1 ? 'les' : 'le'} prendre : bun run maj`);
  } else {
    try {
      const { commits, dependances } = avancer();
      if (dependances) execFileSync('bun', ['install', '--frozen-lockfile'], { stdio: 'inherit' });
      console.log(
        commits ? `✓ ${commits} commit${commits > 1 ? 's' : ''} pris, ${git('.', 'log', '-1', '--format=%h')}.` : '✓ Déjà à jour.',
      );
    } catch (e) {
      console.error(`✕ ${String(e.stderr || e.message).trim()}`);
      process.exitCode = 1;
    }
  }
}
