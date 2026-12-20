// Un seul runtime sur disque. L’adaptateur conserve son propre processus.
if (process.argv[2] === '--adaptateur') {
  process.argv.splice(2, 1);
  await import('@agentclientprotocol/codex-acp');
} else if (['--radar', '--qwen'].includes(process.argv[2])) {
  await import('./services.mjs');
} else {
  await import('./hote.mjs');
}
