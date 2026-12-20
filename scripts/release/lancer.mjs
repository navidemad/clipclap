import { spawn } from 'node:child_process';
import { once } from 'node:events';

// Isoler Electron du groupe du terminal sous macOS pour qu’un seul SIGINT
// arrive à la fenêtre et que ses processus puissent finir leurs écritures.
export async function lancer(exe, args, options) {
  const enfant = spawn(exe, args, { ...options, stdio: 'inherit', detached: process.platform !== 'win32' });
  const interrompre = () => {
    if (process.platform !== 'win32') enfant.kill('SIGINT');
  };
  const fermer = () => enfant.kill('SIGTERM');
  process.on('SIGINT', interrompre);
  process.on('SIGTERM', fermer);
  process.on('SIGHUP', fermer);
  try {
    const [code, signal] = await once(enfant, 'close');
    if (signal === 'SIGINT') return 0;
    if (signal) console.error(`Electron interrompu par ${signal}`);
    return code ?? 1;
  } finally {
    process.off('SIGINT', interrompre);
    process.off('SIGTERM', fermer);
    process.off('SIGHUP', fermer);
  }
}
