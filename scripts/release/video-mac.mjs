import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Environnement privé de la copie de travail jetable. Aucune installation globale sur le Mac.
export function compileMac(dir, video) {
  const venv = join(dir, '.output', 'compilation');
  const bin = join(venv, 'bin');
  mkdirSync(video, { recursive: true });
  const env = { ...process.env, JOBS: process.env.JOBS || '6', PATH: `${bin}:${process.env.PATH}` };
  const exec = (command, ...args) => execFileSync(command, args, { cwd: dir, env, stdio: 'inherit' });
  exec('python3', '-m', 'venv', venv);
  exec(join(bin, 'python'), '-m', 'pip', 'install', '--disable-pip-version-check', 'meson==1.12.1', 'ninja==1.13.2');
  exec('bash', 'desktop/outils/video/construire.sh', 'darwin-arm64', join(video, 'darwin-arm64'));
}
