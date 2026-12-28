// Appels de la page vers la coquille. Chaque appel doit venir du cadre principal de la fenêtre du Studio,
// chargé depuis studio://app : une page tierce ou un cadre intégré ne peut rien demander.
import { type BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain, Notification, safeStorage, shell } from 'electron';
import { demande, demandeTikTok } from '../../scripts/acp/protocole.mjs';
import type { DemandeMagi, DemandeSeedance } from '../../src/lib/platform/contrat.ts';
import type { DemandeMontage } from '../../src/lib/platform/montage.ts';
import type { Projets } from '../../src/lib/platform/projets.ts';
import type { Choix } from '../../src/lib/platform/transcription.ts';
import type { Avancement, OrdreProduction } from '../../src/lib/platform/travaux.ts';
import type { Bureau } from './bureau.ts';
import type { CompteTikTok } from './compte-tiktok.ts';
import type { TentativeVideo } from './couts.ts';
import type { Dossiers } from './dossiers.ts';
import type { Dreamina } from './dreamina.ts';
import type { Generations } from './generations.ts';
import type { Higgsfield } from './higgsfield.ts';
import type { Liaisons } from './liaison.ts';
import type { Atelier } from './moteur/atelier.ts';
import type { Operation } from './moteur/commandes.ts';
import type { Montages } from './moteur/montages.ts';
import type { Moteur } from './moteur/supervision.ts';
import type { Transcriptions } from './moteur/transcription.ts';
import type { Outils } from './outils.ts';
import type { Ouvertures } from './ouvertures.ts';
import type { Partage } from './partage.ts';
import { lireRadar } from './radar.ts';
import { releveAot } from './services.ts';
import type { Stockage } from './stockage.ts';
import type { SuiviMiseAJour } from './suivi-maj.ts';
import type { Telechargements } from './telechargements.ts';

export const ORIGINE = 'studio://app';

// Avant de fermer, la page enregistre son journal et ses réglages, puis répond.
let pageVidee: (() => void) | undefined;
export function viderPage(fenetre: BrowserWindow) {
  return new Promise<void>((ok) => {
    pageVidee = ok;
    if (fenetre.isDestroyed()) ok();
    else fenetre.webContents.send('studio:fermeture');
  });
}

export function appelValide(event: Pick<IpcMainInvokeEvent, 'sender' | 'senderFrame'>, fenetre: BrowserWindow | null) {
  const frame = event.senderFrame;
  if (!fenetre || fenetre.isDestroyed() || event.sender !== fenetre.webContents || !frame) return false;
  if (frame !== event.sender.mainFrame) return false;
  return frame.url.split('#')[0] === `${ORIGINE}/studio.html`;
}

export function brancherPont({
  fenetre,
  moteur,
  generations,
  montages,
  atelier,
  bureau,
  ouvertures,
  transcription,
  stockage,
  telechargements,
  dossiers,
  version,
  icone,
  liaisons,
  outils,
  miseAJour,
  connecter,
  higgsfield,
  dreamina,
  journalDreamina,
  compteTikTok,
  partage,
}: {
  fenetre: () => BrowserWindow | null;
  moteur: Moteur;
  generations: Generations;
  montages: Montages;
  atelier: Atelier;
  bureau: Bureau;
  ouvertures: Ouvertures;
  transcription: Transcriptions;
  stockage: Stockage;
  telechargements: Telechargements;
  dossiers: Dossiers;
  version: string;
  icone?: string;
  liaisons: Liaisons;
  outils: Outils;
  miseAJour: SuiviMiseAJour;
  connecter: (agent: unknown) => Promise<void>;
  higgsfield: Higgsfield;
  dreamina: Dreamina;
  journalDreamina: () => Promise<string[]>;
  compteTikTok: CompteTikTok;
  partage: Partage;
}) {
  const commandes = new Set([
    'projets:active',
    'projets:lire',
    'projets:medias',
    'projets:ouvrir',
    'projets:bloc',
    'projets:terminer',
    'projets:valider',
    'liaison:ouvrir',
    'liaison:poster',
    'liaison:fermer',
    'higgsfield:creer',
    'higgsfield:suivre',
    'higgsfield:lacher',
    'dreamina:creer',
    'dreamina:suivre',
    'dreamina:lacher',
    'stockage:lire',
    'dossier:actuel',
    'dossier:verifier',
    'telechargements:ouvrir',
    'telechargements:bloc',
    'telechargements:terminer',
    'telechargements:annuler',
  ]);
  // Un rechargement de la fenêtre ne doit jamais interrompre l’écriture d’une prise de l’atelier.
  const copies = new Map<string, () => void>();
  const gerer = (canal: string, f: (...args: unknown[]) => unknown) =>
    ipcMain.handle(`studio:${canal}`, (event, ...args) => {
      const interne = atelier.autorise(event);
      if (interne ? !commandes.has(canal) && !canal.startsWith('atelier:') : canal.startsWith('atelier:') || !appelValide(event, fenetre()))
        throw new Error('Appel refusé');
      const reprises = interne && atelier.reprises;
      if (reprises) {
        // Aucune consigne, référence, estimation, création ou copie externe pendant une reprise.
        if (canal.startsWith('telechargements:') || /^(higgsfield|dreamina):creer$/.test(canal)) throw new Error('Appel refusé');
        if (canal === 'liaison:poster') {
          const m = args[1] as { agent?: string; collect?: string };
          if (
            !m ||
            Object.keys(m).length !== 2 ||
            !reprises.some(
              (r) => r.revision.startsWith('acp:') && r.id === m.collect && m.agent === (r.tache.startsWith('vid:') ? 'grok' : 'codex'),
            )
          )
            throw new Error('Appel refusé');
        }
        if (/^(higgsfield|dreamina):(suivre|lacher)$/.test(canal)) {
          if (!reprises.some((r) => r.revision.startsWith('magi:') && r.id === args[0])) throw new Error('Appel refusé');
          if (canal.endsWith(':suivre')) args[1] = 0;
        }
      }
      // Une vidéo payante ne part que d'une production confirmée, jamais d'un appel de la fenêtre.
      if (!interne && /^(higgsfield|dreamina):(creer|suivre|lacher)$/.test(canal)) throw new Error('Appel refusé');
      if (canal === 'projets:supprimer' && atelier.occupe(String(args[0]).replace(/^pkg:/, '')))
        throw new Error('Arrête la production de ce film avant de le supprimer.');
      if (canal === 'projets:valider') {
        const [lignes, mode, retraits, prises] = args;
        const verifier = (magasin: string, cle: string) => {
          const id = magasin === 'media' ? cle.split(':')[0] : cle;
          if (interne ? id !== atelier.projet || magasin === 'pkgs' : atelier.occupe(id))
            throw new Error('Le film est en cours de production.');
        };
        if (interne && mode !== 'save') throw new Error('Écriture refusée');
        for (const [m, c] of lignes) verifier(m, c);
        for (const c of retraits ?? []) verifier('media', c);
        for (const p of prises ?? []) verifier('media', p.cle);
      }
      if (canal === 'projets:ouvrir') {
        const source = event.sender;
        return moteur.projets({ nom: 'ouvrir', args: [args[0]] }).then((cle) => {
          if (typeof cle !== 'string') return cle;
          const annuler = () => {
            copies.get(cle)?.();
            void moteur.projets({ nom: 'terminer', args: [cle, true] }).catch(() => {});
          };
          const navigation = (d: { isMainFrame: boolean; isSameDocument: boolean }) => {
            if (d.isMainFrame && !d.isSameDocument) annuler();
          };
          if (source.isDestroyed()) annuler();
          else {
            source.once('destroyed', annuler);
            source.on('did-start-navigation', navigation);
            copies.set(cle, () => {
              copies.delete(cle);
              source.removeListener('destroyed', annuler);
              source.removeListener('did-start-navigation', navigation);
            });
          }
          return cle;
        });
      }
      if (canal === 'projets:terminer') copies.get(args[0])?.();
      if (canal === 'liaison:ouvrir' || /^(higgsfield|dreamina):creer$/.test(canal)) args.push(event.sender);
      const paye = atelier.paiementConfirme;
      if (canal === 'higgsfield:creer' && (!paye || paye === 'seedance')) throw new Error('Prix non confirmé');
      if (canal === 'dreamina:creer' && paye !== 'seedance') throw new Error('Prix non confirmé');
      if (canal === 'liaison:poster') {
        if ((args[1] as { agent?: unknown })?.agent === 'claude-brouillon' && (!interne || !atelier.anticiper))
          throw new Error('Appel refusé');
        return f(args[0], args[1], interne && atelier.deuxImages);
      }
      return f(...args);
    });
  gerer('radar:lire', async (fichier) => {
    const radar = await lireRadar(stockage, safeStorage, fichier, releveAot);
    // L'historique enrichit le classement sans jamais empêcher de le lire.
    if (radar) await moteur.veille({ nom: 'enregistrer', args: [radar] }).catch(() => {});
    return radar;
  });
  // Le moteur valide chaque valeur : identifiants de vidéo uniquement.
  gerer('radar:historique', (ids) => moteur.veille({ nom: 'historique', args: [ids as string[]] }));
  gerer('radar:archive', () => moteur.veille({ nom: 'archive', args: [] }));
  gerer('radar:suivies', () => moteur.veille({ nom: 'suivies', args: [] }));
  gerer('radar:suivre', (video, oui) => moteur.veille({ nom: 'suivre', args: [video as string, oui as boolean] }));
  gerer('radar:analyses', (ids) => moteur.veille({ nom: 'analyses', args: [ids as string[]] }));
  gerer('radar:garderAnalyse', (video, analyse) => moteur.veille({ nom: 'garderAnalyse', args: [video as string, analyse] }));
  gerer('radar:lectures', (ids) => moteur.veille({ nom: 'lectures', args: [ids as string[]] }));
  gerer('radar:garderLectures', (lectures) => moteur.veille({ nom: 'garderLectures', args: [lectures as Record<string, unknown>] }));
  gerer('radar:textes', (ids) => moteur.veille({ nom: 'textes', args: [ids as string[]] }));
  gerer('radar:garderTextes', (textes) => moteur.veille({ nom: 'garderTextes', args: [textes as Record<string, unknown>] }));
  gerer('radar:apparitions', (ids) => moteur.veille({ nom: 'apparitions', args: [ids as string[]] }));
  gerer('radar:visiter', () => moteur.veille({ nom: 'visiter', args: [] }));
  gerer('radar:oublier', () => stockage.retirer('accesRadar'));
  gerer('archive', () => ouvertures.suivante());
  gerer('destination', () => bureau.destination());
  gerer('transcription:lancer', (d) => transcription.lancer(d as Choix));
  gerer('transcription:etat', () => transcription.etat());
  gerer('transcription:annuler', (p) => transcription.annuler(String(p)));
  gerer('travaux:revision', (p) => atelier.revision(String(p)));
  gerer('travaux:liste', () => atelier.liste());
  gerer('travaux:lancer', (o) => atelier.lancer(o as OrdreProduction));
  gerer('travaux:arreter', (p, i) => atelier.arreter(String(p), i === true));
  gerer('atelier:debut', () => atelier.debut());
  gerer('atelier:fin', (m, e) => atelier.fin(String(m), e === true));
  gerer('atelier:progres', (p) => atelier.progres(p as Avancement));
  gerer('montage:lancer', (d) => montages.lancer(d as DemandeMontage));
  gerer('montage:annuler', (p) => montages.annuler(String(p)));
  gerer('montage:etat', (p) => montages.etat(String(p)));
  gerer('montage:gains', (p, scenes) => montages.gains(String(p), scenes as number[]));
  gerer('montage:montrer', (p) => shell.showItemInFolder(montages.chemin(String(p))));
  gerer('telephone:ouvrir', (p) => partage.ouvrir(String(p)));
  gerer('telephone:fermer', () => partage.fermer());
  gerer('version', () => ({ coquille: version, pont: 3, plateforme: process.platform }));
  // Seules ces opérations sont appelables depuis la page. Le moteur valide chaque valeur avant écriture.
  const operations = [
    'active',
    'preparer',
    'valider',
    'lire',
    'medias',
    'catalogue',
    'cles',
    'instantane',
    'supprimer',
    'ouvrir',
    'bloc',
    'terminer',
    'secours',
    'restaurer',
  ] satisfies (keyof Projets)[];
  for (const nom of operations) gerer('projets:' + nom, (...args) => moteur.projets({ nom, args } as Operation));
  // Les messages de l'hôte ne partent que vers la page du studio qui a ouvert le port.
  gerer('liaison:ouvrir', (id, cible) => {
    const destinataire = cible as Electron.WebContents;
    const detruire = () => liaisons.fermer(String(id), 0);
    destinataire.once('destroyed', detruire);
    liaisons.ouvrir(String(id), (e) => {
      if ('fin' in e) destinataire.removeListener('destroyed', detruire);
      generations.evenement(String(id), e);
      if (destinataire && !destinataire.isDestroyed()) destinataire.send('studio:liaison', id, e);
    });
  });
  gerer('liaison:poster', (id, message, deuxImages) => {
    if (!message || typeof message !== 'object' || !('agent' in message) || typeof id !== 'string') throw new Error('Demande invalide');
    if (Buffer.byteLength(JSON.stringify(message)) > 48 * 1024 * 1024) throw new Error('Demande trop volumineuse');
    if (message.agent === 'tiktok') demandeTikTok(message);
    else {
      const q = demande(message);
      if (!q.modeTexte && !q.check && !q.collect && (message.agent === 'codex' || message.agent === 'grok')) {
        if (!q.id) throw new Error('Tentative manquante');
        return generations.inscrire(moteur, id, q.id, message.agent, message, deuxImages === true);
      }
    }
    liaisons.poster(id, message);
  });
  gerer('liaison:fermer', (id) => {
    generations.evenement(String(id), { fin: true });
    liaisons.fermer(String(id));
  });
  // prets() relit le disque : des outils installés lors d'un lancement précédent comptent tout de suite.
  gerer('outils:etat', () => {
    outils.prets();
    return outils.etat;
  });
  outils.ecouter((etat) => {
    const contenu = fenetre()?.webContents;
    if (contenu && !contenu.isDestroyed()) contenu.send('studio:outils', etat);
  });
  gerer('maj:etat', () => miseAJour.etat);
  gerer('maj:verifier', () => miseAJour.verifier().then(() => miseAJour.etat));
  gerer('maj:installer', () => {
    miseAJour.installer();
  });
  miseAJour.ecouter((etat) => {
    const contenu = fenetre()?.webContents;
    if (contenu && !contenu.isDestroyed()) contenu.send('studio:maj', etat);
  });
  gerer('comptes:connecter', (agent) => connecter(agent));
  gerer('higgsfield:etat', () => higgsfield.etat());
  gerer('higgsfield:enregistrer', (cle) => higgsfield.enregistrer(cle));
  gerer('higgsfield:oublier', () => higgsfield.oublier());
  gerer('higgsfield:estimer', (secondes, modele, definition) => higgsfield.prix(secondes, modele, definition));
  gerer('higgsfield:couts', (projet, lignes) =>
    higgsfield.couts(lignes, async () => {
      const payees = (await moteur.projets({ nom: 'videosPayantes', args: [String(projet)] })) as TentativeVideo[];
      return payees.filter(({ id }) => !dreamina.connait(id));
    }),
  );
  gerer('higgsfield:creer', (d, cible) => {
    const demande = d as DemandeMagi;
    const source = cible as Electron.WebContents;
    // Un arrêt forcé ferme la page de production. Rien ne doit partir après elle.
    const arreter = () => higgsfield.lacher(demande?.id);
    source.once('destroyed', arreter);
    return higgsfield
      .creer(demande, (envoyer) => generations.inscrireMagi(moteur, demande.id, demande, envoyer))
      .finally(() => source.removeListener('destroyed', arreter));
  });
  gerer('higgsfield:suivre', (id, delai) => higgsfield.suivre(id, delai));
  gerer('higgsfield:lacher', (id) => higgsfield.lacher(id));
  gerer('dreamina:connecter', () => dreamina.connecter());
  gerer('dreamina:oublier', () => dreamina.oublier());
  gerer('dreamina:compte', () => dreamina.compte());
  gerer('dreamina:estimer', (secondes, definition) => dreamina.prix(secondes, definition));
  gerer('dreamina:journal', () => journalDreamina());
  gerer('dreamina:creer', (d, cible) => {
    const demande = d as DemandeSeedance;
    const source = cible as Electron.WebContents;
    const arreter = () => dreamina.lacher(demande?.id);
    source.once('destroyed', arreter);
    return dreamina
      .creer(demande, (envoyer) => generations.inscrireMagi(moteur, demande.id, demande, envoyer))
      .finally(() => source.removeListener('destroyed', arreter));
  });
  gerer('dreamina:suivre', (id, delai) => dreamina.suivre(id, delai));
  gerer('dreamina:lacher', (id) => dreamina.lacher(id));
  gerer('compteTikTok:etat', () => compteTikTok.etat());
  gerer('compteTikTok:connecter', (cle, secret) => compteTikTok.connecter(cle, secret));
  gerer('compteTikTok:annuler', () => compteTikTok.annuler());
  gerer('compteTikTok:relever', () => compteTikTok.relever());
  gerer('compteTikTok:oublier', () => compteTikTok.oublier());
  gerer('fermeture:prete', () => {
    pageVidee?.();
    pageVidee = undefined;
  });
  const permises = new Set(['settings', 'cal_gpt', 'cal_grok', 'cal_claude', 'musiques', 'metaprompt', 'comptes', 'rail', 'videosTikTok']);
  function clesValides(cles: unknown) {
    const liste = Array.isArray(cles) ? cles : [cles];
    if (liste.some((cle) => typeof cle !== 'string' || !permises.has(cle))) throw new Error('Clé de réglage inconnue');
    return liste;
  }
  gerer('stockage:lire', (cles) => stockage.lire(cles == null ? [...permises] : clesValides(cles)));
  gerer('stockage:ecrire', (objet) => {
    if (
      !objet ||
      typeof objet !== 'object' ||
      Array.isArray(objet) ||
      Object.values(objet).some((v) => !v || typeof v !== 'object' || Array.isArray(v))
    )
      throw new Error('Réglages invalides');
    clesValides(Object.keys(objet));
    return stockage.ecrire(objet);
  });
  gerer('stockage:retirer', (cles) => stockage.retirer(clesValides(cles)));
  gerer('dossier:actuel', () => dossiers.actuel());
  gerer('dossier:choisir', async () => {
    const parent = fenetre();
    if (!parent) throw new Error('Fenêtre fermée');
    const { canceled, filePaths } = await dialog.showOpenDialog(parent, {
      title: 'Choisis le dossier des films',
      properties: ['openDirectory', 'createDirectory'],
    });
    return canceled || !filePaths[0] ? null : dossiers.autoriser(filePaths[0]);
  });
  gerer('dossier:oublier', () => dossiers.oublier());
  gerer('dossier:verifier', (id) => typeof id === 'string' && Boolean(dossiers.chemin(id)));
  const sousDossier = () => {
    const { settings } = stockage.lire('settings') as { settings?: { folder?: unknown } };
    return typeof settings?.folder === 'string' ? settings.folder : 'Studio';
  };
  // La page ne donne aucun chemin : seule la destination en cours s'ouvre.
  gerer('dossier:ouvrir', async () => {
    if (await shell.openPath(dossiers.courant(sousDossier()))) throw new Error('Dossier impossible à ouvrir. Vérifie ses droits.');
  });
  gerer('dossier:montrer', async (projet) => {
    const film = JSON.parse(String((await moteur.projets({ nom: 'lire', args: ['pkgs', String(projet)] })) ?? 'null'));
    if (typeof film?.id !== 'string' || typeof film.title !== 'string') throw new Error('Film inconnu.');
    const cible = dossiers.film(film.id, film.title, sousDossier());
    if (!cible) return false;
    if (await shell.openPath(cible)) throw new Error('Dossier impossible à ouvrir. Vérifie ses droits.');
    return true;
  });
  gerer('telechargements:ouvrir', (demande) => telechargements.ouvrir((demande ?? {}) as { chemin: unknown; taille: unknown }));
  gerer('telechargements:bloc', (id, donnees) => telechargements.bloc(id, donnees));
  gerer('telechargements:terminer', (id, empreinte) => telechargements.terminer(id, empreinte));
  gerer('telechargements:annuler', (id) => telechargements.annuler(id));
  gerer('notifier', (message) => {
    if (typeof message !== 'string' || !message.trim()) throw new Error('Notification invalide');
    if (!Notification.isSupported()) return;
    new Notification({
      title: 'ClipClap',
      body: message.slice(0, 500),
      icon: icone,
    }).show();
  });
  void atelier.reprendre();
}
