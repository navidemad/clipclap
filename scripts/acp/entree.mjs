// Un seul runtime sur disque. Chaque adaptateur conserve son propre processus.
if (process.argv[2] === '--adaptateur') {
  process.argv.splice(2, 1);
  await import('@agentclientprotocol/codex-acp');
} else if (process.argv[2] === '--adaptateur-claude') {
  process.argv.splice(2, 1);
  // Le paquet n’exporte pas son programme, seulement sa bibliothèque.
  await import('./node_modules/@agentclientprotocol/claude-agent-acp/dist/index.js');
} else if (['--radar', '--qwen'].includes(process.argv[2])) {
  await import('./services.mjs');
} else {
  await import('./hote.mjs');
}
