import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prepareMacTools } from './cache-essai.mjs';
import { git, isolated } from './depot.mjs';
import { macNames, qualify } from './qualifier.mjs';

if (process.platform !== 'darwin' || process.arch !== 'arm64') throw new Error('Cet essai demande un Mac Apple Silicon.');
const options = process.argv.slice(2);
if (options.length && options.join(' ') !== '--mesures') throw new Error('Usage : bun run ci:mac [--mesures]');
if (git('status', '--porcelain')) throw new Error('Enregistre tes changements dans un commit pour tester cette révision exacte.');

const sha = git('rev-parse', 'HEAD').trim();
const destination = resolve('.output', 'ci-mac', sha);
console.log(`Essai local du commit ${sha}`);
isolated(sha, (dir) => {
  const { version } = JSON.parse(readFileSync(join(dir, 'desktop/package.json'), 'utf8'));
  const output = join(dir, 'lecture');
  execFileSync('bash', ['desktop/outils/sources-electron.sh', output], {
    cwd: dir,
    stdio: 'inherit',
    env: { ...process.env, COPYFILE_DISABLE: '1' },
  });
  prepareMacTools(dir, output);
  qualify(dir, output, version, options.includes('--mesures'));
  mkdirSync(destination, { recursive: true });
  for (const name of macNames(version)) copyFileSync(join(output, name), join(destination, name));
});
console.log(`Paquets vérifiés dans ${destination}`);
