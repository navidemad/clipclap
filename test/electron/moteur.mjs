import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

test('la file survit à la fenêtre et à trois coupures sans commander deux fois une scène', async (t) => {
  const dossier = await mkdtemp(join(tmpdir(), 'studio-moteur-'));
  t.after(() => rm(dossier, { force: true, recursive: true, maxRetries: 5 }));
  const electron = createRequire(resolve('desktop/package.json'))('electron');
  // Point d'entrée réservé à l'essai, jamais embarqué dans l'application.
  const essai = join(dossier, 'essai.mjs');
  execFileSync('bun', ['build', 'test/electron/essai-moteur.mjs', '--target=node', '--external=electron', '--outfile', essai]);
  await writeFile(
    join(dossier, 'lecture.cjs'),
    `const {contextBridge,ipcRenderer}=require('electron');
    contextBridge.exposeInMainWorld('relire',id=>ipcRenderer.invoke('essai:relire',id));`,
  );
  await writeFile(join(dossier, 'panne.mjs'), `throw new Error('database is locked');`);
  await promisify(execFile)(electron, [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--user-data-dir=' + dossier, essai], {
    timeout: 40000,
    killSignal: 'SIGKILL',
    env: { ...process.env, STUDIO_ESSAI_MOTEUR: dossier, STUDIO_PROCESSUS: resolve('desktop/out/processus.js') },
  });
  assert.equal(await readFile(join(dossier, 'resultat'), 'utf8'), 'ok');
});
