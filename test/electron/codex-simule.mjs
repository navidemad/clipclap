// Double hors ligne des CLI natifs Codex et Claude Code, pour le contrôle du paquet. Aucune session ni génération.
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
} else if (process.argv[2] === 'auth' && process.argv[3] === 'status') {
  console.log(JSON.stringify({ loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'pro' }));
} else {
  // Claude Code reçoit ses options en arguments. S'arrêter là prouve que l'adaptateur embarqué a démarré.
  if (process.argv.includes('stream-json')) appendFileSync(join(process.env.HOME, 'claude'), JSON.stringify(process.argv.slice(2)) + '\n');
  process.exitCode = 1;
}
