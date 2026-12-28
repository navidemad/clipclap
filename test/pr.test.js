// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fusionner, ordonner, prete } from '../scripts/pr/fusionner.mjs';
import { avancer, retard } from '../scripts/pr/maj.mjs';
import { lireListe, raison, retirer } from '../scripts/pr/ranger.mjs';

const pr = (number, headRefName, baseRefName = 'main', reste = {}) => ({
  number,
  title: `PR ${number}`,
  state: 'OPEN',
  isDraft: false,
  isCrossRepository: false,
  headRefName,
  baseRefName,
  headRefOid: `sha${number}`,
  mergeable: 'MERGEABLE',
  mergeStateStatus: 'CLEAN',
  ...reste,
});

describe('fusionner une pile', () => {
  // Une PR fusionnée dans la branche du dessous n’arrive jamais sur main, et GitHub ne prévient pas.
  test('la base passe avant ce qui part d’elle, et une base oubliée arrête tout', () => {
    const pile = [pr(3, 'c', 'b'), pr(1, 'a'), pr(2, 'b', 'a')];
    expect(ordonner(pile).map((p) => p.number)).toEqual([1, 2, 3]);
    expect(() => ordonner([pr(2, 'b', 'a')])).toThrow(/#2 .*part de « a »/);
  });

  test('un brouillon, une PR fermée ou venue d’un autre dépôt ne passe pas', () => {
    expect(() => ordonner([pr(1, 'a', 'main', { isDraft: true })])).toThrow(/brouillon/);
    expect(() => ordonner([pr(1, 'a', 'main', { state: 'CLOSED' })])).toThrow(/pas ouverte/);
    expect(() => ordonner([pr(1, 'a', 'main', { isCrossRepository: true })])).toThrow(/autre dépôt/);
  });

  function github(prs) {
    const etat = new Map(prs.map((p) => [p.number, { ...p }]));
    const gestes = [];
    return {
      gestes,
      etat,
      outils: {
        lire: (n) => ({ ...etat.get(n) }),
        dependantes: (branche) => [...etat.values()].filter((p) => p.state === 'OPEN' && p.baseRefName === branche).map((p) => p.number),
        recibler: (n) => {
          gestes.push(`recibler ${n}`);
          etat.get(n).baseRefName = 'main';
        },
        integrer: (n, sha) => {
          gestes.push(`fusionner ${n} ${sha}`);
          etat.get(n).state = 'MERGED';
        },
        dire: () => {},
        pause: 0,
        essais: 3,
      },
    };
  }

  // GitHub ferme parfois pour de bon la PR dont la base vient de disparaître : l’ordre des gestes compte, pas seulement le résultat.
  test('la PR du dessus est reciblée avant la fusion de sa base, même si elle n’est pas dans la liste', async () => {
    const { gestes, outils } = github([pr(1, 'a'), pr(2, 'b', 'a'), pr(3, 'c', 'b')]);
    await fusionner(ordonner([pr(1, 'a'), pr(2, 'b', 'a')]), outils);
    expect(gestes).toEqual(['recibler 2', 'fusionner 1 sha1', 'recibler 3', 'fusionner 2 sha2']);
  });

  test('un conflit arrête la pile et dit ce qui est déjà sur main', async () => {
    const { gestes, outils } = github([pr(1, 'a'), pr(2, 'b', 'a', { mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' })]);
    await expect(fusionner([pr(1, 'a'), pr(2, 'b', 'a')], outils)).rejects.toThrow(/#2 .*conflit[\s\S]*Déjà fusionnées : #1/);
    expect(gestes).not.toContain('fusionner 2 sha2');
  });

  test('un contrôle en cours s’attend, un contrôle en échec ne se fusionne pas', async () => {
    expect(prete(pr(1, 'a', 'main', { mergeStateStatus: 'UNSTABLE' }))).toBe(false);
    const { gestes, outils } = github([pr(1, 'a', 'main', { mergeStateStatus: 'UNSTABLE' })]);
    await expect(fusionner([pr(1, 'a')], outils)).rejects.toThrow(/pas prête : UNSTABLE[\s\S]*Aucune PR fusionnée/);
    expect(gestes).toEqual([]);
  });
});

describe('dossier principal et worktrees', () => {
  let racine;
  let principal;
  const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const commit = (cwd, fichier, texte = fichier) => {
    writeFileSync(join(cwd, fichier), texte);
    git(cwd, 'add', '-A');
    git(cwd, '-c', 'commit.gpgsign=false', '-c', 'user.name=Essai', '-c', 'user.email=essai@example.test', 'commit', '-qm', fichier);
  };
  beforeEach(() => {
    // Un crochet Git qui lancerait ces tests ferait écrire dans le vrai dépôt.
    for (const nom of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE']) vi.stubEnv(nom, undefined);
    racine = realpathSync(mkdtempSync(join(tmpdir(), 'pr-')));
    principal = join(racine, 'principal');
    git(racine, 'init', '-q', '--bare', '-b', 'main', 'origine');
    git(racine, 'clone', '-q', 'origine', 'principal');
    git(principal, 'switch', '-qc', 'main');
    writeFileSync(join(principal, '.gitignore'), '.output\n');
    commit(principal, 'a.txt');
    git(principal, 'push', '-q', '-u', 'origin', 'main');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(racine, { recursive: true, force: true });
  });
  const ajouter = (nom) => {
    const dossier = join(racine, nom);
    git(principal, 'worktree', 'add', '-q', '-b', nom, dossier, 'origin/main');
    return { dossier, branche: nom };
  };
  const demain = () => Date.now() + 48 * 3_600_000;

  // Retirer un worktree efface son travail : au moindre doute, il reste.
  test('seul un worktree propre, au repos et entièrement sur main peut partir', () => {
    const fini = ajouter('fini');
    const avance = ajouter('avance');
    commit(avance.dossier, 'b.txt');
    const modifie = ajouter('modifie');
    writeFileSync(join(modifie.dossier, 'brouillon.txt'), 'à garder');
    const plusTard = { maintenant: demain() };
    expect(raison(fini, plusTard)).toBeUndefined();
    expect(raison(fini, {})).toMatch(/moins d’un jour/);
    expect(raison(fini, { ...plusTard, occupes: [join(fini.dossier, 'src')] })).toMatch(/programme/);
    expect(raison(fini, { ...plusTard, ici: fini.dossier })).toMatch(/cette session/);
    expect(raison({ ...fini, verrou: true }, plusTard)).toBe('verrouillé');
    expect(raison(avance, plusTard)).toBe('1 commit absent de main');
    expect(raison(modifie, plusTard)).toBe('1 fichier non enregistré');
  });

  // Vécu : un dossier que Git ne reconnaît plus rendait zéro modification et passait pour propre.
  test('un dossier que Git ne reconnaît plus n’est jamais pris pour un dossier propre', () => {
    const casse = ajouter('casse');
    writeFileSync(join(casse.dossier, '.git'), 'gitdir: /nulle/part');
    expect(raison(casse, { maintenant: demain() })).toMatch(/Git n’y répond plus/);
  });

  test('le retrait passe par Git, qui refuse encore un dossier modifié entre-temps', () => {
    const fini = ajouter('fini');
    const tardif = ajouter('tardif');
    writeFileSync(join(tardif.dossier, 'tardif.txt'), 'écrit après la liste');
    expect(retirer(principal, fini)).toBeUndefined();
    expect(existsSync(fini.dossier)).toBe(false);
    expect(retirer(principal, tardif)).toMatch(/tardif|modified|untracked/);
    expect(existsSync(tardif.dossier)).toBe(true);
    expect(lireListe(git(principal, 'worktree', 'list', '--porcelain')).map((w) => w.branche)).toEqual(['main', 'tardif']);
  });

  test('le dossier principal prend main, dit si les dépendances ont changé et n’écrase aucun changement', () => {
    const autre = join(racine, 'autre');
    git(racine, 'clone', '-q', 'origine', 'autre');
    commit(autre, 'bun.lock');
    git(autre, 'push', '-q', 'origin', 'main');
    expect(retard(principal)).toBe(0);
    git(principal, 'fetch', '-q');
    expect(retard(principal)).toBe(1);
    writeFileSync(join(principal, 'a.txt'), 'en cours');
    expect(() => avancer(principal)).toThrow(/non enregistrés/);
    git(principal, 'checkout', '-q', 'a.txt');
    expect(avancer(principal)).toEqual({ commits: 1, dependances: true });
    expect(retard(principal)).toBe(0);
    git(principal, 'switch', '-qc', 'essai');
    expect(() => avancer(principal)).toThrow(/« essai »/);
  });
});
