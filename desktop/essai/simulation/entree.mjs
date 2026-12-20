if (['--radar', '--qwen'].includes(process.argv[2])) await import('../../../scripts/acp/services.mjs');
else await import('./hote.mjs');
