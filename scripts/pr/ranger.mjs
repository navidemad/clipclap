/* Montre les worktrees dont le travail est sur main, et les retire avec --retirer.
   Usage : bun run ranger [--retirer]
   `git worktree remove` efface aussi les fichiers ignorés, dont .output : la liste se montre à l’utilisateur avant tout retrait. */
import { execFileSync } from 'node:child_process';
import { existsSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, sep } from 'node:path';

const JOUR = 24 * 3_600_000;
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const accord = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/** `git worktree list --porcelain` : le premier est le dossier principal. */
export function lireListe(texte) {
  return texte
    .trim()
    .split('\n\n')
    .map((bloc) => {
      const champs = new Map(bloc.split('\n').map((l) => [l.split(' ', 1)[0], l.slice(l.indexOf(' ') + 1)]));
      return {
        dossier: champs.get('worktree'),
        branche: champs.get('branch')?.replace('refs/heads/', ''),
        verrou: champs.has('locked'),
        absent: champs.has('prunable'),
      };
    });
}

/** Dossiers de travail des processus en cours : une session ou un aperçu y tourne peut-être encore. */
function dossiersOccupes() {
  if (process.platform === 'win32') return [];
  try {
    const sortie = execFileSync('lsof', ['-a', '-d', 'cwd', '-Fn'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      maxBuffer: 1 << 26,
    });
    return [...sortie.matchAll(/^n(\/.*)$/gm)].map((m) => m[1]);
  } catch (e) {
    // lsof rend 1 dès qu’un seul processus lui est interdit, avec une liste valable.
    return [...String(e.stdout ?? '').matchAll(/^n(\/.*)$/gm)].map((m) => m[1]);
  }
}

/** La raison de garder ce worktree, ou undefined s’il peut partir. */
export function raison(w, { base = 'origin/main', ici, occupes = [], maintenant = Date.now() }) {
  if (w.absent || !existsSync(w.dossier)) return 'dossier absent, `git worktree prune` suffit';
  const dossier = realpathSync(w.dossier);
  const dedans = (chemin) => chemin === dossier || chemin.startsWith(dossier + sep);
  if (w.verrou) return 'verrouillé';
  if (dossier.startsWith(join(homedir(), '.codex') + sep)) return 'géré par Codex';
  if (ici && dedans(ici)) return 'dossier de cette session';
  if (occupes.some(dedans)) return 'un programme y tourne';
  let etat;
  try {
    etat = git(w.dossier, 'status', '--porcelain');
  } catch {
    return 'Git n’y répond plus, à regarder à la main';
  }
  const modifies = etat.split('\n').filter(Boolean).length;
  if (modifies) return accord(modifies, 'fichier') + (modifies > 1 ? ' non enregistrés' : ' non enregistré');
  const avance = Number(git(w.dossier, 'rev-list', '--count', `${base}..HEAD`));
  if (avance) return `${accord(avance, 'commit')} absent${avance > 1 ? 's' : ''} de main`;
  const reflog = join(git(w.dossier, 'rev-parse', '--absolute-git-dir'), 'logs/HEAD');
  if (existsSync(reflog) && maintenant - statSync(reflog).mtimeMs < JOUR) return 'utilisé depuis moins d’un jour';
}

/** Retire un worktree et sa branche, sans jamais forcer. Rend ce que Git a refusé. */
export function retirer(principal, { dossier, branche }) {
  try {
    git(principal, 'worktree', 'remove', dossier);
    if (branche) git(principal, 'branch', '-d', branche);
  } catch (e) {
    return String(e.stderr || e.message)
      .trim()
      .split('\n')[0];
  }
}

if (import.meta.main) {
  const options = process.argv.slice(2);
  if (options.length && options.join(' ') !== '--retirer') throw new Error('Usage : bun run ranger [--retirer]');
  const racine = realpathSync(git('.', 'rev-parse', '--show-toplevel'));
  const [principal, ...autres] = lireListe(git('.', 'worktree', 'list', '--porcelain'));
  git('.', 'fetch', '--quiet', 'origin');
  const occupes = dossiersOccupes();
  const vus = autres.map((w) => ({ ...w, garde: raison(w, { ici: racine, occupes }) }));
  const partants = vus.filter((w) => !w.garde);
  const gardes = vus.filter((w) => w.garde);
  // `clipclap` seul ne dit pas de quel dossier il s’agit : le parent aide quand le nom se répète.
  const court = ({ dossier }) =>
    gardes.filter((g) => basename(g.dossier) === basename(dossier)).length > 1 ? dossier.split(sep).slice(-2).join(sep) : basename(dossier);
  if (gardes.length) console.log(`Gardés (${gardes.length}) :`);
  for (const [pourquoi, liste] of Map.groupBy(gardes, (w) => w.garde)) console.log(`  ${pourquoi} : ${liste.map(court).join(', ')}`);
  console.log(
    `Déjà sur main, rien à perdre dans Git (${partants.length}) :\n${partants.map((w) => `  ${w.dossier}${w.branche ? ` · ${w.branche}` : ''}`).join('\n')}`,
  );
  if (!options.length) {
    if (partants.length)
      console.log('Montre cette liste à l’utilisateur. Avec son accord : `bun run ranger --retirer`, depuis le dossier principal.');
  } else if (racine !== realpathSync(principal.dossier)) {
    // Une session isolée dans son worktree ne touche pas aux autres.
    console.error(`✕ Lance le retrait depuis le dossier principal : ${principal.dossier}`);
    process.exitCode = 1;
  } else {
    for (const w of partants) {
      const refus = retirer(principal.dossier, w);
      console.log(refus ? `✕ ${w.dossier} : ${refus}` : `✓ ${w.dossier}`);
      if (refus) process.exitCode = 1;
    }
  }
}
