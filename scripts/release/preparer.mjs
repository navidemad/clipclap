import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { plusRecente } from '../../desktop/src/index-signe.ts';
import { changelog, checkVersion, manifest, nextVersion, releaseBranch, releaseNotes } from '../ci/versions.mjs';
import { gh, git, isolated } from './depot.mjs';

// Une ligne par fusion, sans les commits intermédiaires des piles. GitHub utilise deux formats de titre.
export function summarize(log) {
  const groups = new Map();
  for (const entry of log.split('\x1e').filter((s) => s.trim())) {
    const [subject, body = ''] = entry.trim().split('\0');
    const merge = /^Merge pull request #(\d+) from /.exec(subject);
    const squash = / \(#(\d+)\)$/.exec(subject);
    const title = (merge ? body.split('\n')[0] || subject : subject.replace(/ \(#\d+\)$/, '')).trim();
    const number = merge?.[1] ?? squash?.[1];
    const section = /^(corrig|réparer|évit|empêch|préserv|ne (pas|plus)|restaur)/i.test(title)
      ? 'Corrections'
      : /^(ajout|permett|ouvr|cré|retrouv|poursuiv|propos)/i.test(title)
        ? 'Nouveautés'
        : 'Améliorations';
    if (!groups.has(section)) groups.set(section, []);
    const safeTitle = title.replaceAll('<', '&lt;').replaceAll('@', '@\u200b');
    groups.get(section).push(`- ${safeTitle}${number ? ` (#${number})` : ''}`);
  }
  return Array.from(groups, ([heading, entries]) => `### ${heading}\n\n${entries.join('\n')}`).join('\n\n');
}

export function plan({ base, channel, published, pkg, pending, pr }, kind) {
  if (pending) throw new Error(`La release ${pending} attend sa publication. Termine-la avant la suivante.`);
  const version = nextVersion(pkg.version, kind);
  if (!plusRecente(version, channel)) throw new Error('Le canal est en avance sur main.');
  const previous = git('ls-tree', '--name-only', base, '--', changelog) ? git('show', `${base}:${changelog}`) : '';
  const branch = `refs/heads/${releaseBranch}`;
  const head = git('ls-remote', '--heads', 'origin', branch).split('\t')[0];
  if (pr && pr.headRefOid !== head) throw new Error('La PR vient de changer. Relance la préparation.');
  let from = published;
  let edited = '';
  if (head) {
    git('fetch', '--no-tags', 'origin', branch);
    const notes = git('show', `${head}:${changelog}`);
    if (notes !== previous) {
      // Conserver les retouches de la PR en cours, même après un push interrompu avant gh pr create.
      const match = /^## ([\d.]+)\n\n<!-- base ([a-f0-9]{40}(?:[a-f0-9]{24})?) canal /.exec(notes);
      if (!match) throw new Error('Branche de release inattendue.');
      const current = releaseNotes(match[1], match[2], notes, previous);
      if (current.channel !== channel) throw new Error('La branche vise un autre canal.');
      from = match[2];
      git('merge-base', '--is-ancestor', published, from);
      git('merge-base', '--is-ancestor', from, base);
      checkVersion({
        branch: releaseBranch,
        base: from,
        previous,
        notes,
        before: JSON.parse(git('show', `${from}:${manifest}`)),
        after: JSON.parse(git('show', `${head}:${manifest}`)),
        files: git('diff', '--name-only', '--no-renames', from, head).trim().split('\n'),
      });
      edited = current.text;
    }
  }
  const changes = summarize(
    git(
      'log',
      '--first-parent',
      '--format=%s%x00%b%x1e',
      `${from}..${base}`,
      '--',
      'src',
      'scripts/acp',
      'desktop',
      'package.json',
      'bun.lock',
      '*.html',
      'vite.config.ts',
      'svelte.config.js',
      'tsconfig.json',
    ),
  );
  const text = [edited, changes].filter(Boolean).join('\n\n');
  if (!text) throw new Error('Aucun changement depuis la dernière publication.');
  const notes = `## ${version}\n\n<!-- base ${base} canal ${channel} -->\n\n${text}\n${previous ? `\n${previous}` : ''}`;
  releaseNotes(version, base, notes, previous);
  return { base, head, branch, version, text, notes, title: `Publier Studio local ${version}` };
}

export function prepare(state, proposal, github = gh) {
  const { base, head, branch, version, text, notes, title } = proposal;
  isolated(base, (dir, local) => {
    // Un second parent permet de réutiliser la branche sans réécrire son historique.
    if (head) local('merge', '--no-commit', '--no-ff', '-s', 'ours', head);
    const file = join(dir, manifest);
    const pkg = JSON.parse(readFileSync(file, 'utf8'));
    writeFileSync(file, `${JSON.stringify({ ...pkg, version }, null, 2)}\n`);
    writeFileSync(join(dir, changelog), notes);
    local('add', '--', manifest, changelog);
    const unchanged = head && local('write-tree').trim() === local('rev-parse', `${head}^{tree}`).trim();
    if (!unchanged) {
      local('commit', '-m', title);
      execFileSync('node', ['scripts/ci/check-version.mjs', base, releaseBranch], { cwd: dir });
      local('push', state.origin, `HEAD:${branch}`);
    }
    const body = join(dir, 'description.md');
    writeFileSync(
      body,
      `${text}\n\nRelis et ajuste les notes dans CHANGELOG.md avant la fusion.\n\n## Vérifié\n\nCanal signé ${state.channel}, base ${base}.\n\n## Pas vérifié\n\nPaquets et mise à jour de production.\n`,
    );
    const args = state.pr ? ['edit', String(state.pr.number)] : ['create', '--draft', '--head', releaseBranch, '--base', 'main'];
    console.log(github('pr', ...args, '--title', title, '--body-file', body));
  });
}
