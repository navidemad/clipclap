/* Fusionne des PR dans l’ordre de leur pile. À lancer seulement quand l’utilisateur a demandé cette fusion.
   Usage : bun run fusionner <numéro>… [--plan]
   GitHub peut fermer pour de bon une PR dont la base disparaît : la suivante est donc reciblée sur main avant chaque fusion.
   Rien n’est poussé ni résolu ici. Au premier obstacle, le script s’arrête et dit ce qui est déjà fusionné. */
import { execFileSync } from 'node:child_process';
import { setTimeout as patienter } from 'node:timers/promises';
import { git, repo } from '../release/depot.mjs';

const CHAMPS = 'number,title,state,isDraft,baseRefName,headRefName,headRefOid,isCrossRepository,mergeable,mergeStateStatus';
// `gh` ajoute des conseils sur sa sortie d’erreur à chaque appel : ils ne paraissent qu’en cas d’échec.
function gh(...args) {
  try {
    return execFileSync('gh', args, { encoding: 'utf8', env: { ...process.env, GH_REPO: repo }, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error(String(e.stderr || e.message).trim());
  }
}
const nom = (pr) => `#${pr.number} ${pr.title}`;

/** Les PR de la base vers le sommet. Refuse ce qui atterrirait ailleurs que dans main. */
export function ordonner(prs) {
  for (const pr of prs) {
    if (pr.state !== 'OPEN') throw new Error(`${nom(pr)} : la PR n’est pas ouverte (${pr.state}).`);
    if (pr.isDraft) throw new Error(`${nom(pr)} : la PR est un brouillon.`);
    if (pr.isCrossRepository) throw new Error(`${nom(pr)} : la PR vient d’un autre dépôt, relis-la et fusionne-la sur GitHub.`);
  }
  const ordre = [];
  const reste = [...prs];
  while (reste.length) {
    // Une PR est prête quand sa base est main ou la branche d’une PR déjà placée.
    const i = reste.findIndex((pr) => pr.baseRefName === 'main' || ordre.some((p) => p.headRefName === pr.baseRefName));
    if (i < 0) {
      const [pr] = reste;
      throw new Error(`${nom(pr)} part de « ${pr.baseRefName} ». Ajoute la PR de cette branche à la liste, ou fusionne-la d’abord.`);
    }
    ordre.push(...reste.splice(i, 1));
  }
  return ordre;
}

/** Ce que GitHub dit de la PR : `true` prête, `false` à attendre. Un obstacle lève une erreur. */
export function prete(pr) {
  if (pr.mergeable === 'CONFLICTING')
    throw new Error(`${nom(pr)} est en conflit avec main. Reprends main dans sa branche, rejoue la suite, puis relance.`);
  return pr.baseRefName === 'main' && pr.mergeable === 'MERGEABLE' && pr.mergeStateStatus === 'CLEAN';
}

export async function fusionner(ordre, { lire, dependantes, recibler, integrer, dire = console.log, pause = 3000, essais = 60 }) {
  const faites = [];
  try {
    for (const { number, headRefName, headRefOid } of ordre) {
      let pr = lire(number);
      // Reciblée à la fusion précédente, ou jamais si la pile a changé entre-temps.
      if (pr.baseRefName !== 'main') recibler(number);
      for (let n = 0; !prete(pr); n++) {
        if (n === essais)
          throw new Error(`${nom(pr)} n’est pas prête : ${pr.mergeStateStatus}. Regarde ses contrôles avec \`gh pr checks ${number}\`.`);
        await patienter(pause);
        pr = lire(number);
      }
      for (const suivante of dependantes(headRefName)) {
        recibler(suivante);
        dire(`#${suivante} reciblée sur main`);
      }
      // Le commit lu au départ : une branche qui a bougé depuis n’a pas été vérifiée.
      integrer(number, headRefOid);
      const { state } = lire(number);
      if (state !== 'MERGED') throw new Error(`${nom(pr)} : GitHub répond ${state} après la fusion.`);
      faites.push(number);
      dire(`✓ ${nom(pr)}`);
    }
  } catch (e) {
    e.message += faites.length ? `\nDéjà fusionnées : ${faites.map((n) => `#${n}`).join(', ')}.` : '\nAucune PR fusionnée.';
    throw e;
  }
  return faites;
}

if (import.meta.main) {
  const options = process.argv.slice(2);
  const plan = options.includes('--plan');
  const numeros = [...new Set(options.filter((o) => o !== '--plan').map((o) => Number(o.replace(/^#/, ''))))];
  if (!numeros.length || numeros.some((n) => !Number.isInteger(n) || n < 1))
    throw new Error('Usage : bun run fusionner <numéro>… [--plan]');
  const lire = (n) => JSON.parse(gh('pr', 'view', String(n), '--json', CHAMPS));
  const dependantes = (branche) =>
    JSON.parse(gh('pr', 'list', '--base', branche, '--state', 'open', '--json', 'number')).map((p) => p.number);
  try {
    const ordre = ordonner(numeros.map(lire));
    console.log(`Ordre de fusion :\n${ordre.map((pr) => `  ${nom(pr)} (${pr.headRefOid.slice(0, 7)})`).join('\n')}`);
    if (!plan) {
      await fusionner(ordre, {
        lire,
        dependantes,
        recibler: (n) => gh('pr', 'edit', String(n), '--base', 'main'),
        integrer: (n, sha) => gh('pr', 'merge', String(n), '--merge', '--match-head-commit', sha),
      });
      git('fetch', '--quiet', 'origin');
      const sommet = ordre.at(-1).headRefOid;
      const ecart = git('diff', '--name-only', sommet, 'origin/main').split('\n').filter(Boolean);
      console.log(
        ecart.length
          ? `main diffère du dernier commit vérifié (${sommet.slice(0, 7)}) sur ${ecart.length} fichiers : ${ecart.slice(0, 5).join(', ')}${ecart.length > 5 ? '…' : ''}`
          : `main contient exactement le commit vérifié ${sommet.slice(0, 7)}.`,
      );
    }
  } catch (e) {
    console.error(`✕ ${e.message}`);
    process.exitCode = 1;
  }
}
