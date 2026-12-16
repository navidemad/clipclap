// Coquille Electron du Studio local : sert la page du studio sous studio://app et lui donne un pont restreint.
// Le contenu (build WXT) reste celui de l'extension ; ce fichier ne contient aucune logique métier.
import { createReadStream, existsSync, realpathSync } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, Menu, type MenuItemConstructorOptions, Notification, protocol, session, shell } from 'electron';
import contextMenu from 'electron-context-menu';
import log from 'electron-log/main.js';
import { CSP, dans, estStudio, fichierServi, typeMime } from './chemins.ts';
import { bundleMac, echangerMac, installerWindows, obstacleMac, preparerMac } from './installer.ts';
import { chercher } from './mise-a-jour.ts';
import { brancherPont, ORIGINE } from './pont.ts';
import { Stockage } from './stockage.ts';
import { Telechargements } from './telechargements.ts';

// Figé par construire.ts : dépôt des versions, clés de confiance et rythme des vérifications.
declare const __CONFIG__: { depot: string; cles: Record<string, string>; delai: number; intervalle: number };

const ici = dirname(fileURLToPath(import.meta.url));
const PAGE = `${ORIGINE}/studio.html`;

// « Studio local » est déjà pris par l'installateur de l'extension (liaison ACP, programme de mise à jour) :
// l'app range ses projets à part. Sous Windows, dans LOCALAPPDATA, car les vidéos ne doivent pas suivre un profil itinérant.
if (!app.commandLine.hasSwitch('user-data-dir')) {
  const base = process.platform === 'win32' && process.env.LOCALAPPDATA ? process.env.LOCALAPPDATA : app.getPath('appData');
  app.setPath('userData', join(base, 'Studio local app'));
}
// Hors paquet (développement, tests), on peut isoler les données et choisir le contenu servi.
if (!app.isPackaged && process.env.STUDIO_DONNEES) app.setPath('userData', resolve(process.env.STUDIO_DONNEES));
app.setPath('sessionData', join(app.getPath('userData'), 'session'));
log.transports.file.resolvePathFn = () => join(app.getPath('userData'), 'journal.log');
log.transports.file.maxSize = 2 * 1024 * 1024;
log.transports.console.level = app.isPackaged ? false : 'info';

function racineContenu() {
  if (!app.isPackaged && process.env.STUDIO_CONTENU) return resolve(process.env.STUDIO_CONTENU);
  if (app.isPackaged) return join(process.resourcesPath, 'contenu');
  return resolve(ici, '..', '..', '.output', 'chrome-mv3');
}

// Origine stable : IndexedDB, réglages et verrou restent attachés à studio://app quelle que soit la version servie.
// `secure` donne un contexte sécurisé (navigator.locks, Cache API de Whisper, choix de dossier).
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'studio',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
  },
]);

if (!app.requestSingleInstanceLock()) app.quit();

let fenetre: BrowserWindow | null = null;

process.on('uncaughtException', (e) => log.error('Erreur non gérée', e));
process.on('unhandledRejection', (e) => log.error('Promesse rejetée', e));

function servir(racine: string) {
  const reelle = realpathSync(racine);
  protocol.handle('studio', async (request) => {
    const url = new URL(request.url);
    const chemin = url.pathname === '/' ? '/studio.html' : url.pathname;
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
    if (/^https:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
});

function menu() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null);
  // Sous Mac, copier, coller et annuler passent par le menu : sans lui, ⌘C et ⌘V ne font rien.
  const modele: MenuItemConstructorOptions[] = [
    {
      label: 'Studio local',
      submenu: [
        { role: 'about', label: 'À propos du Studio local' },
        { type: 'separator' },
        { role: 'hide', label: 'Masquer le Studio local' },
        { role: 'hideOthers', label: 'Masquer les autres' },
        { role: 'unhide', label: 'Tout afficher' },
        { type: 'separator' },
        { role: 'quit', label: 'Quitter le Studio local' },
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

function ouvrir() {
  fenetre = new BrowserWindow({
    width: 1440,
    height: 1000,
    minWidth: 1180,
    minHeight: 700,
    title: 'Studio local',
    backgroundColor: '#070b14',
    show: false,
    webPreferences: {
      preload: join(ici, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: true,
    },
  });
  fenetre.once('ready-to-show', () => fenetre?.show());
  fenetre.on('closed', () => {
    fenetre = null;
  });
  fenetre.webContents.on('render-process-gone', (_event, details) => log.error('Page du studio arrêtée', details.reason));
  void fenetre.loadURL(PAGE);
}

app.on('second-instance', () => {
  if (!fenetre) return;
  if (fenetre.isMinimized()) fenetre.restore();
  fenetre.focus();
});

app.on('window-all-closed', () => app.quit());

// Vérifie le canal « coquille » au lancement puis toutes les 30 minutes. Une version prête s'installe
// à la fermeture de l'app, ou tout de suite si l'utilisateur clique sur la notification.
function surveillerMisesAJour(donnees: string) {
  if (!app.isPackaged || !['darwin', 'win32'].includes(process.platform)) return;
  let prete: { version: string; chemin: string; nouvelle?: string } | null = null;
  let relancer = false;
  let enCours = false;
  let obstacleSignale = false;
  const verifier = async () => {
    if (enCours || prete) return;
    enCours = true;
    try {
      const trouvee = await chercher({
        ...__CONFIG__,
        canal: 'coquille',
        version: app.getVersion(),
        plateforme: process.platform,
        arch: process.arch,
        dossier: join(donnees, 'mises-a-jour'),
        journal: (message) => log.info(message),
      });
      if (!trouvee) return;
      let nouvelle: string | undefined;
      if (process.platform === 'darwin') {
        const bundle = bundleMac(process.execPath);
        const obstacle = obstacleMac(bundle);
        if (obstacle) {
          log.warn(`Mise à jour ${trouvee.version} en attente : ${obstacle}`);
          if (!obstacleSignale) new Notification({ title: 'Mise à jour du Studio', body: obstacle }).show();
          obstacleSignale = true;
          return;
        }
        nouvelle = await preparerMac(trouvee.chemin, bundle, trouvee.version);
      }
      prete = { version: trouvee.version, chemin: trouvee.chemin, nouvelle };
      log.info(`Mise à jour ${trouvee.version} prête`);
      const avis = new Notification({
        title: `Studio local ${trouvee.version} est prêt`,
        body: 'Il s’installera quand tu fermeras le Studio. Clique ici pour redémarrer maintenant.',
      });
      avis.on('click', () => {
        relancer = true;
        app.quit();
      });
      avis.show();
    } catch (e) {
      log.warn('Mise à jour impossible pour le moment', e);
    } finally {
      enCours = false;
    }
  };
  setTimeout(verifier, __CONFIG__.delai);
  setInterval(verifier, __CONFIG__.intervalle);
  app.on('will-quit', () => {
    if (!prete) return;
    log.info(`Installation de la version ${prete.version}`);
    if (process.platform === 'darwin' && prete.nouvelle) echangerMac(prete.nouvelle, bundleMac(process.execPath), process.pid, relancer);
    else if (process.platform === 'win32') installerWindows(prete.chemin, relancer);
  });
}

void app.whenReady().then(() => {
  const racine = racineContenu();
  if (!existsSync(join(racine, 'studio.html'))) {
    log.error(`Contenu introuvable : ${racine}`);
    app.exit(1);
    return;
  }
  const donnees = app.getPath('userData');
  // Les tests écrivent dans un dossier jetable, jamais dans les Téléchargements de la machine.
  const dossier = () => (!app.isPackaged && process.env.STUDIO_TELECHARGEMENTS) || app.getPath('downloads');
  const telechargements = new Telechargements(dossier, join(donnees, 'telechargements.json'));
  servir(racine);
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
  brancherPont({
    fenetre: () => fenetre,
    stockage: new Stockage(join(donnees, 'reglages.json')),
    telechargements,
    version: app.getVersion(),
    icone: join(racine, 'icon128.png'),
  });
  app.on('before-quit', () => void telechargements.fermer());
  ouvrir();
  log.info(`Studio local ${app.getVersion()} démarré`);
  surveillerMisesAJour(donnees);
});
