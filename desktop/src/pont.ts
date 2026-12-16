// Appels de la page vers la coquille. Chaque appel doit venir du cadre principal de la fenêtre du Studio,
// chargé depuis studio://app : une page tierce ou un cadre intégré ne peut rien demander.
import { type BrowserWindow, dialog, type IpcMainInvokeEvent, ipcMain, Notification, shell } from 'electron';
import { demande, demandeTikTok } from '../../scripts/acp/protocole.mjs';
import type { DemandeMontage } from '../../src/lib/platform/montage.ts';
import type { Projets } from '../../src/lib/platform/projets.ts';
import { montageCommand } from './commande.ts';
import type { Dossiers } from './dossiers.ts';
import type { Generations } from './generations.ts';
import type { Liaisons } from './liaison.ts';
import type { Operation } from './moteur/commandes.ts';
import type { Montages } from './moteur/montages.ts';
import type { Moteur } from './moteur/supervision.ts';
import type { Outils } from './outils.ts';
import type { Stockage } from './stockage.ts';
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
  stockage,
  telechargements,
  dossiers,
  version,
  icone,
  liaisons,
  outils,
  connecter,
}: {
  fenetre: () => BrowserWindow | null;
  moteur: Moteur;
  generations: Generations;
  montages: Montages;
  stockage: Stockage;
  telechargements: Telechargements;
  dossiers: Dossiers;
  version: string;
  icone?: string;
  liaisons: Liaisons;
  outils: Outils;
  connecter: (agent: unknown) => Promise<void>;
}) {
  const gerer = (canal: string, f: (...args: unknown[]) => unknown) =>
    ipcMain.handle(`studio:${canal}`, (event, ...args) => {
      if (!appelValide(event, fenetre())) throw new Error('Appel refusé');
      return f(...args);
    });
  gerer('montage:lancer', (d) => montages.lancer(d as DemandeMontage));
  gerer('montage:annuler', (p) => montages.annuler(String(p)));
  gerer('montage:etat', (p) => montages.etat(String(p)));
  gerer('montage:montrer', (p) => shell.showItemInFolder(montages.chemin(String(p))));
  gerer('version', () => ({ coquille: version, pont: 3, plateforme: process.platform }));
  // Seules ces opérations sont appelables depuis la page. Le moteur valide chaque valeur avant écriture.
  const operations = [
    'active',
    'preparer',
    'valider',
    'lire',
    'cles',
    'instantane',
    'supprimer',
    'ouvrir',
    'bloc',
    'terminer',
  ] satisfies (keyof Projets)[];
  for (const nom of operations) gerer('projets:' + nom, (...args) => moteur.projets({ nom, args } as Operation));
  // Les messages de l'hôte ne partent que vers la page du studio qui a ouvert le port.
  gerer('liaison:ouvrir', (id) => {
    const destinataire = fenetre()?.webContents;
    liaisons.ouvrir(String(id), (e) => {
      generations.evenement(String(id), e);
      if (destinataire && !destinataire.isDestroyed()) destinataire.send('studio:liaison', id, e);
    });
  });
  gerer('liaison:poster', (id, message) => {
    if (!message || typeof message !== 'object' || !('agent' in message) || typeof id !== 'string') throw new Error('Demande invalide');
    if (Buffer.byteLength(JSON.stringify(message)) > 48 * 1024 * 1024) throw new Error('Demande trop volumineuse');
    if (message.agent === 'tiktok') demandeTikTok(message);
    else {
      const q = demande(message);
      if (!q.modeTexte && !q.check && !q.collect && (message.agent === 'codex' || message.agent === 'grok')) {
        if (!q.id) throw new Error('Tentative manquante');
        return generations.inscrire(moteur, id, q.id, message.agent, message);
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
  gerer('comptes:connecter', (agent) => connecter(agent));
  gerer('fermeture:prete', () => {
    pageVidee?.();
    pageVidee = undefined;
  });
  const permises = new Set(['settings', 'cal_gpt', 'cal_grok', 'cal_claude', 'metaprompt']);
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
  gerer('telechargements:ouvrir', (demande) => telechargements.ouvrir((demande ?? {}) as { chemin: unknown; taille: unknown }));
  gerer('telechargements:bloc', (id, donnees) => telechargements.bloc(id, donnees));
  gerer('telechargements:terminer', (id) => telechargements.terminer(id));
  gerer('telechargements:annuler', (id) => telechargements.annuler(id));
  gerer('telechargements:script', (id, relatif, copier) => {
    if (typeof relatif !== 'string' || !/\/montage\.(sh|bat)$/.test(relatif) || typeof copier !== 'boolean')
      throw new Error('Script inconnu');
    const chemin = telechargements.retrouver(id, relatif);
    if (copier) return montageCommand(chemin);
    shell.showItemInFolder(chemin);
  });
  gerer('notifier', (message) => {
    if (typeof message !== 'string' || !message.trim()) throw new Error('Notification invalide');
    if (!Notification.isSupported()) return;
    new Notification({
      title: 'Studio local',
      body: message.slice(0, 500),
      icon: icone,
    }).show();
  });
}
