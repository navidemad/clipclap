import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { garderSeul } from '../ci/jetable.mjs';
import { prepareMacSources, prepareMacTools } from './cache-essai.mjs';
import { git, isolated } from './depot.mjs';
import { macNames, qualify } from './qualifier.mjs';

if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('Cet essai demande un Mac Apple Silicon.');
const options = process.argv.slice(2);
if (options.length && !['--mesures', '--montage'].includes(options.join(' ')))
  throw new Error('Usage : bun run ci:mac [--mesures | --montage]');
if (git('status', '--porcelain')) throw new Error('Enregistre tes changements dans un commit pour tester cette révision exacte.');

const sha = git('rev-parse', 'HEAD').trim();
const destination = resolve('.output', 'ci-mac', sha);
console.log(`Essai local du commit ${sha}`);
isolated(sha, (dir) => {
  const { version } = JSON.parse(readFileSync(join(dir, 'desktop/package.json'), 'utf8'));
  const output = join(dir, 'lecture');
  prepareMacSources(dir, output);
  prepareMacTools(dir, output);
  try {
    qualify(dir, output, version, options[0]);
  } catch (error) {
    // La copie disparaît avec ses captures : les garder dans le worktree qui a lancé l’essai.
    const traces = join(dir, 'test-results');
    if (existsSync(traces)) {
      const copie = resolve('test-results', `ci-mac-${sha.slice(0, 12)}`);
      cpSync(traces, copie, { recursive: true });
      console.error(`Diagnostics gardés dans ${copie}`);
    }
    throw error;
  }
  mkdirSync(destination, { recursive: true });
  for (const name of macNames(version)) copyFileSync(join(output, name), join(destination, name));
  garderSeul(dirname(destination), sha);
});
console.log(`Paquets vérifiés dans ${destination}`);
