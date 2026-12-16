export function environnement(source) {
  const champs = [
    'HOME',
    'PATH',
    'TMPDIR',
    'USER',
    'LOGNAME',
    'SHELL',
    'LANG',
    'USERPROFILE',
    'SystemRoot',
    'TEMP',
    'TMP',
    'APPDATA',
    'LOCALAPPDATA',
    'PATHEXT',
    'Path',
    'USERNAME',
    'ProgramFiles',
  ];
  return Object.fromEntries(champs.filter((key) => source[key]).map((key) => [key, source[key]]));
}

export function verifierCLI(agent, sortie) {
  if (agent === 'codex' && sortie.trim() === 'Logged in using ChatGPT') return;
  throw new Error(`${agent} • connexion par abonnement non confirmée`);
}

function creditsEpuises(compte, pools) {
  const credits = pools.filter((p) => p.poolId === 'credits');
  if (credits.length !== 1 || credits[0].state !== 'exhausted') return false;
  const { meters } = credits[0];
  if (!Array.isArray(meters)) return false;
  // Sur Go, codex-acp 2.15.0 peut confirmer l’épuisement sans fournir de compteur de solde.
  if (!meters.length) return compte.label === 'ChatGPT Go';
  const soldes = meters.filter((m) => m.meterId === 'balance');
  return soldes.length === 1 && soldes[0].remaining === 0;
}

export function verifierCompte(agent, auth, quota) {
  const actifs = auth.accounts?.filter((a) => a.active) ?? [];
  const bonCompte = agent === 'codex' && /^ChatGPT\b/.test(actifs[0]?.label ?? '');
  if (auth.state !== 'authenticated' || actifs.length !== 1 || !bonCompte) throw new Error(`${agent} • compte ACP incertain`);

  const plan = quota.pools.find((p) => p.poolId === 'codex');
  const extra = quota.pools.find((p) => p.poolId === 'credits');
  const bloque = creditsEpuises(actifs[0], quota.pools);
  if (!bloque) throw new Error(`${agent} • dépassement payant possible ou inconnu`);
  if (
    plan?.state !== 'available' ||
    !plan.meters.length ||
    !plan.meters.every((m) => Number.isFinite(m.usedPercent) && m.usedPercent >= 0 && m.usedPercent < 100 && m.status !== 'exceeded')
  ) {
    const reset = plan?.meters.find((m) => m.status === 'exceeded')?.resetsAt;
    const fin = reset && new Date(reset).toLocaleString('fr-FR');
    throw new Error(`${agent} • quota inclus indisponible${fin ? ` jusqu’au ${fin}` : ''}`);
  }
  return { abonnement: 'ChatGPT', supplement: extra.state, utilisation: plan.meters.map((m) => m.usedPercent) };
}

export function verifierPNG(octets) {
  if (
    !octets?.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
    octets.length < 33 ||
    octets.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new Error('PNG absent ou en-tête invalide');
  }
  return [octets.readUInt32BE(16), octets.readUInt32BE(20)];
}
