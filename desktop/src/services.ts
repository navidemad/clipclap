import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { app } from 'electron';

export function executableAot() {
  const racine = app.isPackaged ? process.resourcesPath : resolve(dirname(fileURLToPath(import.meta.url)), '../../.output');
  return join(racine, 'liaison', process.platform === 'win32' ? 'liaison.exe' : 'liaison');
}

function executableServices() {
  if (!app.isPackaged && process.env.STUDIO_SERVICES) return resolve(process.env.STUDIO_SERVICES);
  return executableAot();
}

export async function releveAot(url: string) {
  return new Promise<string>((resolve, reject) => {
    const enfant = execFile(
      executableServices(),
      ['--radar'],
      { windowsHide: true, timeout: 18000, maxBuffer: 2 * 1024 * 1024 },
      (err, stdout) => (err ? reject(err) : resolve(stdout)),
    );
    // L’URL signée ne doit apparaître ni dans les arguments ni dans l’environnement.
    enfant.stdin?.on('error', reject).end(url);
  });
}

export async function chargerPoids(cache: string, progres: (mb: number) => void, signal: AbortSignal) {
  await mkdir(cache, { recursive: true });
  signal.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const enfant = execFile(executableServices(), ['--qwen'], { cwd: cache, signal, windowsHide: true }, (err, stdout) => {
      if (err || !/(^|\n)ok$/.test(stdout.trimEnd())) reject(new Error('Chargement du modèle impossible.'));
      else resolve();
    });
    if (enfant.stdout)
      createInterface({ input: enfant.stdout }).on('line', (ligne) => {
        if (/^\d+$/.test(ligne)) progres(Number(ligne));
      });
  });
}
