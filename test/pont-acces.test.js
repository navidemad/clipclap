// @vitest-environment node
// Chaque page n'atteint que les canaux que son preload lui donne. Le vrai preload, le vrai pont et la vraie production
// tournent ici avec un Electron simulé : une faute de nom ou un droit en trop se voit sans ouvrir l'app.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const gestionnaires = new Map();
const recus = new Map();
let appels, exposes;
// L'adresse du paquet du bureau : le nom seul ne se résout pas depuis test/, et le vrai module resterait chargé.
vi.mock('../desktop/node_modules/electron', () => ({
  ipcMain: { handle: (canal, f) => gestionnaires.set(canal, f) },
  ipcRenderer: {
    on: (canal, f) => recus.set(canal, f),
    off: () => {},
    invoke: async (canal, ...args) => void appels.push([canal.replace('studio:', ''), args]),
  },
  contextBridge: { exposeInMainWorld: (nom, api) => (exposes[nom] = api) },
  dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
  Notification: { isSupported: () => false },
  safeStorage: {},
  shell: { showItemInFolder: () => {} },
  WebContentsView: class {
    webContents = contenu('atelier.html');
  },
}));

function contenu(page) {
  const wc = { mainFrame: { url: `studio://app/${page}` }, detruit: false, isDestroyed: () => wc.detruit };
  for (const nom of ['once', 'on', 'removeListener', 'send', 'setWindowOpenHandler', 'close']) wc[nom] = () => {};
  wc.loadURL = async () => {};
  return wc;
}
const venuDe = (wc) => ({ sender: wc, senderFrame: wc.mainFrame });
/** Service sans effet : toute méthode répond une promesse vide. */
const service = (autres = {}) => new Proxy(autres, { get: (o, nom) => (nom in o ? o[nom] : async () => {}) });

let atelier, studio, production;
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  const { Atelier } = await import('../desktop/src/moteur/atelier.ts');
  const { brancherPont } = await import('../desktop/src/pont.ts');
  // Le film et son état : assez pour que la production ouvre sa page.
  const payees = [
    { id: 'wan', tache: 'vid:1' },
    { id: 'seedance', tache: 'vid:1' },
  ];
  const moteur = service({ projets: async ({ nom }) => (nom === 'lire' ? '{}' : nom === 'videosPayantes' ? payees : undefined) });
  atelier = new Atelier(moteur, 'preload.cjs', () => {});
  await atelier.lancer({ projet: 'film', revision: await atelier.revision('film'), action: { etape: 1 } });
  production = await vi.waitFor(() => {
    const wc = atelier.file[0].vue?.webContents;
    if (!wc) throw new Error('Page de production absente');
    return wc;
  });
  studio = contenu('studio.html');
  const noms = ['generations', 'montages', 'bureau', 'ouvertures', 'transcription', 'stockage', 'telechargements', 'dossiers', 'partage'];
  brancherPont({
    ...Object.fromEntries([...noms, 'liaisons', 'outils', 'miseAJour', 'compteTikTok'].map((nom) => [nom, service()])),
    higgsfield: service({ couts: async (_lignes, payees) => payees() }),
    dreamina: service({ connait: (id) => id === 'seedance' }),
    journalDreamina: async () => [],
    moteur,
    atelier,
    fenetre: () => ({ webContents: studio, isDestroyed: () => false }),
    version: '1.0.0',
    connecter: async () => {},
  });
});
afterEach(() => {
  atelier.fermer();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
  gestionnaires.clear();
  recus.clear();
});

/** Une page n'est refusée que par ce message. Toute autre erreur vient des arguments, donc après l'autorisation. */
async function refuse(canal, event) {
  try {
    await gestionnaires.get(`studio:${canal}`)(event, []);
  } catch (e) {
    return e.message === 'Appel refusé';
  }
  return false;
}
async function canauxAcceptes(event) {
  const acceptes = [];
  for (const canal of [...gestionnaires.keys()].map((nom) => nom.replace('studio:', ''))) {
    if (!(await refuse(canal, event))) acceptes.push(canal);
  }
  return acceptes.sort();
}

async function charger(page) {
  appels = [];
  exposes = {};
  vi.stubGlobal('location', { href: `studio://app/${page}` });
  process.isMainFrame = true;
  try {
    await import('../desktop/src/preload.ts');
  } finally {
    delete process.isMainFrame;
  }
}
/** Fonctions données à la page, avec leur chemin : `radar.lire`, `version`… */
function methodes() {
  const liste = [];
  const parcourir = (api, chemin) => {
    for (const [nom, f] of Object.entries(api)) {
      if (typeof f === 'function') liste.push([[...chemin, nom], f]);
      else if (typeof f === 'object') parcourir(f, [...chemin, nom]);
    }
  };
  parcourir(exposes.studio, []);
  parcourir(exposes.atelier ?? {}, ['atelier']);
  return liste;
}
/** Canaux atteints en appelant une fois chaque fonction que le preload donne à cette page. */
async function canauxDonnes(page) {
  await charger(page);
  const arrets = methodes().map(([, f]) =>
    f(
      () => {},
      () => {},
    ),
  );
  // Seule la fermeture de l'app fait répondre la page sur ce canal.
  if (exposes.studio.fermeture) recus.get('studio:fermeture')();
  // La liaison ouvre son port, envoie la demande, puis le ferme quand la page arrête d'écouter.
  await new Promise(setImmediate);
  for (const arreter of arrets) if (typeof arreter === 'function') arreter();
  return appels.map(([canal]) => canal).sort();
}

test.each([
  ['magi', 2, 0.48],
  ['wan', 4, 0.48], // Une seule scène chiffrée.
  ['wan', 5, 0.48],
  ['wan', '3', 0.48],
  ['wan', 3, Infinity],
])('le bureau refuse un accord de paiement invalide avant la mise en file (%s, %s vidéos, %s $)', async (moteur, simultanees, usd) => {
  await expect(
    atelier.lancer({
      projet: 'autre',
      revision: await atelier.revision('autre'),
      action: { etape: 3 },
      prix: { moteur, definition: '720p', usd: { 'vid:1': usd }, simultanees },
    }),
  ).rejects.toThrow('Prix non confirmé');
  expect(atelier.occupe('autre')).toBe(false);
});

test.each([
  ['magi', { etape: 3 }],
  ['wan', { etape: 2 }],
  ['wan', { tache: 'vid:1', recuperer: false }],
])('quatre prix ne permettent jamais quatre envois hors du lot vidéo Happy Wan (%s, %j)', async (moteur, action) => {
  const usd = { 'vid:1': 0.8, 'vid:2': 0.8, 'vid:3': 0.8, 'vid:4': 0.48 };
  await expect(
    atelier.lancer({
      projet: 'autre',
      revision: await atelier.revision('autre'),
      action,
      prix: { moteur, definition: '720p', usd, simultanees: 4 },
    }),
  ).rejects.toThrow('Prix non confirmé');
  expect(atelier.occupe('autre')).toBe(false);
});

test.each([
  ['magi', { etape: 3 }, { 'vid:1': 'a'.repeat(64) }],
  ['wan', { etape: 3 }, { 'vid:2': 'a'.repeat(64) }],
  ['wan', { etape: 3 }, { 'vid:1': true }],
  ['wan', { tache: 'vid:1', recuperer: false }, { 'vid:1': 'a'.repeat(64) }],
])('un accord de décor ne vaut que pour la scène chiffrée dans un lot Happy Wan (%s, %j, %j)', async (moteur, action, decors) => {
  await expect(
    atelier.lancer({
      projet: 'autre',
      revision: await atelier.revision('autre'),
      action,
      prix: { moteur, definition: '720p', usd: { 'vid:1': 0.48 }, decors },
    }),
  ).rejects.toThrow('Prix non confirmé');
  expect(atelier.occupe('autre')).toBe(false);
});

test('la fenêtre atteint tout ce que son preload expose, et rien d’autre : ni vidéo payante, ni rôle de la production', async () => {
  const acceptes = await canauxAcceptes(venuDe(studio));
  expect(acceptes).toEqual(await canauxDonnes('studio.html'));
  // Une injection dans la page ne doit pas pouvoir payer une vidéo sans l'accord affiché par l'app.
  const payants = ['higgsfield', 'dreamina'].flatMap((s) => [`${s}:creer`, `${s}:suivre`, `${s}:lacher`]);
  for (const canal of [...payants, 'atelier:debut']) {
    expect(acceptes).not.toContain(canal);
  }
});

test('la page de production n’obtient que les canaux de son travail, pas les réglages, les comptes ni la suppression des films', async () => {
  // Une vraie fin retirerait ses droits à la page avant les canaux suivants.
  vi.spyOn(atelier, 'fin').mockReturnValue();
  const acceptes = await canauxAcceptes(venuDe(production));
  expect(acceptes).toEqual(await canauxDonnes('atelier.html'));
  for (const canal of [
    'stockage:ecrire',
    'comptes:connecter',
    'projets:supprimer',
    'higgsfield:enregistrer',
    'dreamina:connecter',
    'dreamina:oublier',
    'maj:installer',
  ]) {
    expect(acceptes).not.toContain(canal);
  }
});

test.each(['higgsfield:creer', 'dreamina:creer'])(
  'seule la page de production ouverte par l’app peut payer une vidéo, pas un cadre, une autre page ni une vue fermée (%s)',
  async (canal) => {
    // Cette identité donne le droit de dépenser : chacune de ses conditions compte.
    const cadre = production.mainFrame;
    expect(await refuse(canal, venuDe(production))).toBe(false);
    expect(await refuse(canal, venuDe(contenu('atelier.html')))).toBe(true);
    expect(await refuse(canal, { sender: studio, senderFrame: cadre })).toBe(true);
    expect(await refuse(canal, { sender: production, senderFrame: { ...cadre } })).toBe(true);
    production.mainFrame = { url: 'studio://app/studio.html' };
    expect(await refuse(canal, venuDe(production))).toBe(true);
    production.mainFrame = cadre;
    production.detruit = true;
    expect(await refuse(canal, venuDe(production))).toBe(true);
  },
);

test.each(['studio.html', 'atelier.html'])('dans %s, chaque fonction appelle le canal de son nom avec ses arguments', async (page) => {
  // Deux canaux échangés gardent la même liste : une lecture des réglages pourrait alors les effacer.
  await charger(page);
  const groupes = { bureau: '', miseAJour: 'maj:' };
  // Ces fonctions écoutent la coquille ou enchaînent plusieurs appels. La production n'affiche pas de notification.
  const autres = /^(\w+\.ecouter|fermeture\.preparer|liaison\.demander|atelier\.interruption)$/;
  const [a, b] = [{ premier: 1 }, { second: 2 }];
  const lies = methodes().filter(([chemin]) => !autres.test(chemin.join('.')) && !(page === 'atelier.html' && chemin[0] === 'notifier'));
  expect(lies.length).toBeGreaterThan(15);
  for (const [chemin, f] of lies) {
    const [groupe, nom] = chemin;
    appels = [];
    await f(a, b);
    expect(appels, chemin.join('.')).toEqual([[nom ? (groupes[groupe] ?? `${groupe}:`) + nom : groupe, [a, b]]]);
  }
});

test.each([
  { etape: 2, anticiper: true },
  { etape: 1, deuxImages: true, anticiper: true },
  { etape: 2, deuxImages: true, anticiper: 1 },
  { etape: 3, deuxImages: true },
  { etape: 1, deuxImages: 2 },
  { tache: 'img:1', recuperer: true, deuxImages: true },
])('le mode deux images ne peut pas autoriser une vidéo, un nombre libre ou une reprise (%j)', async (action) => {
  await expect(atelier.lancer({ projet: 'autre', revision: await atelier.revision('autre'), action })).rejects.toThrow(
    'Lot d’images invalide',
  );
});

test('un lot d’images, même avec Claude, ne peut jamais passer une commande payante', () => {
  atelier.debut();
  const poster = (page) =>
    gestionnaires.get('studio:liaison:poster')(venuDe(page), 'port', { agent: 'claude-brouillon', text: 'film', images: [] });
  expect(() => poster(production)).toThrow('Appel refusé');
  atelier.file[0].ordre.action = { etape: 2, deuxImages: true, anticiper: true };
  expect(() => poster(studio)).toThrow('Appel refusé');
  expect(() => poster(production)).not.toThrow();
  expect(() => gestionnaires.get('studio:higgsfield:creer')(venuDe(production))).toThrow('Prix non confirmé');
  expect(() => gestionnaires.get('studio:dreamina:creer')(venuDe(production))).toThrow('Prix non confirmé');
});

test('un accord en crédits ne paie rien chez Higgsfield, et un accord en dollars rien chez Dreamina', async () => {
  const appeler = (canal) => gestionnaires.get(`studio:${canal}:creer`)(venuDe(production), {});
  atelier.debut();
  for (const [prix, permis, interdit] of [
    [{ moteur: 'seedance', definition: '720p', credits: { 'vid:1': 222 } }, 'dreamina', 'higgsfield'],
    [{ moteur: 'wan', definition: '720p', usd: { 'vid:1': 0.6 } }, 'higgsfield', 'dreamina'],
  ]) {
    Object.assign(atelier.file[0].ordre, { action: { tache: 'vid:1', recuperer: false }, prix });
    expect(() => appeler(interdit)).toThrow('Prix non confirmé');
    expect(() => appeler(permis)).not.toThrow();
  }
});

test.each([
  [{ usd: { 'vid:1': 0.6 } }],
  [{ credits: { 'vid:1': 22.5 } }],
  [{ credits: { 'vid:1': -1 } }],
  [{ credits: { 'vid:1': 222 }, simultanees: 2 }],
  [{ credits: { 'vid:1': 222 }, decors: { 'vid:1': 'a'.repeat(64) } }],
])('un accord Seedance porte des crédits entiers, une vidéo à la fois (%j)', async (accord) => {
  const prix = { moteur: 'seedance', definition: '720p', ...accord };
  await expect(atelier.lancer({ projet: 'autre', revision: await atelier.revision('autre'), action: { etape: 3 }, prix })).rejects.toThrow(
    'Prix non confirmé',
  );
});

test('l’atelier de reprise ne peut ni générer, ni exporter, ni lire un autre résultat', async () => {
  const id = 'ed82aa75-470f-4008-b07c-364054d149db';
  const autre = '63d8f8b5-1321-4efb-96bf-77bb812334aa';
  const reprises = [
    { projet: 'film', tache: 'mini', revision: 'acp:' + 'a'.repeat(64), id },
    { projet: 'film', tache: 'vid:1', revision: 'magi:' + 'b'.repeat(64), id: autre },
  ];
  atelier.fin('fin', false);
  const projets = atelier.moteur.projets;
  atelier.moteur.projets = (o) => (o.nom === 'reprises' ? Promise.resolve(reprises) : projets(o));
  await atelier.reprendre();
  await atelier.reprendre();
  expect(atelier.liste()).toHaveLength(1);
  const appeler = (canal, ...args) => gestionnaires.get('studio:' + canal)(venuDe(atelier.file[0].vue.webContents), ...args);
  expect(appeler('atelier:debut').reprises).toEqual(reprises);
  const poster = (m) => appeler('liaison:poster', 'port', m);
  expect(() => poster({ agent: 'codex', collect: id })).not.toThrow();
  for (const message of [
    { agent: 'codex', text: 'une image', id },
    { agent: 'codex', collect: id, text: 'en plus' },
    { agent: 'codex', collect: autre },
    { agent: 'grok', collect: id },
    { agent: 'claude', check: true },
  ])
    expect(() => poster(message)).toThrow(/refusé/);
  expect(() => appeler('higgsfield:creer', { id: autre })).toThrow();
  expect(() => appeler('higgsfield:suivre', id, 5000)).toThrow();
  expect(() => appeler('higgsfield:suivre', autre, 5000)).not.toThrow();
  expect(() => appeler('telechargements:ouvrir', {})).toThrow();
  atelier.fin('Indisponible', true);
  await new Promise((resolve) => setImmediate(resolve));
  expect(atelier.actif).toBe(false);
});

test('un arrêt volontaire ou une collecte manuelle ne déclenche pas de recherche supplémentaire', async () => {
  const reprendre = vi.spyOn(atelier, 'reprendre');
  atelier.debut();
  atelier.arreter('film', true);
  atelier.fin('Arrêt', true);
  const ordre = { projet: 'film', revision: await atelier.revision('film'), action: { tache: 'mini', recuperer: true } };
  await expect(atelier.lancer({ ...ordre, reprises: [] })).rejects.toThrow('Étape inconnue');
  await atelier.lancer(ordre);
  atelier.debut();
  atelier.fin('Introuvable', true);
  expect(reprendre).not.toHaveBeenCalled();
});

test('le relevé d’Higgsfield ignore les vidéos payées chez Dreamina', async () => {
  // Une scène refaite avec Seedance compterait une vidéo de trop, et le coût réel de la première ne se retrouverait plus.
  const rendu = await gestionnaires.get('studio:higgsfield:couts')(venuDe(studio), ['film', []]);
  expect(rendu).toEqual([{ id: 'wan', tache: 'vid:1' }]);
});
