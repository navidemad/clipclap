// Seedance se paie en crédits chez Dreamina, Happy Wan en dollars chez Higgsfield : rien ne doit passer de l'un à l'autre.
import { mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { fixture } from './load';

const records = new Map();
const copy = (value) => (value instanceof Blob ? value : structuredClone(value));
vi.mock('../src/lib/db', () => ({
  deleteProject: vi.fn(),
  projectNameKey: (key) => `__name:${key}`,
  get: vi.fn(async (s, k) => copy(records.get(s + k))),
  put: vi.fn(async (s, k, v) => void records.set(s + k, copy(v))),
  commit: vi.fn(async (writes) => {
    for (const [s, k, v] of writes) records.set(s + k, copy(v));
  }),
  keys: vi.fn(async () => []),
  attendreEcritures: vi.fn(async () => {}),
}));
vi.mock('../src/lib/acp', () => ({ acp: vi.fn() }));
vi.mock('../src/lib/acpMedia', () => ({ codex: vi.fn(), grok: vi.fn() }));
vi.mock('../src/lib/frames', () => ({ continuityFrame: vi.fn(async () => 'data:image/jpeg;base64,cmFjY29yZA==') }));
vi.mock('../src/lib/media', () => ({ validateMedia: vi.fn(async () => 6), mediaResponse: vi.fn(async () => new Blob(['grok'])) }));

const { grok } = await import('../src/lib/acpMedia');
const { besoinsDuFilm, compteAbsent, etatCompte, verdict } = await import('../src/lib/accounts');
const { bilanFilm, coutFilm, coutsAChercher, lireBilan } = await import('../src/lib/bilan');
const { default: ConfirmationMagi } = await import('../src/components/ConfirmationMagi.svelte');
const { default: SettingsAccounts } = await import('../src/components/SettingsAccounts.svelte');
const { correspond, demandePayante, empreinte } = await import('../src/lib/demandeMedia');
const { prixEnviron } = await import('../src/lib/estimation');
const { activity } = await import('../src/lib/feedback.svelte');
const { production: p } = await import('../src/lib/production.svelte');
const { remedies } = await import('../src/lib/refs');
const { settings } = await import('../src/lib/settings.svelte');

const net = (texte) => texte.replace(/\s/g, ' ');
const prix = (credits) => ({ moteur: 'seedance', definition: '720p', credits });
const mp4 = { etat: 'prete', video: new Uint8Array([1, 2, 3]) };
let dreamina, higgsfield, avant;
beforeEach(async () => {
  records.clear();
  grok.mockReset();
  avant = { dreamina: window.studio.dreamina, higgsfield: window.studio.higgsfield };
  dreamina = {
    estimer: vi.fn(async (secondes) => ({ credits: secondes * 37 })),
    compte: vi.fn(async () => ({ credits: 5000 })),
    connecter: vi.fn(async () => ({ credits: 5000 })),
    oublier: vi.fn(async () => {}),
    creer: vi.fn(async (d) => ({ etat: 'acceptee', credits: d.prix })),
    suivre: vi.fn(async () => mp4),
    lacher: vi.fn(async () => {}),
  };
  higgsfield = { estimer: vi.fn(), creer: vi.fn(), suivre: vi.fn(), couts: vi.fn(async () => []) };
  Object.assign(window.studio, { dreamina, higgsfield });
  settings.moteurVideo = 'seedance';
  settings.definitionWan = '720p';
  p.aConfirmer = undefined;
  await p.importText(fixture('conforme'));
  for (const j of p.jobs.filter((x) => x.kind === 'image')) {
    records.set(`media${p.full(j.out)}`, new Blob([j.out], { type: 'image/png' }));
    p.ready[j.out] = true;
    p.state.jobs[j.id] = { st: 'done', at: 1 };
  }
  p.state.imagesApproved = true;
  for (const n of [1, 2, 3]) await p.modifierMagi(n, `Prompt ${n} @Image1`);
  p.saveFile = async () => {};
});
afterEach(() => {
  Object.assign(window.studio, avant);
  settings.moteurVideo = 'grok';
  p.aConfirmer = undefined;
  vi.restoreAllMocks();
});
const etat = (id) => p.st(p.jobs.find((j) => j.id === id));

test('rien ne part chez Dreamina sans prix confirmé, puis les scènes partent une à une avec leur plafond en crédits', async () => {
  await p.runStep(3);
  expect(p.aConfirmer).toMatchObject({ moteur: 'seedance', definition: '720p' });
  expect(dreamina.creer).not.toHaveBeenCalled();
  let enCours = 0;
  dreamina.creer.mockImplementation(async (d) => {
    // Le premier essai de ce service reste en série : une scène ratée ne doit pas en avoir déjà fait payer trois autres.
    expect(++enCours).toBe(1);
    return { etat: 'acceptee', credits: d.prix };
  });
  dreamina.suivre.mockImplementation(async () => {
    enCours--;
    return mp4;
  });
  await p.aConfirmer.lancer(prix({ 'vid:1': 222, 'vid:2': 222, 'vid:3': 370 }));
  expect(dreamina.creer.mock.calls.map(([d]) => [d.modele, d.definition, d.prompt, d.prix])).toEqual([
    ['seedance', '720p', 'Prompt 1 @Image1', 222],
    ['seedance', '720p', 'Prompt 2 @Image1', 222],
    ['seedance', '720p', 'Prompt 3 @Image1', 370],
  ]);
  expect(higgsfield.creer).not.toHaveBeenCalled();
  expect(grok).not.toHaveBeenCalled();
  expect(p.origine(p.producer('video:1'))).toBe('Seedance');
  expect(p.state.bilan.demandes.map((d) => [d.moteur, d.credits, d.usd])).toEqual([
    ['seedance', 222, undefined],
    ['seedance', 222, undefined],
    ['seedance', 370, undefined],
  ]);
  expect(net(coutFilm(p.state.bilan))).toBe('814 crédits au plus');
});

test('un prix en dollars ne lance jamais une vidéo en crédits, ni l’inverse', async () => {
  await p.runOne('vid:1', { moteur: 'seedance', definition: '720p', usd: { 'vid:1': 0.6 } });
  await p.runOne('vid:1', { moteur: 'wan', definition: '720p', credits: { 'vid:1': 222 } });
  expect(dreamina.creer).not.toHaveBeenCalled();
  expect(higgsfield.creer).not.toHaveBeenCalled();
  // Un devis de zéro crédit existe pendant une offre de Dreamina.
  await p.runOne('vid:1', prix({ 'vid:1': 0 }));
  expect(dreamina.creer).toHaveBeenCalledOnce();
});

test('une vidéo ratée garde sa dépense au bilan, car Dreamina ne dit pas s’il a rendu les crédits', async () => {
  dreamina.suivre.mockResolvedValueOnce({ etat: 'echec', payee: 'inconnu', message: 'Ratée', code: 'panne' });
  await p.runOne('vid:1', prix({ 'vid:1': 222 }));
  // La scène peut repartir : il n’y a plus rien à récupérer.
  expect(etat('vid:1')).toMatchObject({ st: 'err', err: 'Ratée' });
  expect(etat('vid:1').pendingResult).toBeUndefined();
  expect(p.state.bilan.demandes.map((d) => d.credits)).toEqual([222]);
  // Une demande refusée avant l’envoi n’a rien coûté.
  dreamina.creer.mockResolvedValueOnce({ etat: 'refusee', message: 'Refusée', code: 'quota' });
  await p.runOne('vid:1', prix({ 'vid:1': 222 }));
  expect(p.state.bilan.demandes).toHaveLength(1);
});

test.each([
  ['garde', { payee: 'inconnu' }, 222],
  ['efface', {}, 0],
])('retrouver un échec %s la dépense selon ce que Dreamina en dit', async (_, suite, credits) => {
  dreamina.suivre.mockResolvedValueOnce({ etat: 'attente', message: 'Encore', code: 'panne' });
  await p.runOne('vid:1', prix({ 'vid:1': 222 }));
  expect(etat('vid:1')).toMatchObject({ pendingResult: true, request: { moteur: 'seedance' } });
  dreamina.suivre.mockResolvedValueOnce({ etat: 'echec', message: 'Ratée', code: 'panne', ...suite });
  // Le réglage a changé entre-temps : la demande se cherche là où elle est partie.
  settings.moteurVideo = 'wan';
  await p.collectOne('vid:1');
  expect(higgsfield.suivre).not.toHaveBeenCalled();
  expect(dreamina.creer).toHaveBeenCalledOnce();
  expect(p.state.bilan.demandes.map((d) => d.credits)).toEqual([credits]);
});

test('un compte Dreamina refusé pendant une vidéo n’accuse pas Grok, même après réouverture du film', async () => {
  p.conn.grok = p.conn.seedance = 'unknown';
  dreamina.creer.mockResolvedValueOnce({ etat: 'refusee', message: 'Relie ton compte Dreamina.', code: 'connexion' });
  await p.runOne('vid:1', prix({ 'vid:1': 222 }));
  expect(p.conn).toMatchObject({ grok: 'unknown', seedance: 'bad' });
  p.conn.seedance = 'unknown';
  await p.open(p.pkg.id);
  expect(p.conn).toMatchObject({ grok: 'unknown', seedance: 'bad' });
  expect(remedies('connexion', 'Seedance', false, false, 'Dreamina')[0].label).toBe('Reconnecter Dreamina');
});

test('un compte Dreamina perdu pendant la récupération n’accuse pas Grok non plus', async () => {
  dreamina.suivre.mockResolvedValue({ etat: 'erreur', message: 'Relie ton compte Dreamina.', code: 'connexion' });
  await p.runOne('vid:1', prix({ 'vid:1': 222 }));
  p.conn.grok = 'unknown';
  p.conn.seedance = 'ok';
  p.verifiedAt.seedance = Date.now() - 1000;
  await p.collectOne('vid:1');
  expect(etat('vid:1')).toMatchObject({ pendingResult: true, code: 'connexion' });
  await p.open(p.pkg.id);
  expect(p.conn).toMatchObject({ grok: 'unknown', seedance: 'bad' });
  // La vidéo déjà payée reste à récupérer.
  expect(etat('vid:1')).toMatchObject({ pendingResult: true, request: { moteur: 'seedance' } });
  expect(dreamina.creer).toHaveBeenCalledOnce();
});

test('la reprise reconnaît une demande Seedance à son empreinte exacte, prix en crédits compris', async () => {
  const c = { requestId: 'a', prompt: 'x', files: [{ data: 'data:,a' }], duration: 6, modele: 'seedance', prix: 222 };
  const revision = 'magi:' + (await empreinte(demandePayante({ ...c, definition: '480p' })));
  expect(await correspond(revision, c)).toBe(true);
  expect(await correspond(revision, { ...c, prix: 223 })).toBe(false);
  expect(await correspond(revision, { ...c, modele: 'wan' })).toBe(false);
});

test('le bilan additionne dollars et crédits sans jamais les convertir, et les garde dans une sauvegarde', () => {
  const b = lireBilan({
    demandes: [
      { sortie: 'mini', reprise: false },
      { sortie: 'video:1', reprise: false, moteur: 'wan', usd: 0.6, reel: 0.3 },
      { sortie: 'video:2', reprise: false, moteur: 'seedance', credits: 1370 },
    ],
  });
  expect(bilanFilm(b)).toMatchObject({ usd: 0.3, credits: 1370, abonnements: true });
  expect(net(coutFilm(b))).toBe('0,30 $US + 1 370 crédits au plus + abonnements');
  // Higgsfield ne connaît pas cette vidéo : la lui demander fausserait son partage du coût réel.
  expect(coutsAChercher(b)).toEqual([]);
  expect(() => lireBilan({ demandes: [{ sortie: 'video:1', reprise: false, moteur: 'seedance', credits: -1 }] })).toThrow(/invalide/);
  expect(net(prixEnviron(10))).toBe('environ 370 crédits');
});

async function confirmer(nombre) {
  const lancer = vi.fn();
  vi.spyOn(p, 'verifierAvantPrix').mockResolvedValue([]);
  const taches = p.jobs.filter((j) => j.kind === 'video').slice(0, nombre);
  p.aConfirmer = { titre: 'Essai', moteur: 'seedance', definition: '720p', taches, lancer };
  const target = document.createElement('div');
  const app = mount(ConfirmationMagi, { target });
  await vi.waitFor(() => expect(target.textContent).toMatch(/Payer|Redemander le prix/));
  await tick();
  const bouton = [...target.querySelectorAll('button')].find((b) => /Payer|Redemander/.test(b.textContent));
  return { lancer, target, bouton, fermer: () => unmount(app) };
}

test('avant de payer, le créateur lit le prix en crédits, le destinataire et ce que Dreamina ne garantit pas', async () => {
  const { lancer, target, bouton, fermer } = await confirmer(1);
  expect(net(bouton.textContent)).toContain('Payer 222 crédits et générer');
  expect(target.textContent).toMatch(/1 vidéo Seedance · 6 s · 720p/);
  expect(target.textContent).toContain('partent chez Dreamina');
  expect(target.textContent).toContain('Dreamina ne dit pas s’il rend les crédits d’une vidéo en échec');
  expect(target.textContent).not.toMatch(/Higgsfield|Vidéos à la fois|Il te reste/);
  bouton.click();
  expect(lancer).toHaveBeenCalledExactlyOnceWith(prix({ 'vid:1': 222 }));
  await fermer();
});

test('un solde trop bas se dit avant de lancer le lot, et un devis refusé ne se paie pas', async () => {
  dreamina.compte.mockResolvedValue({ credits: 300 });
  const lot = await confirmer(3);
  expect(net(lot.target.textContent)).toContain('Il te reste 300 crédits sur Dreamina. Le lot s’arrêtera avant la fin.');
  await lot.fermer();
  dreamina.estimer.mockResolvedValue({ message: 'Ton offre n’ouvre pas Seedance.', code: 'abonnement' });
  const refus = await confirmer(1);
  expect(refus.bouton.textContent).toContain('Redemander le prix');
  expect(refus.target.textContent).toContain('Ton offre n’ouvre pas Seedance.');
  await refus.fermer();
  // Le message part avec la fenêtre. Sans trace, un créateur qui signale la panne n’aurait rien à envoyer.
  expect(activity.entries[0]).toMatchObject({ text: 'Prix Seedance : Ton offre n’ouvre pas Seedance.', error: true });
});

test('une offre Dreamina insuffisante se dit sans demander de reconnecter le compte', () => {
  expect(besoinsDuFilm('claude', 'seedance').map(({ site }) => site)).toEqual(['claude', 'gpt', 'seedance']);
  const raison = { texte: 'Ton offre Dreamina n’ouvre pas Seedance.', code: 'abonnement' };
  expect(verdict('abonnement')).toBe('bad');
  expect(compteAbsent('bad', raison)).toBe(false);
  expect(etatCompte('seedance', 'bad', raison)).toMatchObject({ label: 'Offre à vérifier', message: raison.texte, geste: 'reessayer' });
  expect(remedies('abonnement', 'Seedance', false, false, 'Dreamina')).toMatchObject([
    { label: 'Voir le compte Dreamina', action: 'help', target: 'account' },
  ]);
});

test('dans Comptes, Dreamina se connecte sans les outils IA, affiche ses crédits, puis se déconnecte', async () => {
  let relie = false;
  dreamina.compte.mockImplementation(async () => (relie ? { credits: 1200 } : { message: 'Relie ton compte.', code: 'connexion' }));
  dreamina.connecter.mockImplementation(async () => {
    relie = true;
    return { credits: 1200 };
  });
  dreamina.oublier.mockImplementation(async () => {
    relie = false;
  });
  const { desktop } = await import('../src/lib/bureau.svelte');
  const disponible = desktop.disponible;
  Object.defineProperty(desktop, 'disponible', { value: true, configurable: true, writable: true });
  p.conn.seedance = 'unknown';
  const target = document.createElement('div');
  const app = mount(SettingsAccounts, { target });
  const carte = () => target.querySelector('#account-seedance').closest('li');
  const cliquer = (texte) => [...carte().querySelectorAll('button')].find((b) => b.textContent.includes(texte)).click();
  try {
    await vi.waitFor(() => expect(carte().textContent).toContain('À connecter'));
    // Ouvrir l’écran ne doit ni télécharger l’outil ni ouvrir le navigateur.
    expect(dreamina.connecter).not.toHaveBeenCalled();
    cliquer('Connecter Dreamina');
    await vi.waitFor(() => expect(net(carte().textContent)).toContain('1 200 crédits sur ton compte Dreamina'));
    cliquer('Déconnecter Dreamina');
    await vi.waitFor(() => expect(carte().textContent).toContain('À connecter'));
    expect(dreamina.oublier).toHaveBeenCalledOnce();
    // Un compte sans Seedance se quitte aussi. « Reconnecter » rendrait le même, sans ouvrir de page.
    dreamina.compte.mockResolvedValue({ message: 'Ton offre n’ouvre pas Seedance.', code: 'abonnement' });
    cliquer('Vérifier Dreamina');
    await vi.waitFor(() => expect(carte().textContent).toContain('Offre à vérifier'));
    expect(carte().textContent).not.toContain('Reconnecter Dreamina');
    cliquer('Déconnecter Dreamina');
    await vi.waitFor(() => expect(dreamina.oublier).toHaveBeenCalledTimes(2));
    dreamina.connecter.mockResolvedValueOnce({ message: 'L’outil de Dreamina n’a pas pu être téléchargé.', code: 'liaison' });
    await desktop.connecter('seedance');
    expect(activity.entries[0]).toMatchObject({
      text: 'Connexion Dreamina : L’outil de Dreamina n’a pas pu être téléchargé.',
      error: true,
    });
  } finally {
    await unmount(app);
    desktop.disponible = disponible;
  }
});
