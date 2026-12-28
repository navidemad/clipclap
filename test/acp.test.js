import { expect, test } from 'vitest';
import { environnement, verifierCLI, verifierCompte, verifierPNG } from '../scripts/acp/gardes.mjs';
import { promptImage } from '../scripts/acp/lecture.mjs';
import { fixture } from './load.js';

test('le sous-processus ne reçoit ni clés, ni passerelle, ni instructions de connexion automatique', () => {
  const sources = ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'CODEX_API_KEY', 'ANTHROPIC_BASE_URL', 'DEFAULT_AUTH_REQUEST', 'CODEX_CONFIG'];
  expect(environnement({ HOME: '/home/studio', ...Object.fromEntries(sources.map((k) => [k, 'interdit'])) })).toEqual({
    HOME: '/home/studio',
  });
});

test('une clé déjà enregistrée par le CLI reste interdite même après filtrage de l’environnement', () => {
  verifierCLI('codex', 'Logged in using ChatGPT\n');
  expect(() => verifierCLI('codex', 'Logged in using an API key')).toThrow();
  const compte = { loggedIn: true, authMethod: 'claude.ai', apiProvider: 'firstParty', subscriptionType: 'team' };
  verifierCLI('claude', JSON.stringify(compte));
  for (const autre of [{ apiKeySource: 'apiKeyHelper' }, { apiProvider: 'bedrock' }, { subscriptionType: null }, { loggedIn: false }])
    expect(() => verifierCLI('claude', JSON.stringify({ ...compte, ...autre }))).toThrow(/abonnement/);
  expect(() => verifierCLI('claude', 'Not logged in')).toThrow(/abonnement/);
});

test('Codex doit confirmer le compte et exclure tout dépassement avant de consommer du quota', () => {
  const agent = 'codex';
  const compte = { label: 'ChatGPT Pro' };
  const auth = { state: 'authenticated', accounts: [{ ...compte, active: true }] };
  const plan = { poolId: 'codex', state: 'available', meters: [{ usedPercent: 22 }] };
  const extra = { poolId: 'credits', state: 'exhausted', meters: [{ meterId: 'balance', remaining: 0 }] };
  const verifier = (...pools) => verifierCompte(agent, auth, { pools });
  expect(verifier(plan, extra).utilisation).toEqual([22]);
  expect(() => verifier(plan)).toThrow(/dépassement/);
  expect(() => verifier(plan, { ...extra, state: 'available' })).toThrow(/dépassement/);
  expect(() => verifier({ ...plan, state: 'exhausted' }, extra)).toThrow(/quota/);
  expect(() => verifier({ ...plan, meters: [{ usedPercent: 12 }, { usedPercent: 100 }] }, extra)).toThrow(/quota/);
  expect(() => verifier({ ...plan, meters: [{ usedPercent: null }] }, extra)).toThrow(/quota/);
  expect(() => verifierCompte(agent, { ...auth, accounts: [{ active: true, label: 'API key' }] }, { pools: [plan, extra] })).toThrow(
    /compte/,
  );
  expect(() => verifier(plan, { ...extra, meters: [{ meterId: 'balance', remaining: 1 }] })).toThrow(/dépassement/);
});

test('Claude ne reçoit rien si son abonnement peut facturer un dépassement', () => {
  const auth = { state: 'authenticated', accounts: [{ active: true, _meta: { claudeCode: { kind: 'account' } } }] };
  const plan = { poolId: 'plan', state: 'available', meters: [{ usedPercent: 22 }] };
  const extra = { poolId: 'extra_usage', state: 'unavailable', meters: [] };
  const verifier = (...pools) => verifierCompte('claude', auth, { pools });
  expect(verifier(plan, extra)).toMatchObject({ abonnement: 'Claude', utilisation: [22] });
  expect(() => verifier(plan)).toThrow(/dépassement/);
  expect(() => verifier(plan, { ...extra, state: 'available' })).toThrow(/dépassement/);
  expect(() => verifier({ ...plan, meters: [{ usedPercent: 100 }] }, extra)).toThrow(/quota/);
  expect(() => verifier(plan, extra, { ...extra, state: 'available' })).toThrow(/dépassement/);
  const cle = { ...auth, accounts: [{ active: true, _meta: { claudeCode: { kind: 'api_key' } } }] };
  expect(() => verifierCompte('claude', cle, { pools: [plan, extra] })).toThrow(/compte/);
});

test('une réponse coupée ou ambiguë ne doit pas consommer une génération d’image', () => {
  const md = fixture('replique-fr');
  expect(promptImage(md)).toBe('Un plateau de tournage.');
  expect(() => promptImage(md.replace('[FIN DU PACKAGE]', ''))).toThrow();
  expect(() => promptImage(fixture('conforme'))).toThrow();
});

test('le 9:16 est annoncé avant la description : l’outil de Codex n’a pas de réglage de taille et une image en 2:3 rogne la vidéo', async () => {
  const { demandeImage } = await import('../scripts/acp/protocole.mjs');
  const description = 'Une gare la nuit. Composition verticale portrait 9:16.';
  const [avant, apres] = demandeImage(description).split(description);
  expect(apres).toBe('');
  expect(avant).toMatch(/Commence le texte transmis à l’outil par.*9:16.*jamais en 2:3/);
  // Les planches jointes sortent souvent en 2:3 : la scène ne doit pas copier leur format.
  expect(avant).toMatch(/Garde ce format même si les images jointes en ont un autre/);
});

test('un message de réussite ou un lien de fichier ne prouve pas la réception d’un PNG', () => {
  expect(() => verifierPNG(undefined)).toThrow();
  expect(() => verifierPNG(Buffer.from('/tmp/image.png'))).toThrow();
});

test('une image multi-octets peut arriver en plusieurs lectures sans changer le prompt', async () => {
  const { Readable } = await import('node:stream');
  const { lire, trame, demande } = await import('../scripts/acp/protocole.mjs');
  const value = { agent: 'codex', text: 'Clé dorée', images: ['data:image/png;base64,QQ=='] };
  const b = trame(value);
  expect(b.readUInt32LE()).toBe(b.length - 4);
  expect(await lire(Readable.from([...b].map((x) => Buffer.from([x]))))).toEqual(value);
  expect(demande(value).images).toEqual([{ type: 'image', mimeType: 'image/png', data: 'QQ==' }]);
  await expect(lire(Readable.from([b.subarray(0, -1)]))).rejects.toThrow();
  await expect(lire(Readable.from([Buffer.from([255, 255, 255, 255])]))).rejects.toThrow();
});

test('la page ne choisit ni programme, ni fichier local, ni serveur MCP, même pour un diagnostic', async () => {
  const { demande } = await import('../scripts/acp/protocole.mjs');
  expect(() => demande({ agent: 'sh', check: true })).toThrow();
  expect(() => demande({ agent: 'codex-text', text: 'x', images: ['file:///etc/hosts'] })).toThrow();
  expect(demande({ agent: 'codex-text', check: true, text: 'x', exe: 'sh' })).toEqual({ agent: 'codex', check: true });
  // Claude écrit seulement : aucune image ni copie locale ne passe par lui.
  expect(demande({ agent: 'claude', text: 'x', images: [], exe: 'sh' })).toMatchObject({ agent: 'claude', modeTexte: true });
  expect(() => demande({ agent: 'claude', text: 'x', images: [], id: crypto.randomUUID() })).toThrow('Demande inconnue');
  expect(() => demande({ agent: 'claude-write', check: true, writing: {} })).toThrow('Agent inconnu');
});

test('seule une demande Codex identifiée peut désigner une copie locale, jamais un chemin', async () => {
  const { demande } = await import('../scripts/acp/protocole.mjs');
  const collect = crypto.randomUUID();
  expect(demande({ agent: 'codex', collect, text: 'renvoie le prompt', images: [] })).toEqual({ agent: 'codex', collect });
  for (const id of ['../film', '/tmp/image.png', '', 1234]) {
    expect(() => demande({ agent: 'codex', collect: id })).toThrow();
    expect(() => demande({ agent: 'codex', text: 'rendu', id, images: [] })).toThrow();
  }
});

test('ChatGPT Go peut utiliser son forfait mensuel si Codex confirme les crédits épuisés sans publier de solde', () => {
  const auth = { state: 'authenticated', accounts: [{ active: true, label: 'ChatGPT Go' }] };
  const plan = { poolId: 'codex', state: 'available', meters: [{ meterId: 'primary', usedPercent: 0 }] };
  const credits = { poolId: 'credits', state: 'exhausted', meters: [] };
  const verifier = (...pools) => verifierCompte('codex', auth, { pools });
  expect(verifier(plan, credits).utilisation).toEqual([0]);
  expect(() => verifier({ ...plan, meters: [{ usedPercent: 100 }] }, credits)).toThrow(/quota inclus/);
  expect(() => verifier({ ...plan, state: 'unknown' }, credits)).toThrow(/quota inclus/);
});

test('l’absence de solde ne vaut pas autorisation de dépenser des crédits', () => {
  const plan = { poolId: 'codex', state: 'available', meters: [{ usedPercent: 0 }] };
  const credits = { poolId: 'credits', state: 'exhausted', meters: [] };
  const verifier = (label, ...extras) =>
    verifierCompte('codex', { state: 'authenticated', accounts: [{ active: true, label }] }, { pools: [plan, ...extras] });
  for (const label of ['ChatGPT', 'ChatGPT Pro', 'ChatGPT Plus', 'ChatGPT Go Plus']) {
    expect(() => verifier(label, credits)).toThrow(/dépassement/);
  }
  expect(() => verifier('ChatGPT Go')).toThrow(/dépassement/);
  for (const state of ['available', 'unknown', 'unavailable', undefined]) {
    expect(() => verifier('ChatGPT Go', { ...credits, state })).toThrow(/dépassement/);
  }
  for (const meters of [
    undefined,
    [{ meterId: 'balance', remaining: 1 }],
    [
      { meterId: 'balance', remaining: 0 },
      { meterId: 'balance', remaining: 1 },
    ],
    [{ meterId: 'balance', remaining: null }],
    [{ meterId: 'balance' }],
    [{ meterId: 'spend_cap' }],
  ]) {
    expect(() => verifier('ChatGPT Go', { ...credits, meters })).toThrow(/dépassement/);
  }
  expect(() => verifier('ChatGPT Go', credits, { ...credits, state: 'available' })).toThrow(/dépassement/);
});

test('La réponse peut commencer à s’afficher avant la fin, sans perdre ni doubler les fragments regroupés', async () => {
  const { diffusion } = await import('../scripts/acp/protocole.mjs');
  const messages = [];
  const flux = diffusion(async (m) => messages.push(m.part));
  flux.apercu('Une');
  expect(messages).toEqual(['Une']);
  flux.apercu('Une poire');
  const fin = `Une poire 🍐${'a'.repeat(170000)}`;
  await flux.terminer(fin);
  expect(messages.join('')).toBe(fin);
  expect(messages.every((part) => part.length <= 160000)).toBe(true);
});

test('une ancienne liaison doit rejeter le nouveau destinataire plutôt que produire une image du scénario', async () => {
  const { demande } = await import('../scripts/acp/protocole.mjs');
  const q = { agent: 'codex-text', text: 'Adapte', images: ['data:image/jpeg;base64,QQ=='] };
  expect(demande(q)).toMatchObject({ agent: 'codex', modeTexte: true, images: [{ type: 'image', data: 'QQ==' }] });
  expect(demande({ ...q, agent: 'codex' }).modeTexte).toBe(false);
  expect(demande({ agent: 'codex-text', check: true })).toMatchObject({ agent: 'codex', check: true });
  for (const key of ['id', 'collect']) expect(() => demande({ ...q, [key]: crypto.randomUUID() })).toThrow();
});

test('une sélection personnalisée ne doit jamais être ignorée par une ancienne liaison ni transformer une image', async () => {
  const { demande } = await import('../scripts/acp/protocole.mjs');
  const writing = { model: 'rapide', effort: 'low' };
  const msg = { text: 'proposition', images: [], writing };
  expect(demande({ ...msg, agent: 'codex-write' })).toMatchObject({ agent: 'codex', modeTexte: true, writing });
  expect(demande({ agent: 'codex-write', check: true, writing })).toMatchObject({ agent: 'codex', check: true, writing });
  expect(() => demande({ ...msg, agent: 'codex' })).toThrow();
});

test('le compteur le plus bas limite les images, sans perdre une image reçue à épuisement du quota', async () => {
  const { limiteImages } = await import('../scripts/acp/gardes.mjs');
  expect(limiteImages({ utilisation: [89, 15] })).toBe(2);
  expect(limiteImages({ utilisation: [30, 90] })).toBe(1);
  expect(() => limiteImages({ utilisation: [99] }, true)).toThrow(/Quota faible/);
  for (const utilisation of [[100], [], [NaN], undefined]) expect(limiteImages({ utilisation })).toBe(0);
});

test('un brouillon reste du texte Claude et refuse une seule limite trop basse avant tout envoi', async () => {
  const { demande } = await import('../scripts/acp/protocole.mjs');
  const { verifierBrouillon, margeBrouillon } = await import('../scripts/acp/gardes.mjs');
  expect(demande({ agent: 'claude-brouillon', text: 'film', images: [] })).toMatchObject({ agent: 'claude', modeTexte: true });
  const ok = { abonnement: 'Claude', supplement: 'unavailable', utilisation: [89, 20] };
  expect(margeBrouillon(ok)).toBe(true);
  for (const risque of [undefined, { ...ok, utilisation: [5, 90] }, { ...ok, supplement: 'available' }, { ...ok, utilisation: [] }]) {
    expect(() => verifierBrouillon(risque)).toThrow(/Quota Claude/);
    expect(margeBrouillon(risque)).toBe(false);
  }
});
