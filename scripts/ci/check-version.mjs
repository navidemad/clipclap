import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkVersion } from './versions.mjs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const base = process.argv[2];
// La première importation dans ce dépôt n'a pas de version de base.
let previous;
try {
  previous = JSON.parse(git('show', `${base}:package.json`));
} catch {
  console.log(`tag=v${JSON.parse(readFileSync('package.json', 'utf8')).version}`);
  process.exit(0);
}
const current = JSON.parse(readFileSync('package.json', 'utf8'));
// Comparer la fusion testée à sa base réelle, y compris pour les PR empilées et les suppressions.
const files = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0');
console.log(`tag=${checkVersion(previous, current, files)}`);
