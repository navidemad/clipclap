// Un seul runtime sur disque. Le second processus reste isolé comme en production.
if (process.argv[2] === '--adaptateur') {
  process.argv.splice(2, 1);
  await import('@agentclientprotocol/codex-acp');
} else {
  await import('./hote.mjs');
}
