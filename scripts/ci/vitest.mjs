/* `bun run test` : Vitest, en priorité basse quand le Mac est sur batterie (batterie.mjs).
   `utility` garde tous les cœurs à une fréquence plus basse. `background` consomme encore moins, mais des tests y dépassent leur délai. */
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { pathToFileURL } from 'node:url';
import { batterie } from './batterie.mjs';

/** Le délai suit la lenteur voulue : en `utility`, des tests limités à 5 s en prennent déjà 3,5 sur secteur. */
export function commande(args, surBatterie) {
  const vitest = [process.execPath, 'node_modules/vitest/vitest.mjs', 'run', ...args];
  if (!surBatterie) return vitest;
  const delai = args.some((arg) => arg.startsWith('--testTimeout')) ? [] : ['--testTimeout=15000'];
  return ['taskpolicy', '-c', 'utility', ...vitest, ...delai];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const etat = batterie();
  if (etat) console.log(`Mac sur batterie (${etat.charge} %) : tests en priorité basse, deux à trois fois plus lents.`);
  const [exe, ...args] = commande(process.argv.slice(2), etat);
  const enfant = spawn(exe, args, { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => enfant.kill(signal));
  enfant.on('close', (code, signal) => {
    process.exitCode = code ?? 128 + constants.signals[signal];
  });
}
