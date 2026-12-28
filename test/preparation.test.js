import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const bureau = vi.hoisted(() => ({
  disponible: true,
  prets: true,
  outils: { etat: 'prets' },
  instructions: {},
  attentes: [],
  connecter: vi.fn(),
  relie: vi.fn(),
}));
const acp = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/acp', async (original) => ({ ...(await original()), acp }));
vi.mock('../src/lib/bureau.svelte', () => ({ desktop: bureau }));

const { ErreurService } = await import('../src/lib/erreurs');
const { besoinsDuFilm, commandeGrok, etapesDuFilm, etatCompte, rangementCle, servicesInutiles, verdict } = await import(
  '../src/lib/accounts'
);
const { preparation } = await import('../src/lib/preparation.svelte');
const { activity } = await import('../src/lib/feedback.svelte');
const { production } = await import('../src/lib/production.svelte');
const { DEF, settings } = await import('../src/lib/settings.svelte');
const { dossierDonnees } = await import('../desktop/src/donnees.ts');
const { cheminsOutils } = await import('../desktop/src/outils-recette.ts');
const { preferences } = await import('../src/lib/studioArchive');
const { default: SettingsAccounts } = await import('../src/components/SettingsAccounts.svelte');
const { default: ConfidentialiteGrok } = await import('../src/components/ConfidentialiteGrok.svelte');
const { default: CreateView } = await import('../src/components/CreateView.svelte');

let disque;
const manquants = () => preparation.comptes.map(({ site }) => site);
const inconnus = { gpt: 'unknown', grok: 'unknown', claude: 'unknown', wan: 'unknown', magi: 'unknown' };
/** Rejoue un démarrage : la mémoire repart de zéro, seul le disque reste. */
async function redemarrer() {
  Object.assign(production.conn, inconnus);
  await preparation.charger();
}
beforeEach(async () => {
  disque = {};
  vi.stubGlobal('studio', {
    stockage: {
      lire: async (cle) => (cle in disque ? { [cle]: disque[cle] } : {}),
      ecrire: async (o) => void Object.assign(disque, structuredClone(o)),
    },
  });
  Object.assign(settings, DEF, { writer: 'claude' });
  production.outDir = null;
  Object.assign(bureau, { disponible: true, prets: true, attentes: [] });
  bureau.relie.mockClear();
  acp
    .mockReset()
    .mockRejectedValue(new ErreurService('Claude • Connexion requise • claude. Vérifie le compte et son quota dans Comptes.', 'connexion'));
  await redemarrer();
});
afterEach(() => vi.unstubAllGlobals());

test('seuls les services utiles au film sont exigés : un compte inutile ne doit pas retenir le créateur', () => {
  const sites = (...choix) => besoinsDuFilm(...choix).map((b) => b.site);
  expect(sites('claude', 'grok')).toEqual(['claude', 'gpt', 'grok']);
  // ChatGPT écrit et dessine : un seul compte à relier et à vérifier.
  expect(sites('chatgpt', 'grok')).toEqual(['gpt', 'grok']);
  expect(sites('chatgpt', 'wan')).toEqual(['gpt', 'wan']);
});

test('trois étapes restent affichées même avec un seul compte, et un service qui ne sert pas dit quand il servirait', () => {
  expect(etapesDuFilm('chatgpt', 'wan').map(({ cle, site }) => [cle, site])).toEqual([
    ['ecrire', 'gpt'],
    ['dessiner', 'gpt'],
    ['animer', 'wan'],
  ]);
  const inutiles = (...choix) => servicesInutiles(...choix).map(({ site }) => site);
  // Grok ne se montre que choisi pour animer : sa carte n’apprenait rien à qui paie Happy Wan.
  expect(inutiles('claude', 'wan')).toEqual([]);
  expect(inutiles('chatgpt', 'grok')).toEqual(['claude', 'wan']);
  // « Facultatif » ne disait pas pourquoi : la phrase nomme le moteur choisi.
  expect(servicesInutiles('chatgpt', 'wan')[0].usage).toMatch(/avec ChatGPT, donc Claude ne sert pas/);
});

test('la commande qui ouvre Grok suit le dossier où l’app installe ses outils', () => {
  // `grok login` rend la main sans ouvrir Grok : sans le bon chemin, /privacy reste introuvable.
  const mac = commandeGrok('mac').replaceAll('"', '');
  const attendu = (base, cible, sep) => `${dossierDonnees(base)}/outils/*/${cheminsOutils(cible).grok}`.replaceAll('/', sep);
  expect(mac).toBe(attendu('$HOME/Library/Application Support', 'darwin-arm64', '/'));
  expect(commandeGrok('windows')).toContain(`"${attendu('$env:LOCALAPPDATA', 'win32-x64', '\\')}"`);
});

test('le lieu de la clé Higgsfield est celui du système : annoncer le Trousseau sous Windows ferait chercher pour rien', () => {
  expect(rangementCle('mac')).toContain('Trousseau d’accès');
  expect(rangementCle('windows')).not.toContain('Trousseau');
  expect(rangementCle('windows')).toContain('Windows la protège');
});

test('un compte vérifié le reste au lancement suivant, un compte refusé redevient à relier', async () => {
  expect(manquants()).toEqual(['claude', 'gpt', 'grok']);
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  preparation.retenir(production.conn);
  expect(preparation.bloque).toBe(false);
  await redemarrer();
  expect(preparation.bloque).toBe(false);
  // Grok se déconnecte pendant un film : le prochain démarrage doit le dire avant un nouveau projet.
  production.conn.grok = 'bad';
  preparation.retenir(production.conn);
  await redemarrer();
  expect(manquants()).toEqual(['grok']);
  expect(preparation.bloque).toBe(true);
});

test('les comptes vérifiés ne suivent pas une sauvegarde : sur un autre ordinateur, ils ne sont pas connectés', () => {
  expect(preferences).not.toContain('comptes');
});

test('un dossier restauré sans autorisation bloque l’export : il se règle avant le premier film', () => {
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  production.outDir = { name: 'Mes films', id: '' };
  expect(manquants()).toEqual([]);
  expect(preparation.bloque).toBe(true);
  production.outDir = { name: 'Mes films', id: 'a1' };
  expect(preparation.bloque).toBe(false);
});

test('effacer la clé Higgsfield remet Happy Wan parmi les réglages à compléter', async () => {
  settings.moteurVideo = 'wan';
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', wan: 'ok' });
  preparation.retenir(production.conn);
  preparation.oublier('wan');
  expect(manquants()).toEqual(['wan']);
  await redemarrer();
  expect(manquants()).toEqual(['wan']);
});

// Sans cette reprise, qui utilisait Magi 2 devrait recoller une clé que ClipClap a déjà.
test('une clé vérifiée pour Magi 2 vaut pour Happy Wan', async () => {
  settings.moteurVideo = 'wan';
  disque.comptes = { verifies: ['claude', 'gpt', 'magi'] };
  await redemarrer();
  expect(manquants()).toEqual([]);
  preparation.oublier('wan');
  await redemarrer();
  expect(manquants()).toEqual(['wan']);
});

const SUITE = '. Vérifie le compte et son quota dans Comptes.';
test.each([
  ['gpt', 'connexion', `ChatGPT (Codex) • Connexion requise • codex${SUITE}`, 'À connecter', 'connecter'],
  ['claude', 'connexion', `Claude • claude • compte ACP incertain${SUITE}`, 'À connecter', 'connecter'],
  ['grok', 'connexion', 'Grok Build • Abonnement Grok non confirmé. Reconnecte Grok avec l’installateur.', 'À connecter', 'connecter'],
  ['claude', 'quota', `Claude • claude • quota inclus indisponible jusqu’au 24/12/2026 18:00:00${SUITE}`, 'Limite atteinte', 'reessayer'],
  ['claude', 'frais', `Claude • claude • dépassement payant possible ou inconnu${SUITE}`, 'À régler', 'reessayer'],
  // Une coupure Internet ou une liaison lente : reconnecter le compte ferait perdre du temps pour rien.
  [
    'claude',
    'liaison',
    'Claude • Écriture indisponible. Vérifie le compte dans Comptes, puis réessaie.',
    'Vérification impossible',
    'reessayer',
  ],
  ['grok', 'liaison', 'Liaison Grok indisponible. Connecte Grok Build dans Comptes.', 'Vérification impossible', 'reessayer'],
  ['gpt', 'liaison', 'ChatGPT (Codex) ne répond plus. Vérifie la liaison dans Comptes.', 'Vérification impossible', 'reessayer'],
  ['wan', 'panne', 'Higgsfield ne répond pas. Vérifie ta connexion Internet, puis réessaie.', 'Vérification impossible', 'reessayer'],
  ['wan', 'cle_absente', 'Ajoute ta clé Higgsfield dans Comptes.', 'Clé à ajouter', 'cle'],
  ['wan', 'cle', 'Higgsfield refuse cette clé. Vérifie-la dans la console Higgsfield, puis colle-la en entier.', 'Clé à vérifier', 'cle'],
])('un échec propose la bonne réparation : %s, %s, %s', (site, code, texte, label, geste) => {
  expect(etatCompte(site, verdict(code), { texte, code })).toMatchObject({ label, geste });
});

test('une limite atteinte dit quand revenir, et un compte prêt ne demande aucun geste', () => {
  const texte = `Claude • claude • quota inclus indisponible jusqu’au 24/12/2026 18:00:00${SUITE}`;
  expect(etatCompte('claude', 'limite', { texte, code: 'quota' }).message).toContain('jusqu’au 24/12/2026 18:00');
  expect(etatCompte('claude', 'ok').geste).toBeUndefined();
  // Grok inutile avec Happy Wan : son absence n’est pas un problème à signaler en rouge.
  expect(etatCompte('grok', 'bad', undefined, true)).toMatchObject({ status: 'pending', label: 'Non connecté' });
  expect(etatCompte('grok', 'panne', undefined, true)).toMatchObject({ status: 'pending', label: 'Non vérifié', message: '' });
});

// Les étapes de confidentialité sont repliées sous ce message : une coupure ne doit pas y envoyer le créateur.
test('une vérification impossible de Grok écarte la confidentialité, sans en parler aux autres services', () => {
  expect(etatCompte('grok', 'panne').message).toMatch(/connexion Internet, pas un réglage de confidentialité/);
  expect(etatCompte('claude', 'panne').message).toMatch(/connexion Internet/);
  expect(etatCompte('claude', 'panne').message).not.toMatch(/confidentialité/);
});

// Rien ne disait que ce choix, fait dans Comptes, change aussi les prochains films.
test('un choix de service dit ce qu’il change, une étape sans choix ne dit rien', () => {
  expect(etapesDuFilm('claude', 'wan').map(({ portee }) => portee)).toEqual([
    'Utilisé pour tes prochains textes',
    undefined,
    'Utilisé pour tes prochaines vidéos',
  ]);
});

test('Grok annonce qu’il peut garder les textes et les images avant la première étape', () => {
  expect(etapesDuFilm('claude', 'grok')[2].usage).toMatch(/s’en servir pour s’entraîner/);
  expect(etapesDuFilm('claude', 'wan')[2].usage).not.toMatch(/s’entraîner/);
  const target = document.createElement('div');
  const app = mount(ConfidentialiteGrok, { target });
  flushSync();
  expect(target.textContent.indexOf('s’en servir pour s’entraîner')).toBeGreaterThan(-1);
  expect(target.textContent.indexOf('s’en servir pour s’entraîner')).toBeLessThan(target.textContent.indexOf('Ouvre '));
  unmount(app);
});

test('une coupure Internet ne fait pas repasser par la préparation un compte déjà vérifié', async () => {
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  preparation.retenir(production.conn);
  await redemarrer();
  acp.mockRejectedValue(new ErreurService('Claude ne répond plus. Vérifie la liaison dans Comptes.', 'liaison'));
  await production.verifierSeul(['claude', 'gpt', 'grok']);
  preparation.retenir(production.conn);
  expect(production.conn.claude).toBe('panne');
  expect(preparation.bloque).toBe(false);
  await redemarrer();
  expect(preparation.bloque).toBe(false);
});

test('un réglage à revoir ne redemande pas la préparation : seul un compte absent la remet en cause', async () => {
  Object.assign(production.conn, { claude: 'ok', gpt: 'ok', grok: 'ok' });
  preparation.retenir(production.conn);
  const refuser = async (code) => {
    acp.mockRejectedValue(new ErreurService('Refus de Grok', code));
    await production.checkConnections('grok');
    preparation.retenir(production.conn);
  };
  await refuser('confidentialite');
  expect(production.conn.grok).toBe('bad');
  expect(preparation.bloque).toBe(false);
  // Le problème reste signalé dans le rail.
  expect(preparation.aRegler.map(({ site }) => site)).toEqual(['grok']);
  await refuser('connexion');
  expect(preparation.bloque).toBe(true);
});

test('sans clé Higgsfield, la carte propose de l’ajouter. Une panne du pont garde sa cause, sans préfixe technique', async () => {
  const estimer = vi.fn(async () => ({ message: 'Ajoute ta clé Higgsfield dans Comptes.', code: 'cle_absente' }));
  window.studio.higgsfield = { estimer };
  await production.verifierSeul(['wan']);
  expect(etatCompte('wan', production.conn.wan, production.raisons.wan)).toMatchObject({ label: 'Clé à ajouter', message: '' });
  estimer.mockRejectedValue(new Error("Error invoking remote method 'studio:higgsfield:estimer': Error: Appel refusé"));
  await production.verifierSeul(['wan']);
  expect(etatCompte('wan', production.conn.wan, production.raisons.wan)).toMatchObject({ geste: 'reessayer', message: 'Appel refusé' });
});

test('un contrôle sans clic n’écrit rien au journal : un ordinateur neuf doit pouvoir restaurer une sauvegarde', async () => {
  activity.entries = [];
  await production.verifierSeul(['claude']);
  expect(production.conn.claude).toBe('bad');
  expect(activity.entries).toEqual([]);
  // « Réessayer » garde la cause exacte pour le dépannage.
  await production.checkConnections('claude');
  expect(activity.entries).toHaveLength(1);
});

test('ouvrir deux fois l’écran ne refait pas un contrôle réussi, mais reprend un échec', async () => {
  acp.mockImplementation(async (agent) => {
    if (agent === 'grok') throw new ErreurService('Connexion requise', 'connexion');
    return {};
  });
  await production.verifierSeul(['claude', 'grok']);
  await production.verifierSeul(['claude', 'grok']);
  expect(acp.mock.calls.map(([agent]) => agent)).toEqual(['claude', 'grok', 'grok']);
  expect(acp.mock.calls.every(([, action]) => action.check === true)).toBe(true);
});

test('un compte pas encore vérifié ne s’affiche pas comme un problème, un compte refusé si', async () => {
  expect(preparation.comptes).toHaveLength(3);
  expect(preparation.aRegler).toEqual([]);
  production.conn.claude = 'bad';
  // Une coupure Internet ne se règle pas dans Comptes.
  production.conn.gpt = 'panne';
  expect(preparation.aRegler.map(({ site }) => site)).toEqual(['claude']);
});

test('revenir de la fenêtre de connexion vérifie ce compte, et lui seul', async () => {
  await preparation.auRetour();
  expect(acp).not.toHaveBeenCalled();
  bureau.attentes = ['codex'];
  await preparation.auRetour();
  // La connexion n’est pas finie : le prochain retour vérifiera encore.
  expect(bureau.relie).not.toHaveBeenCalled();
  acp.mockResolvedValue({});
  await preparation.auRetour();
  expect(acp.mock.calls.map(([agent]) => agent)).toEqual(['codex-text', 'codex-text']);
  expect(bureau.relie).toHaveBeenCalledWith('codex');
});

test('un compte relié mais à sa limite n’est plus vérifié à chaque retour, sauf si on le reconnecte pour en changer', async () => {
  const limite = new ErreurService(`Claude • claude • quota inclus indisponible jusqu’au 24/12/2026 18:00:00${SUITE}`, 'quota');
  acp.mockRejectedValue(limite);
  bureau.attentes = ['claude'];
  await preparation.auRetour();
  expect(production.conn.claude).toBe('limite');
  // Sinon « Termine la connexion » reste affiché, alors qu’il n’y a plus qu’à attendre le renouvellement.
  expect(bureau.relie).toHaveBeenCalledWith('claude');
  bureau.relie.mockClear();
  // Même limite au premier retour : l’ancien compte est encore là, la nouvelle connexion n’est pas finie.
  await preparation.auRetour();
  expect(bureau.relie).not.toHaveBeenCalled();
  acp.mockResolvedValue({});
  await preparation.auRetour();
  expect(bureau.relie).toHaveBeenCalledWith('claude');
});

test('hors de l’app de bureau, rien ne peut être relié : l’accueil ne le demande pas', () => {
  bureau.disponible = false;
  expect(preparation.bloque).toBe(false);
});

test('des comptes déjà connectés se vérifient sans clic et laissent la place au point de départ', async () => {
  acp.mockResolvedValue({});
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  try {
    await vi.waitFor(() => expect(target.querySelector('#departs')).toBeTruthy());
    expect(acp).toHaveBeenCalledTimes(3);
    await vi.waitFor(() => expect(document.activeElement).toBe(target.querySelector('#departs button')));
  } finally {
    await unmount(app);
    target.remove();
  }
});

const monter = () => {
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(CreateView, { target, props: { ondone: vi.fn() } });
  return {
    target,
    button: (texte) => [...target.querySelectorAll('button')].find((b) => b.textContent.trim() === texte),
    fermer: async () => {
      await unmount(app);
      target.remove();
    },
  };
};

test('la préparation est un passage obligé : ni report ni import, même si une ancienne version l’avait reportée', async () => {
  disque.comptes = { verifies: [], plusTard: true };
  await redemarrer();
  const { target, button, fermer } = monter();
  try {
    await tick();
    expect(target.querySelector('#tPreparation')).toBeTruthy();
    expect(target.querySelector('#departs')).toBeNull();
    expect(button('Continuer sans tout connecter')).toBeUndefined();
    expect(button('Importer un film ou un scénario IA')).toBeUndefined();
    expect([...target.querySelectorAll('ul[aria-label="Comptes nécessaires"] > li h3')].map((h) => h.textContent)).toEqual([
      'Écrire',
      'Dessiner',
      'Animer',
    ]);
  } finally {
    await fermer();
  }
});

test('changer de service se fait dans la carte, et ChatGPT ne se connecte qu’une fois pour écrire et dessiner', async () => {
  const { target, button, fermer } = monter();
  const cartes = () => [...target.querySelectorAll('ul[aria-label="Comptes nécessaires"] > li')];
  const connexions = () => [...target.querySelectorAll('button')].map((b) => b.textContent.trim()).filter((t) => t.startsWith('Connecter'));
  try {
    await vi.waitFor(() => expect(connexions()).toEqual(['Connecter Claude', 'Connecter ChatGPT', 'Connecter Grok']));
    button('ChatGPT').click();
    await vi.waitFor(() => expect(connexions()).toEqual(['Connecter ChatGPT', 'Connecter Grok']));
    expect(settings.writer).toBe('chatgpt');
    expect(cartes()[1].textContent).toContain('Le même compte ChatGPT que pour écrire');
    button('Happy Wan').click();
    await vi.waitFor(() => expect(connexions()).toEqual(['Connecter ChatGPT']));
    expect(settings.moteurVideo).toBe('wan');
  } finally {
    await fermer();
  }
});

test('Grok bloqué par sa confidentialité ouvre d’office les étapes à suivre', async () => {
  acp.mockImplementation(async (agent) => {
    if (agent === 'grok') throw new ErreurService('Le mode confidentialité de Grok Build bloque la vidéo.', 'confidentialite');
    return {};
  });
  const { target, fermer } = monter();
  try {
    await vi.waitFor(() => expect(target.querySelector('#tGrok').closest('details').open).toBe(true));
    expect(target.querySelector('#tGrok').closest('details').textContent).toContain('/privacy');
  } finally {
    await fermer();
  }
});

test('dans Comptes, Grok n’apparaît que choisi pour animer, et son compte déjà relié est gardé entre-temps', async () => {
  settings.moteurVideo = 'grok';
  acp.mockResolvedValue({});
  const target = document.createElement('div');
  document.body.append(target);
  const app = mount(SettingsAccounts, { target });
  const carteGrok = () => target.querySelector('#account-grok');
  const choisir = (nom) => [...target.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent === nom).click();
  try {
    await vi.waitFor(() => expect(production.conn.grok).toBe('ok'));
    preparation.retenir(production.conn);
    choisir('Happy Wan');
    await vi.waitFor(() => expect(carteGrok()).toBeNull());
    preparation.retenir(production.conn);
    // Une ancienne vidéo Grok peut renvoyer ici : l’écran dit comment retrouver sa carte.
    expect(target.textContent).toContain('Pour relier ou régler Grok ou Seedance, choisis-le dans « Animer »');
    expect(disque.comptes.verifies).toContain('grok');
    await redemarrer();
    choisir('Grok');
    await vi.waitFor(() => expect(carteGrok()).toBeTruthy());
    expect(preparation.pret('grok')).toBe(true);
    // Un compte perdu se relie à nouveau depuis la même carte.
    delete production.raisons.grok;
    production.conn.grok = 'bad';
    const boutons = () => [...carteGrok().closest('li').querySelectorAll('button')].map((b) => b.textContent.trim());
    await vi.waitFor(() => expect(boutons()).toContain('Connecter Grok'));
  } finally {
    await unmount(app);
    target.remove();
  }
});

test('les étapes de confidentialité suivent l’ordinateur choisi, et Windows dit qu’elles n’y ont pas été essayées', async () => {
  const target = document.createElement('div');
  const app = mount(ConfidentialiteGrok, { target });
  const onglet = (nom) => [...target.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent === nom);
  try {
    onglet('Windows').click();
    await tick();
    expect(target.textContent).toContain('Windows PowerShell');
    expect(target.querySelector('code').textContent).toBe(commandeGrok('windows'));
    expect(target.textContent).toContain('pas encore été essayées sur un PC Windows');
    onglet('Mac').click();
    await tick();
    expect(target.textContent).toContain('Spotlight (⌘ + Espace)');
    expect(target.querySelector('code').textContent).toBe(commandeGrok('mac'));
    expect(target.textContent).not.toContain('pas encore été essayées');
  } finally {
    await unmount(app);
  }
});
