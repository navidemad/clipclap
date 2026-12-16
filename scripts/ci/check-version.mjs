import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { changelog, checkVersion, manifest, needsFullSuite } from './versions.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const [base, branch] = process.argv.slice(2);
const read = (ref, path) => git('show', `${ref}:${path}`);
const files = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean);
checkVersion({
  base,
  branch,
  files,
  root: JSON.parse(read('HEAD', 'package.json')),
  before: JSON.parse(read(base, manifest)),
  after: JSON.parse(read('HEAD', manifest)),
  notes: files.includes(changelog) ? read('HEAD', changelog) : '',
  previous: git('ls-tree', '--name-only', base, '--', changelog) ? read(base, changelog) : '',
});

// Sur une PR, le champ before de l’événement peut être vide ou désigner une autre branche.
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `complet=${needsFullSuite(files)}\n`);
