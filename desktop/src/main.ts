// Coquille Electron de ClipClap : sert la page du studio sous studio://app et lui donne un pont restreint.
// Vite construit les deux pages. Seule la fenêtre principale reçoit le pont.
import { createReadStream, existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  dialog,
  Menu,
  type MenuItemConstructorOptions,
  nativeImage,
  net,
  powerMonitor,
  powerSaveBlocker,
  protocol,
  safeStorage,
  session,
  shell,
  Tray,
} from 'electron';
import contextMenu from 'electron-context-menu';
import log from 'electron-log/main.js';
import { aRelever } from '../../src/lib/compteTikTok.ts';
import { musiqueChoisie } from '../../src/lib/musiques.ts';
import type { Media } from '../../src/lib/platform/projets.ts';
import { apercu, lireVideo } from './apercu.ts';
import { Bureau } from './bureau.ts';
import { adresseVite, CSP, cspVite, dans, estStudio, fichierServi, portVite, typeMime } from './chemins.ts';
import { CompteTikTok } from './compte-tiktok.ts';
import { estAgent, scriptConnexion } from './comptes.ts';
import { dossierLancement } from './donnees.ts';
import { Dossiers } from './dossiers.ts';
import { Dreamina } from './dreamina.ts';
import { occuperEcran } from './ecran.ts';
import { type Occupation, peutFermer, enCours as raisonOccupee, Veille } from './fermeture.ts';
import { Generations } from './generations.ts';
import { Higgsfield } from './higgsfield.ts';
import { bundleMac, echangerMac, installerWindows, obstacleMac, preparerMac, rangerDansApplications } from './installer.ts';
import { Liaisons, preparerLiaison } from './liaison.ts';
import { chercher } from './mise-a-jour.ts';
import { Atelier } from './moteur/atelier.ts';
import { Montages } from './moteur/montages.ts';
import { Moteur } from './moteur/supervision.ts';
import { Transcriptions } from './moteur/transcription.ts';
import { Outils } from './outils.ts';
import { Ouvertures } from './ouvertures.ts';
import { Partage } from './partage.ts';
import { brancherPont, ORIGINE, viderPage } from './pont.ts';
import { executableAot } from './services.ts';
import { Stockage } from './stockage.ts';
import { SuiviMiseAJour } from './suivi-maj.ts';
import { Telechargements } from './telechargements.ts';
import { lignesDreamina } from './trace-dreamina.ts';

// Figé par construire.ts : dépôt des versions, clés de confiance et rythme des vérifications.
declare const __CONFIG__: {
  depot: string;
  cles: Record<string, string>;
  delai: number;
  intervalle: number;
  outils: string;
  fenetresEssai?: string;
};

// Seule la construction jetable de mise à jour peut activer ce mode dans un paquet.
const mode = app.isPackaged ? __CONFIG__.fenetresEssai : process.env.STUDIO_FENETRES_ESSAI;
const masqueeEnTest = mode === 'masquee';
const inactiveEnTest = mode === 'inactive';
const discret = masqueeEnTest || inactiveEnTest;
if (discret) {
  if (process.platform === 'darwin') app.setActivationPolicy('accessory');
  app.commandLine.appendSwitch('mute-audio');
}

const ici = dirname(fileURLToPath(import.meta.url));
const PAGE = `${ORIGINE}/studio.html`;

// Sous Windows, les données vont dans LOCALAPPDATA, car les vidéos ne doivent pas suivre un profil itinérant.
// L'ancien dossier « Studio local app » est repris au premier lancement de ClipClap (donnees.ts).
// Hors paquet, `bun run app` a son propre profil pour tourner à côté de l'app installée.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const base = process.platform === 'win32' && process.env.LOCALAPPDATA ? process.env.LOCALAPPDATA : app.getPath('appData');
  app.setPath('userData', dossierLancement(base, app.isPackaged));
}
// Hors paquet (développement, tests), on peut isoler les données et choisir le contenu servi.
if (!app.isPackaged && process.env.STUDIO_DONNEES) app.setPath('userData', resolve(process.env.STUDIO_DONNEES));
app.setPath('sessionData', join(app.getPath('userData'), 'session'));
log.transports.file.resolvePathFn = () => join(app.getPath('userData'), 'journal.log');
log.transports.file.maxSize = 2 * 1024 * 1024;
log.transports.console.level = app.isPackaged ? false : 'info';

function executableLiaison() {
  if (!app.isPackaged && process.env.STUDIO_LIAISON) return resolve(process.env.STUDIO_LIAISON);
  return executableAot();
}

// `bun run app:dev` : Vite sert les pages et les met à jour à chaud. La coquille garde les films, les médias et les imports.
const vite = portVite(app.isPackaged, process.env.STUDIO_VITE);

function racineContenu() {
  if (!app.isPackaged && process.env.STUDIO_CONTENU) return resolve(process.env.STUDIO_CONTENU);
  if (app.isPackaged) return join(process.resourcesPath, 'contenu');
  // Sans build, l'icône et la police du montage se lisent dans les sources.
  if (vite) return resolve(ici, '..', '..', 'src', 'public');
  return resolve(ici, '..', '..', '.output', 'studio');
}

// Origine stable : IndexedDB, réglages et verrou restent attachés à studio://app quelle que soit la version servie.
// `secure` donne un contexte sécurisé (navigator.locks, Cache API de Whisper, choix de dossier).
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'studio',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
  },
]);

const ouvertures = new Ouvertures();
const premiere = app.requestSingleInstanceLock();
if (!premiere) app.quit();
else ouvertures.proposer(process.argv.slice(1));

let fenetre: BrowserWindow | null = null;
// Ce que fermer interromprait ; renseigné une fois la liaison et les téléchargements créés.
let occupation: () => Occupation = () => ({ liaisons: 0, transferts: 0 });
let fermetureAutorisee = false;
let fermetureEnDemande = false;
let masquee = false;
let arrierePlan = false;
let auPremierPlan = () => {};
let actualiser = () => {};

// Hors paquet, STUDIO_FERMETURE (attendre ou quitter) répond à la place de l'utilisateur dans les tests.
async function confirmerFermeture(raison: string) {
  const reponse = !app.isPackaged ? process.env.STUDIO_FERMETURE : undefined;
  if (reponse) return reponse === 'quitter';
  const options = {
    type: 'warning' as const,
    buttons: ['Attendre la fin', 'Quitter quand même'],
    defaultId: 0,
    cancelId: 0,
    message: raison,
    detail: 'Quitter maintenant l’arrête : une image ou une vidéo en cours peut être perdue, même si elle compte déjà dans ton quota.',
  };
  const choix = await (fenetre ? dialog.showMessageBox(fenetre, options) : dialog.showMessageBox(options));
  return choix.response === 1;
}

async function demanderFermeture() {
  if (fermetureEnDemande) return;
  fermetureEnDemande = true;
  try {
    const ok = await peutFermer({
      occupation: () => occupation(),
      confirmer: confirmerFermeture,
      vider: () => (fenetre ? viderPage(fenetre) : Promise.resolve()),
    });
    if (!ok) return;
    fermetureAutorisee = true;
    app.quit();
  } finally {
    fermetureEnDemande = false;
  }
}

process.on('uncaughtException', (e) => log.error('Erreur non gérée', e));
process.on('unhandledRejection', (e) => log.error('Promesse rejetée', e));

async function relayerVite(port: number, chemin: string, request: Request) {
  const entetes = { 'content-security-policy': cspVite(port, chemin), 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' };
  try {
    const reponse = await net.fetch(adresseVite(port, chemin, new URL(request.url).search), {
      // Vite distingue une feuille de style d'un module CSS par cet en-tête.
      headers: { accept: request.headers.get('accept') ?? '*/*' },
      cache: 'no-store',
      redirect: 'error',
    });
    const type = reponse.headers.get('content-type') ?? 'application/octet-stream';
    // Lue en entier : si Vite s'arrête au milieu, la page reçoit l'erreur ci-dessous et non un module tronqué.
    return new Response(await reponse.arrayBuffer(), { status: reponse.status, headers: { ...entetes, 'content-type': type } });
  } catch (e) {
    log.warn(`Vite ne répond pas pour ${chemin}`, e);
    return new Response('Vite ne répond pas. Relance bun run app:dev.', {
      status: 502,
      headers: { ...entetes, 'content-type': 'text/plain; charset=utf-8' },
    });
  }
}

function servir(racine: string, moteur: Moteur, montages: Montages) {
  // Résoudre le dossier comme les fichiers (fs.promises.realpath), y compris les alias Windows de type RUNNER~1.
  const reelle = realpathSync.native(racine);
  protocol.handle('studio', async (request) => {
    const url = new URL(request.url);
    const importation = /^\/import\/([a-f0-9-]{36})$/.exec(url.pathname);
    if (importation && estStudio(request.url) && request.method === 'GET') return ouvertures.lire(importation[1]);
    const chemin = url.pathname === '/' ? '/studio.html' : url.pathname;
    const film = /^\/films\/([a-f0-9-]{36})$/.exec(chemin)?.[1];
    if (film && estStudio(request.url) && request.method === 'GET') {
      try {
        const { fichier, taille } = montages.retrouver(film);
        return await lireVideo(fichier, taille, request.headers.get('range'));
      } catch {
        return new Response(null, { status: 404 });
      }
    }
    const id = /^\/media\/([0-9a-f]{64})$/.exec(chemin)?.[1];
    if (id && estStudio(request.url) && request.method === 'GET') {
      try {
        const media = (await moteur.projets({ nom: 'apercu', args: [id] })) as Media | undefined;
        if (media) return await apercu(app.getPath('userData'), media, request.headers.get('range'));
      } catch {}
      return new Response(null, { status: 404 });
    }
    if (vite && url.host === 'app' && request.method === 'GET') return relayerVite(vite, chemin, request);
    const fichier = url.host === 'app' && request.method === 'GET' ? fichierServi(reelle, chemin) : null;
    // Un lien symbolique placé dans le contenu ne doit rien servir d'autre que le contenu.
    const vrai = fichier && (await realpath(fichier).catch(() => null));
    const infos = vrai && dans(reelle, vrai) ? await stat(vrai).catch(() => null) : null;
    if (!vrai || !infos?.isFile())
      return new Response('Introuvable', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    return new Response(Readable.toWeb(createReadStream(vrai)) as ReadableStream, {
      headers: {
        'content-type': typeMime(vrai),
        'content-length': String(infos.size),
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-cache',
      },
    });
  });
}

// Seul le studio reçoit des autorisations, et seulement celles dont il se sert.
const PERMISSIONS = new Set(['notifications', 'clipboard-sanitized-write', 'fileSystem']);
function verrouiller() {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((contenu, permission, rappel, details) =>
    rappel(PERMISSIONS.has(permission) && estStudio(details.requestingUrl) && contenu === fenetre?.webContents),
  );
  s.setPermissionCheckHandler((_contenu, permission, origine) => PERMISSIONS.has(permission) && estStudio(origine));
  // Les requêtes d'extensions de navigateur, de pages tierces ou de webview n'ont pas leur place ici.
  s.setDevicePermissionHandler(() => false);
}

// Seule la page du Kit peut s'ouvrir à côté du Studio, sans preload ni accès privilégié.
let kit: BrowserWindow | null = null;
function ouvrirKit(parent: BrowserWindow) {
  if (kit && !kit.isDestroyed()) {
    if (!discret) kit.focus();
    return;
  }
  kit = new BrowserWindow({
    parent,
    show: !discret,
    focusable: !discret,
    width: 1440,
    height: 1000,
    minWidth: 1180,
    minHeight: 700,
    backgroundColor: '#0a0911',
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  kit.once('closed', () => {
    kit = null;
  });
  zoomClavier(kit);
  void kit.loadURL(`${ORIGINE}/kit.html`);
}

app.on('web-contents-created', (_event, contenu) => {
  contenu.on('will-attach-webview', (event) => event.preventDefault());
  contenu.on('will-navigate', (event, url) => {
    if (!url.startsWith(`${ORIGINE}/`)) event.preventDefault();
  });
  contenu.on('will-redirect', (event, url) => {
    if (!url.startsWith(`${ORIGINE}/`)) event.preventDefault();
  });
  // Les liens d'aide (guide, comptes) s'ouvrent dans le navigateur ; rien d'autre ne sort de l'app.
  contenu.setWindowOpenHandler(({ url }) => {
    if (fenetre && contenu === fenetre.webContents && contenu.getURL() === PAGE && url === `${ORIGINE}/kit.html`) ouvrirKit(fenetre);
    if (/^https:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
});

// Préférence propre à cet écran, indépendante des projets et des sauvegardes portables.
const echelle = [80, 90, 100, 110, 125, 150, 175, 200];
let affichage: Stockage;
let pourcentage = 100;

function changerZoom(direction: -1 | 0 | 1) {
  const cible = direction === 0 ? 100 : echelle[echelle.indexOf(pourcentage) + direction];
  if (!cible || cible === pourcentage) return;
  pourcentage = cible;
  for (const w of [fenetre, kit]) {
    if (w && !w.isDestroyed()) w.webContents.setZoomFactor(cible / 100);
  }
  void affichage.ecrire({ zoom: cible }).catch((e) => log.warn('Zoom non enregistré', e));
}

function zoomClavier(w: BrowserWindow) {
  w.webContents.on('did-finish-load', () => w.webContents.setZoomFactor(pourcentage / 100));
  w.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.alt || !(process.platform === 'darwin' ? input.meta : input.control)) return;
    const direction =
      input.key === '+' || input.key === '=' ? 1 : input.key === '-' ? -1 : input.key === '0' || input.code === 'Digit0' ? 0 : undefined;
    if (direction === undefined) return;
    // Éviter que le menu macOS traite la même frappe une seconde fois.
    event.preventDefault();
    changerZoom(direction);
  });
}

function menu() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null);
  // Sous Mac, copier, coller et annuler passent par le menu : sans lui, ⌘C et ⌘V ne font rien.
  const modele: MenuItemConstructorOptions[] = [
    {
      label: 'ClipClap',
      submenu: [
        { role: 'about', label: 'À propos de ClipClap' },
        { type: 'separator' },
        { role: 'hide', label: 'Masquer ClipClap' },
        { role: 'hideOthers', label: 'Masquer les autres' },
        { role: 'unhide', label: 'Tout afficher' },
        { type: 'separator' },
        { role: 'quit', label: 'Quitter ClipClap' },
      ],
    },
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' },
      ],
    },
    {
      label: 'Présentation',
      submenu: [
        { label: 'Agrandir le contenu', accelerator: 'Command+Plus', click: () => changerZoom(1) },
        { label: 'Réduire le contenu', accelerator: 'Command+-', click: () => changerZoom(-1) },
        { label: 'Taille réelle', accelerator: 'Command+0', click: () => changerZoom(0) },
      ],
    },
    {
      label: 'Fenêtre',
      submenu: [
        { role: 'minimize', label: 'Réduire' },
        { role: 'zoom', label: 'Agrandir' },
        { role: 'togglefullscreen', label: 'Plein écran' },
        ...(app.isPackaged ? [] : ([{ role: 'toggleDevTools', label: 'Outils de développement' }] as MenuItemConstructorOptions[])),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(modele));
}

function montrer(w: BrowserWindow) {
  if (masqueeEnTest) return;
  if (inactiveEnTest) w.showInactive();
  else w.show();
}

function ouvrir() {
  fenetre = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 1180,
    minHeight: 700,
    title: 'ClipClap',
    backgroundColor: '#0a0911',
    show: false,
    focusable: !discret,
    ...(inactiveEnTest ? { opacity: 0, skipTaskbar: true } : {}),
    webPreferences: {
      preload: join(ici, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
    },
  });
  const ouverte = fenetre;
  if (inactiveEnTest) ouverte.setIgnoreMouseEvents(true);
  // Les essais voient la même surface que l'utilisateur, sur l'écran de la machine qui les lance.
  if (discret) occuperEcran(ouverte);
  ouverte.once('ready-to-show', () => {
    if (masquee || fenetre !== ouverte) return;
    // Agrandie à tout l'écran, sans plein écran : 1440 × 1000 reste la taille rendue quand on la rétrécit.
    // Après le premier rendu, car maximize() montre aussi une fenêtre cachée.
    if (!discret) ouverte.maximize();
    montrer(ouverte);
  });
  fenetre.on('close', (event) => {
    if (fermetureAutorisee) return;
    event.preventDefault();
    if (raisonOccupee(occupation()) && arrierePlan) {
      masquee = true;
      ouverte.hide();
      return;
    }
    void demanderFermeture();
  });
  fenetre.on('closed', () => {
    fenetre = null;
  });
  fenetre.webContents.on('render-process-gone', (_event, details) => log.error('Page de ClipClap arrêtée', details.reason));
  zoomClavier(fenetre);
  void fenetre.loadURL(PAGE);
}

function proposer(args: string[]) {
  const archive = ouvertures.proposer(args);
  auPremierPlan();
  if (archive && fenetre && !fenetre.isDestroyed()) fenetre.webContents.send('studio:destination');
}
app.on('open-file', (e, chemin) => {
  e.preventDefault();
  proposer([chemin]);
});
app.on('second-instance', (_e, args) => proposer(args.slice(1)));
app.on('activate', () => auPremierPlan());
app.on('window-all-closed', () => {
  if (!fermetureAutorisee && !raisonOccupee(occupation())) app.quit();
});

// Vérifie le canal « coquille » au lancement, toutes les 30 minutes et à la demande depuis Réglages.
// Une version prête s'installe à la fermeture de l'app, ou au redémarrage demandé depuis Réglages.
function suivreMisesAJour(donnees: string) {
  const suivi = new SuiviMiseAJour({
    actuelle: app.getVersion(),
    active: app.isPackaged && ['darwin', 'win32'].includes(process.platform),
    occupation: () => occupation(),
    quitter: () => app.quit(),
    journal: { info: (m) => log.info(m), warn: (m, e) => log.warn(m, e) },
    async chercher() {
      const trouvee = await chercher({
        ...__CONFIG__,
        canal: 'coquille',
        version: app.getVersion(),
        plateforme: process.platform,
        arch: process.arch,
        dossier: join(donnees, 'mises-a-jour'),
        journal: (message) => log.info(message),
      });
      if (!trouvee || process.platform !== 'darwin') return trouvee;
      const bundle = bundleMac(process.execPath);
      const obstacle = obstacleMac(bundle);
      if (obstacle) return { version: trouvee.version, obstacle };
      return { ...trouvee, nouvelle: await preparerMac(trouvee.chemin, bundle, trouvee.version) };
    },
    installer(prete, relancer) {
      if (process.platform === 'darwin' && prete.nouvelle) echangerMac(prete.nouvelle, bundleMac(process.execPath), process.pid, relancer);
      else if (process.platform === 'win32') installerWindows(prete.chemin, relancer);
    },
  });
  if (suivi.etat.etat !== 'inactive') {
    setTimeout(() => void suivi.verifier(), __CONFIG__.delai);
    setInterval(() => void suivi.verifier(), __CONFIG__.intervalle);
  }
  return suivi;
}

void app.whenReady().then(() => {
  if (!premiere) return;
  if (rangerDansApplications(app, process.platform, mode !== undefined, (m, e) => log.warn(m, e))) return;
  const racine = racineContenu();
  if (!vite && !existsSync(join(racine, 'studio.html'))) {
    log.error(`Contenu introuvable : ${racine}`);
    app.exit(1);
    return;
  }
  const donnees = app.getPath('userData');
  // Les tests écrivent dans un dossier jetable, jamais dans les Téléchargements de la machine.
  const dossier = () => (!app.isPackaged && process.env.STUDIO_TELECHARGEMENTS) || app.getPath('downloads');
  const dossiers = new Dossiers(join(donnees, 'sortie.json'), dossier);
  const telechargements = new Telechargements(
    (id) => dossiers.chemin(id),
    join(donnees, 'telechargements.json'),
    () => dossiers.lisibles(),
  );
  affichage = new Stockage(join(donnees, 'affichage.json'));
  const zoom = affichage.lire('zoom').zoom;
  if (typeof zoom === 'number' && echelle.includes(zoom)) pourcentage = zoom;
  verrouiller();
  menu();
  contextMenu({
    showInspectElement: !app.isPackaged,
    showSaveImageAs: false,
    showCopyImage: true,
    showSearchWithGoogle: false,
    showLookUpSelection: false,
    labels: {
      cut: 'Couper',
      copy: 'Copier',
      paste: 'Coller',
      selectAll: 'Tout sélectionner',
      copyImage: 'Copier l’image',
      copyLink: 'Copier le lien',
      inspect: 'Inspecter',
      learnSpelling: 'Ajouter au dictionnaire',
    },
  });
  // Hors paquet, STUDIO_OUTILS désigne des outils déjà assemblés (bun outils/assembler.ts) : rien n'est téléchargé.
  const surcharge = !app.isPackaged && process.env.STUDIO_OUTILS ? resolve(process.env.STUDIO_OUTILS) : undefined;
  const outils = new Outils({
    depot: __CONFIG__.depot,
    cles: __CONFIG__.cles,
    empreinte: __CONFIG__.outils,
    cible: `${process.platform}-${process.arch}`,
    donnees,
    surcharge,
    journal: (message) => log.info(message),
  });
  const installerOutils = () =>
    outils.installer().catch((e) => log.warn('Outils IA indisponibles pour le moment', e instanceof Error ? e.message : e));
  // Rend les exécutables, ou relance l'installation et explique à la page pourquoi la liaison attend.
  const executables = () => {
    const chemins = outils.prets();
    if (chemins) return chemins;
    const enErreur = outils.etat.etat === 'erreur';
    void installerOutils();
    throw new Error(enErreur ? 'Outils indisponibles' : 'Outils en cours d’installation');
  };
  // Deux ports peuvent se chevaucher. Sous Windows, un hôte retient son répertoire jusqu’à sa sortie.
  let dossierLiaison: string | undefined;
  const liaisons = new Liaisons(
    () => {
      const chemins = executables();
      dossierLiaison ??= preparerLiaison({
        chemins,
        donnees,
        cle: `${app.getVersion()}-${surcharge ? 'local' : __CONFIG__.outils}`,
      });
      return { exe: executableLiaison(), dossier: dossierLiaison };
    },
    () => actualiser(),
  );
  const generations = new Generations(liaisons);
  const moteur = new Moteur(
    donnees,
    (t, signal) => generations.executer(t, signal),
    undefined,
    (detail) => log.error('Erreur du moteur', detail),
  );
  void moteur.projets({ nom: 'active', args: [] }).then(
    () => log.info(`Moteur ${app.getVersion()} disponible`),
    () => log.error('La bibliothèque ne répond pas.'),
  );
  const bureau: Bureau = new Bureau(
    () => fenetre,
    () => auPremierPlan(),
    (id) => atelier.arreter(id, false),
  );
  const montages = new Montages(donnees, moteur, telechargements, executables, racineContenu(), (etat) => {
    if (!fermetureAutorisee) bureau.montage(etat);
    if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send('studio:montage', etat);
    actualiser();
  });
  servir(racine, moteur, montages);
  const partage = new Partage(async (projet) => {
    const envoi = await montages.envoi(projet);
    return { ...envoi, musique: musiqueChoisie(stockage.lire('musiques').musiques, projet) };
  });
  const atelier = new Atelier(moteur, join(ici, 'preload.cjs'), (suivi) => {
    actualiser();
    if (!fermetureAutorisee) bureau.production(suivi);
    if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send('studio:travaux', suivi);
  });
  const transcription = new Transcriptions(moteur, donnees, join(ici, 'preload.cjs'), (suivi) => {
    actualiser();
    if (!fermetureAutorisee) bureau.transcription(suivi);
    if (fenetre && !fenetre.isDestroyed()) fenetre.webContents.send('studio:transcription', suivi);
  });
  const miseAJour = suivreMisesAJour(donnees);
  const stockage = new Stockage(join(donnees, 'reglages.json'));
  // Hors paquet, les essais remplacent Higgsfield par un serveur local : aucun ne doit pouvoir payer une vidéo.
  const higgsfield = new Higgsfield(stockage, safeStorage, (!app.isPackaged && process.env.STUDIO_HIGGSFIELD) || undefined);
  // Même règle pour Dreamina : hors paquet, STUDIO_DREAMINA désigne un faux outil lancé avec le Node d'Electron.
  const essaiDreamina = !app.isPackaged && process.env.STUDIO_DREAMINA;
  const dreamina = new Dreamina(stockage, {
    dossier: join(donnees, 'dreamina'),
    cible: `${process.platform}-${process.arch}`,
    ouvrir: (url) => shell.openExternal(url),
    journal: (ligne) => log.info(ligne),
    ...(essaiDreamina && { essai: [process.execPath, resolve(essaiDreamina)] }),
  });
  const compteTikTok = new CompteTikTok(
    new Stockage(join(donnees, 'compte-tiktok.json')),
    safeStorage,
    (url) => shell.openExternal(url),
    () => auPremierPlan(),
    // Comme pour Higgsfield, les essais hors paquet répondent à la place de TikTok.
    (!app.isPackaged && process.env.STUDIO_TIKTOK) || undefined,
  );
  // TikTok ne donne que des totaux : sans relevé régulier, les vues sur 30 jours ne se calculent pas.
  const releverTikTok = () => {
    if (aRelever(compteTikTok.etat())) void compteTikTok.relever().catch((e) => log.warn('Relevé TikTok impossible', (e as Error).message));
  };
  releverTikTok();
  setInterval(releverTikTok, 6 * 3600_000);
  brancherPont({
    higgsfield,
    dreamina,
    journalDreamina: () => readFile(join(donnees, 'journal.log'), 'utf8').then(lignesDreamina, () => []),
    compteTikTok,
    partage,
    miseAJour,
    ouvertures,
    bureau,
    transcription,
    atelier,
    montages,
    generations,
    moteur,
    fenetre: () => fenetre,
    stockage,
    telechargements,
    dossiers,
    version: app.getVersion(),
    icone: join(racine, 'icon128.png'),
    liaisons,
    outils,
    async connecter(agent) {
      if (!estAgent(agent)) throw new Error('Service inconnu');
      const { fichier, contenu } = scriptConnexion(agent, executables()[agent], process.platform);
      const dossier = join(donnees, 'liaison');
      mkdirSync(dossier, { recursive: true });
      writeFileSync(join(dossier, fichier), contenu, { mode: 0o700 });
      const erreur = await shell.openPath(join(dossier, fichier));
      if (erreur) throw new Error(`Impossible d’ouvrir le terminal : ${erreur}`);
    },
  });
  occupation = () => ({
    liaisons: liaisons.nombre + Number(atelier.actif),
    transcription: transcription.active,
    montage: montages.actif,
    transferts: telechargements.actifs,
  });
  // L'app installée prépare ses outils dès le premier lancement, puis réessaie toutes les 30 minutes si besoin.
  if (app.isPackaged) {
    setTimeout(installerOutils, 3000);
    setInterval(() => {
      if (!outils.prets()) void installerOutils();
    }, __CONFIG__.intervalle);
  }
  auPremierPlan = () => {
    if (fermetureAutorisee) return;
    masquee = false;
    if (!fenetre) {
      ouvrir();
      bureau.actualiser();
      return;
    }
    if (fenetre.isMinimized()) fenetre.restore();
    montrer(fenetre);
    if (!discret) fenetre.focus();
  };
  let icone: Tray | undefined;
  if (!masqueeEnTest && (process.platform === 'darwin' || process.platform === 'win32')) {
    try {
      const image = nativeImage.createFromPath(join(racine, 'icon128.png'));
      if (!image.isEmpty()) {
        icone = new Tray(image.resize({ width: 18, height: 18 }));
        icone.on('click', () => auPremierPlan());
      }
    } catch {
      log.warn('Icône de ClipClap indisponible');
    }
  }
  if (process.platform === 'win32') app.setAppUserModelId('fr.clipclap.app');
  bureau.brancher(icone);
  arrierePlan = Boolean(icone) || process.platform !== 'win32';
  const veille = new Veille(powerSaveBlocker);
  actualiser = () => veille.suivre(occupation());
  powerMonitor.on('resume', () => {
    actualiser();
    void moteur.projets({ nom: 'active', args: [] }).catch(() => log.warn('Vérifie le moteur après la veille.'));
  });
  // Ctrl+C depuis le lanceur local doit aussi vider le brouillon et arrêter les hôtes.
  if (!app.isPackaged) process.on('SIGINT', () => app.quit());
  app.on('before-quit', (e) => {
    if (fermetureAutorisee) return;
    e.preventDefault();
    void demanderFermeture();
  });
  ouvrir();
  log.info(
    `ClipClap ${app.getVersion()} démarré (Electron ${process.versions.electron}, Node ${process.versions.node}, Chromium ${process.versions.chrome})`,
  );
  // Après la fermeture de la fenêtre (qui a pu demander confirmation) : arrêter les hôtes encore ouverts, en forçant
  // ceux qui ne s'arrêtent pas, avant de sortir. Sinon un agent continuerait à tourner sans l'app.
  let arretEnCours = false;
  let termine = false;
  app.on('will-quit', (event) => {
    if (termine) return;
    event.preventDefault();
    if (arretEnCours) return;
    arretEnCours = true;
    actualiser = () => {};
    veille.liberer();
    partage.fermer();
    dreamina.fermer();
    atelier.fermer();
    transcription.annuler(transcription.etat()?.projet ?? '');
    icone?.destroy();
    void Promise.allSettled([
      liaisons.toutArreter(),
      moteur.fermer(),
      Promise.resolve(montages.fermer()).then(() => telechargements.fermer()),
    ]).then((resultats) => {
      termine = true;
      if (resultats.every((r) => r.status === 'fulfilled')) miseAJour.aLaFermeture();
      else log.warn('Mise à jour reportée après un arrêt incomplet.');
      app.quit();
    });
  });
});
