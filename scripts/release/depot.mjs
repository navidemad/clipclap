import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CLES } from '../../desktop/src/cles.ts';
import { verifierIndex } from '../../desktop/src/index-signe.ts';
import { changelog, manifest, releaseBranch } from '../ci/versions.mjs';

export const repo = 'navidemad/studio-tiktok';
export const gitAt =
  (cwd) =>
  (...args) =>
    execFileSync('git', args, { cwd, encoding: 'utf8' });
export const git = gitAt('.');
export const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', env: { ...process.env, GH_REPO: repo } }).trimEnd();

export function isolated(sha, work) {
  const temp = mkdtempSync(join(tmpdir(), 'studio-release-'));
  try {
    git('clone', '--local', '--quiet', '--no-checkout', '.', temp);
    const local = gitAt(temp);
    local('checkout', '--quiet', '--detach', sha);
    return work(temp, local);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

export function channelVersion() {
  const index = gh('release', 'download', 'canal-coquille', '-p', 'coquille.json', '-O', '-');
  return verifierIndex(index, CLES, 'coquille').version;
}

export function snapshot() {
  const origin = git('remote', 'get-url', 'origin').trim();
  if (![`git@github.com:${repo}`, `https://github.com/${repo}`].includes(origin.replace(/\.git$/, ''))) {
    throw new Error('Lance la commande depuis le dépôt officiel du Studio.');
  }
  git('fetch', '--no-tags', 'origin', 'refs/heads/main:refs/remotes/origin/main');
  const base = git('rev-parse', 'origin/main').trim();
  const channel = channelVersion();
  const tag = `coquille-v${channel}`;
  git('fetch', '--no-tags', 'origin', `refs/tags/${tag}:refs/tags/${tag}`);
  const published = git('rev-parse', `refs/tags/${tag}^{commit}`).trim();
  git('merge-base', '--is-ancestor', published, base);
  const pkg = JSON.parse(git('show', `${base}:${manifest}`));
  const pending = git('log', '-1', '--first-parent', '--format=%H', `${published}..${base}`, '--', changelog).trim();
  const prs = JSON.parse(gh('pr', 'list', '--head', releaseBranch, '--base', 'main', '--json', 'number,url,headRefOid,isCrossRepository'));
  const pr = prs.find((p) => !p.isCrossRepository);
  return { origin, base, channel, published, pkg, pending, pr };
}
