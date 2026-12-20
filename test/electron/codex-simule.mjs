// Double hors ligne du CLI natif, pour le contrôle du paquet. Aucune session ni génération.
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

if (process.argv[2] === 'login' && process.argv[3] === 'status') {
  console.log('Logged in using ChatGPT');
} else if (process.argv.includes('app-server')) {
  for await (const line of createInterface({ input: process.stdin })) {
    const { id, method } = JSON.parse(line);
    if (id === undefined) continue;
    appendFileSync(join(process.env.HOME, 'initialisations'), method + ' ');
    const result =
      method === 'initialize'
        ? { userAgent: 'simulation/1.0.0', codexHome: process.env.HOME }
        : method === 'account/read'
          ? { account: null, requiresOpenaiAuth: true }
          : { data: [], nextCursor: null };
    console.log(JSON.stringify({ id, result }));
  }
} else process.exitCode = 1;
