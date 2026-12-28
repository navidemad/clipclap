import { fork } from 'node:child_process';
import { once } from 'node:events';
import { createServer as ecouter } from 'node:net';

async function portLibre() {
  const serveur = ecouter().listen(0, '127.0.0.1');
  await once(serveur, 'listening');
  const { port } = serveur.address();
  serveur.close();
  await once(serveur, 'close');
  return port;
}

/** Sert les pages de `root` pour l’app de développement. Rend le port quand Vite répond. */
export async function servirVite(root) {
  // Hors du groupe du terminal, comme Electron (lancer.mjs) : après Ctrl+C, l’app peut demander d’attendre la fin
  // d’une production, qui a encore besoin de ses pages. Vite s’arrête quand ce processus se ferme, même tué net.
  const enfant = fork(import.meta.filename, { cwd: root, execPath: 'node', detached: process.platform !== 'win32' });
  const port = await Promise.race([
    once(enfant, 'message').then(([port]) => port),
    once(enfant, 'exit').then(([code]) => {
      throw new Error(`Vite n’a pas démarré (code ${code}).`);
    }),
  ]);
  async function fermer() {
    if (enfant.exitCode !== null || enfant.signalCode !== null) return;
    const fin = once(enfant, 'exit');
    enfant.kill();
    await fin;
  }
  return { port, fermer };
}

if (process.send && process.argv[1] === import.meta.filename) {
  process.on('disconnect', () => process.exit());
  const port = await portLibre();
  // Lu par vite.config.ts.
  process.env.STUDIO_VITE = String(port);
  const { createServer } = await import('vite');
  await (await createServer()).listen();
  process.send(port);
}
