import { createHash } from 'node:crypto';
import { closeSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { CLES } from '../../desktop/src/cles.ts';
import { plusRecente, verifierIndex } from '../../desktop/src/index-signe.ts';
import { CIBLES, empreinteOutils } from '../../desktop/src/outils-recette.ts';
import { changelog, checkVersion, manifest, releaseBranch, releaseNotes } from '../ci/versions.mjs';
import { channelVersion, gh, git, repo } from './depot.mjs';
import { macNames, montage, sourceName, toolName } from './qualifier.mjs';

export const api = (path) => JSON.parse(gh('api', `repos/${repo}/${path}`));

export function verifyMerge(sha, prs, runs) {
  const merged = prs.some(
    (p) =>
      p.merged_at && p.merge_commit_sha === sha && p.base.ref === 'main' && p.head.ref === releaseBranch && p.head.repo?.full_name === repo,
  );
  if (!merged) throw new Error('Ce commit ne correspond pas à la fusion de la PR de release.');
  if (!runs.some((r) => r.head_sha === sha && r.head_branch === 'main' && r.event === 'push' && r.conclusion === 'success')) {
    throw new Error('Attends la réussite de la CI sur le commit fusionné.');
  }
}

// Toujours depuis une copie détachée du commit de fusion, même si main a avancé.
export function candidate() {
  const sha = git('rev-parse', 'HEAD').trim();
  const base = git('rev-parse', 'HEAD^1').trim();
  const notes = git('show', `HEAD:${changelog}`);
  const previous = git('ls-tree', '--name-only', base, '--', changelog) ? git('show', `${base}:${changelog}`) : '';
  const version = checkVersion({
    branch: releaseBranch,
    base,
    notes,
    previous,
    before: JSON.parse(git('show', `${base}:${manifest}`)),
    after: JSON.parse(git('show', `HEAD:${manifest}`)),
    files: git('diff', '--name-only', '--no-renames', '-z', base, sha).split('\0').filter(Boolean),
  });
  const { channel, text } = releaseNotes(version, base, notes, previous);
  if (channelVersion() !== channel || !plusRecente(version, channel)) throw new Error('Le canal a changé ou connaît déjà cette version.');
  verifyMerge(sha, api(`commits/${sha}/pulls`), api(`actions/workflows/ci.yml/runs?event=push&head_sha=${sha}`).workflow_runs);
  const id = empreinteOutils('scripts/acp');
  return {
    sha,
    version,
    text,
    channel,
    id,
    appTag: `coquille-v${version}`,
    toolsTag: `outils-${id}`,
    mac: [...macNames(version), sourceName('.')],
    tools: [...CIBLES.map((c) => toolName(id, c)), montage],
  };
}

export function release(tag) {
  // Les brouillons ne sont pas visibles via releases/tags.
  const id = gh('api', `repos/${repo}/releases?per_page=100`, '--paginate', '--jq', `.[] | select(.tag_name == "${tag}") | .id`);
  if (!id) return;
  if (!/^\d+$/.test(id)) throw new Error(`Plusieurs releases pour ${tag}.`);
  return api(`releases/${id}`);
}

export function checkTarget(tag, sha, entry) {
  if (entry && entry.target_commitish !== sha) throw new Error(`${tag} vise une autre révision.`);
  const ref = api(`git/matching-refs/tags/${tag}`).find((r) => r.ref === `refs/tags/${tag}`);
  if (ref && ref.object.sha !== sha) throw new Error(`Le tag ${tag} existe déjà sur une autre révision.`);
}

export function digest(path) {
  const hash = createHash('sha256');
  const fd = openSync(path, 'r');
  const buffer = Buffer.alloc(1024 * 1024);
  try {
    for (;;) {
      const count = readSync(fd, buffer);
      if (!count) break;
      hash.update(buffer.subarray(0, count));
    }
    return `sha256:${hash.digest('hex')}`;
  } finally {
    closeSync(fd);
  }
}

export function asset(entry, name) {
  const file = entry?.assets.find((f) => f.name === name);
  if (file?.state !== 'uploaded' || !file.size || !/^sha256:[a-f0-9]{64}$/.test(file.digest)) {
    throw new Error(`Fichier absent ou incomplet : ${name}`);
  }
  return file;
}

export function signed(entry, canal, version, tag = entry.tag_name) {
  const index = verifierIndex(gh('release', 'download', tag, '-p', `${canal}.json`, '-O', '-'), CLES, canal);
  if (index.version !== version) throw new Error('Version signée inattendue.');
  for (const target of CIBLES) {
    const file = index.fichiers[target];
    const remote = asset(entry, file.nom);
    if (remote.size !== file.taille || remote.digest !== `sha256:${file.sha256}`)
      throw new Error(`Fichier différent de l’index : ${file.nom}`);
  }
}

// L’empreinte transmise au workflow lie le commit et les paquets, les outils et leurs sources.
export function proof(plan, lookup) {
  const files = [...plan.mac, ...plan.tools].map((name) => [name, lookup(name)]);
  return createHash('sha256')
    .update(JSON.stringify([plan.sha, files]))
    .digest('hex');
}

export function staged(plan, expected) {
  const app = release(plan.appTag);
  const tools = release(plan.toolsTag);
  checkTarget(plan.appTag, plan.sha, app);
  if (tools?.draft) checkTarget(plan.toolsTag, plan.sha, tools);
  else if (tools) signed(tools, 'outils', plan.id);
  const actual = proof(plan, (name) => asset(plan.mac.includes(name) ? app : tools, name).digest);
  if (actual !== expected) throw new Error('Les fichiers distants diffèrent du lot testé sur Mac.');
  return { app, tools };
}

export function upload(tag, folder, files) {
  if (files.length) gh('release', 'upload', tag, ...files.map((f) => join(folder, f)));
}
