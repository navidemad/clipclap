// Seules ces erreurs gardent leur phrase jusqu’au Studio. Celles des SDK peuvent contenir le prompt ou les informations du compte.
// `code` choisit le geste proposé (`CodeErreur`, src/lib/platform/contrat.ts).
export class ErreurSure extends Error {
  constructor(message, code = 'panne') {
    super(message);
    this.code = code;
  }
}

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
  if (agent === 'claude') {
    let compte;
    try {
      compte = JSON.parse(sortie);
    } catch {}
    if (
      compte?.loggedIn &&
      compte.authMethod === 'claude.ai' &&
      compte.apiProvider === 'firstParty' &&
      compte.subscriptionType &&
      !compte.apiKeySource
    )
      return;
  } else if (agent === 'codex' && sortie.trim() === 'Logged in using ChatGPT') return;
  throw new ErreurSure(`${agent} • connexion par abonnement non confirmée`, 'connexion');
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

// La page ne reçoit que des pourcentages et des dates, jamais le compte ni les libellés du service.
const heures = (duree) => {
  const [, jours = 0, h = 0] = /^P(?:(\d+)D)?(?:T(\d+)H)?$/.exec(duree) ?? [];
  return Number(jours) * 24 + Number(h) || undefined;
};
export const releve = (meters) => meters.map((m) => ({ utilise: m.usedPercent, heures: heures(m.window), fin: m.resetsAt }));

export function verifierCompte(agent, auth, quota) {
  const actifs = auth.accounts?.filter((a) => a.active) ?? [];
  const claude = agent === 'claude';
  const bonCompte = claude
    ? actifs[0]?._meta?.claudeCode?.kind === 'account'
    : agent === 'codex' && /^ChatGPT\b/.test(actifs[0]?.label ?? '');
  if (auth.state !== 'authenticated' || actifs.length !== 1 || !bonCompte)
    throw new ErreurSure(`${agent} • compte ACP incertain`, 'connexion');

  const plans = quota.pools.filter((p) => p.poolId === (claude ? 'plan' : 'codex'));
  const plan = plans.length === 1 ? plans[0] : undefined;
  const extras = quota.pools.filter((p) => p.poolId === (claude ? 'extra_usage' : 'credits'));
  const extra = extras.length === 1 ? extras[0] : undefined;
  const bloque = claude ? extra?.state === 'unavailable' : creditsEpuises(actifs[0], quota.pools);
  if (!bloque) throw new ErreurSure(`${agent} • dépassement payant possible ou inconnu`, 'frais');
  if (
    plan?.state !== 'available' ||
    !plan.meters.length ||
    !plan.meters.every((m) => Number.isFinite(m.usedPercent) && m.usedPercent >= 0 && m.usedPercent < 100 && m.status !== 'exceeded')
  ) {
    const reset = plan?.meters.find((m) => m.status === 'exceeded')?.resetsAt;
    const fin = reset && new Date(reset).toLocaleString('fr-FR');
    throw new ErreurSure(`${agent} • quota inclus indisponible${fin ? ` jusqu’au ${fin}` : ''}`, 'quota');
  }
  return {
    abonnement: claude ? 'Claude' : 'ChatGPT',
    supplement: extra.state,
    utilisation: plan.meters.map((m) => m.usedPercent),
    quota: releve(plan.meters),
  };
}

// Les brouillons sont facultatifs. Une seule limite faible ou incertaine les suspend.
export function margeBrouillon(bilan) {
  return bilan?.abonnement === 'Claude' && bilan.supplement === 'unavailable' && limiteImages(bilan) === 2;
}

export function verifierBrouillon(bilan) {
  if (!margeBrouillon(bilan))
    throw new ErreurSure('Quota Claude faible ou inconnu. Reprends les consignes vidéo après les images.', 'quota');
}

// Même marge que l’avertissement du Studio. Le pourcentage ne garantit pas un nombre d’images.
export function limiteImages(bilan, autreImageEnCours = false) {
  const taux = bilan?.utilisation;
  if (!taux?.length || !taux.every((n) => Number.isFinite(n) && n >= 0 && n < 100)) return 0;
  if (taux.every((n) => n < 90)) return 2;
  if (autreImageEnCours) throw new ErreurSure('Quota faible. Attends la première image puis reprends le lot.', 'quota');
  return 1;
}

export function verifierPNG(octets) {
  if (
    !octets?.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ||
    octets.length < 33 ||
    octets.toString('ascii', 12, 16) !== 'IHDR'
  ) {
    throw new ErreurSure('PNG absent ou en-tête invalide');
  }
  return [octets.readUInt32BE(16), octets.readUInt32BE(20)];
}
