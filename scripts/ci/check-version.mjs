import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { changelog, checkVersion, needsFullSuite, versionDiff } from './versions.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const [base, branch] = process.argv.slice(2);
const read = (ref, path) => git('show', `${ref}:${path}`);
const diff = versionDiff(git, base, 'HEAD');
checkVersion({
  base,
  branch,
  ...diff,
  notes: diff.files.includes(changelog) ? read('HEAD', changelog) : '',
  previous: git('ls-tree', '--name-only', base, '--', changelog) ? read(base, changelog) : '',
});

// Sur une PR, le champ before de l’événement peut être vide ou désigner une autre branche.
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `complet=${needsFullSuite(diff.files)}\n`);
