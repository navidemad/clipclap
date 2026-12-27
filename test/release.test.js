// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import { releaseBranch } from '../scripts/ci/versions.mjs';
import { plan, summarize } from '../scripts/release/preparer.mjs';

test('le changelog donne une ligne par PR, en fusion et en squash, sans déclencher de mention', () => {
  const notes = summarize('Merge pull request #7 from auteur/test\0Ouvrir un film\nDétail\x1e\nCorriger le son @test (#8)\0\x1e');
  expect(notes).toContain('### Nouveautés\n\n- Ouvrir un film (#7)');
  expect(notes).toContain('### Corrections\n\n- Corriger le son');
  expect(notes).not.toContain('@test');
  expect(notes).not.toContain('Détail');
});

test('ne pas sauter une release déjà fusionnée mais encore absente du canal', () => {
  expect(() => plan({ pending: 'abc' }, 'minor')).toThrow('attend sa publication');
});

// Une vraie branche distante locale pour exercer la reprise sans jeton, force-push ni accès à GitHub.
test('actualiser une PR conserve les notes relues et intègre les nouvelles fusions sans toucher au checkout', () => {
  const temp = mkdtempSync(join(tmpdir(), 'studio-pr-'));
  const cwd = join(temp, 'source');
  const origin = join(temp, 'origine.git');
  const env = {
    ...process.env,
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'commit.gpgSign',
    GIT_CONFIG_VALUE_0: 'false',
    GIT_AUTHOR_NAME: 'Studio',
    GIT_COMMITTER_NAME: 'Studio',
    GIT_AUTHOR_EMAIL: 'studio@example.org',
    GIT_COMMITTER_EMAIL: 'studio@example.org',
  };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE']) delete env[key];
  const run = (bin, ...args) => execFileSync(bin, args, { cwd, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const git = (...args) => run('git', ...args);
  const commit = (title) => {
    git('add', '.');
    git('commit', '-m', title);
    return git('rev-parse', 'HEAD');
  };
  try {
    mkdirSync(join(cwd, 'desktop'), { recursive: true });
    git('init', '--object-format=sha256', '-b', 'main');
    git('init', '--object-format=sha256', '--bare', origin);
    git('remote', 'add', 'origin', origin);
    const pkg = { name: 'clipclap-desktop', version: '0.1.0' };
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'clipclap', workspaces: ['desktop'] }));
    writeFileSync(join(cwd, 'desktop/package.json'), JSON.stringify(pkg));
    run('bun', 'install', '--lockfile-only', '--offline');
    cpSync('scripts/ci', join(cwd, 'scripts/ci'), { recursive: true });
    const published = commit('Première publication');
    writeFileSync(join(cwd, 'desktop/code.js'), '1');
    const base = commit('Ouvrir un film (#2)');
    const prepare = (state) =>
      run(
        'bun',
        '-e',
        `
      import {plan,prepare} from ${JSON.stringify(resolve('scripts/release/preparer.mjs'))};
      const state = ${JSON.stringify({ origin, channel: pkg.version, pkg, published, ...state })};
      prepare(state, plan(state,'minor'), () => 'PR simulée');
    `,
      );
    prepare({ base });
    const ref = `refs/heads/${releaseBranch}`;
    const remote = (...args) => git('--git-dir', origin, ...args);
    const initial = remote('rev-parse', ref);
    expect(remote('show', `${ref}:bun.lock`)).toContain('"version": "0.2.0"');
    prepare({ base });
    expect(remote('rev-parse', ref)).toBe(initial);
    git('fetch', 'origin', ref);
    git('checkout', '--detach', 'FETCH_HEAD');
    const original = git('show', 'HEAD:CHANGELOG.md');
    writeFileSync(join(cwd, 'CHANGELOG.md'), `${original.replace('Ouvrir un film', 'Rouvre tes films')}\n`);
    const headRefOid = commit('Retoucher les notes');
    git('push', 'origin', `HEAD:${ref}`);
    git('checkout', 'main');
    writeFileSync(join(cwd, 'desktop/code.js'), '2');
    const latest = commit('Corriger le son (#3)');
    prepare({ base: latest, pr: { headRefOid, number: 42 } });
    const notes = remote('show', `${ref}:CHANGELOG.md`);
    expect(notes).toContain('Rouvre tes films');
    expect(notes).not.toContain('Ouvrir un film');
    expect(notes).toContain('Corriger le son (#3)');
    expect(notes).toContain(latest);
    expect(git('rev-parse', 'HEAD')).toBe(latest);
    expect(git('status', '--porcelain')).toBe('');
    expect(remote('show', `${ref}:desktop/code.js`)).toBe('2');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}, 20000);
