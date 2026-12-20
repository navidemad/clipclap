// Un seul runtime sur disque. L’adaptateur conserve son propre processus.
if (process.argv[2] === '--adaptateur') {
  process.argv.splice(2, 1);
  await import('@agentclientprotocol/codex-acp');
} else {
  await import('./hote.mjs');
}
