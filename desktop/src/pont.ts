// Appels de la page vers la coquille. Chaque appel doit venir du cadre principal de la fenêtre du Studio,
// chargé depuis studio://app : une page tierce ou un cadre intégré ne peut rien demander.
import { type BrowserWindow, type IpcMainInvokeEvent, ipcMain, Notification, shell } from 'electron';
import { estStudio } from './chemins.ts';
import type { Liaisons } from './liaison.ts';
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
  return estStudio(frame.url);
}

export function brancherPont({
  fenetre,
  stockage,
  telechargements,
  version,
  icone,
  liaisons,
  outils,
  connecter,
}: {
  fenetre: () => BrowserWindow | null;
  stockage: Stockage;
  telechargements: Telechargements;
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
  gerer('version', () => ({ coquille: version, pont: 2, plateforme: process.platform }));
  // Les messages de l'hôte ne partent que vers la page du studio qui a ouvert le port.
  gerer('liaison:ouvrir', (id) => {
    const destinataire = fenetre()?.webContents;
    liaisons.ouvrir(String(id), (e) => {
      if (destinataire && !destinataire.isDestroyed()) destinataire.send('studio:liaison', id, e);
    });
  });
  gerer('liaison:poster', (id, message) => liaisons.poster(String(id), message));
  gerer('liaison:fermer', (id) => liaisons.fermer(String(id)));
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
  gerer('stockage:lire', (cles) => stockage.lire(cles));
  gerer('stockage:ecrire', (objet) => stockage.ecrire(objet));
  gerer('stockage:retirer', (cles) => stockage.retirer(cles));
  gerer('telechargements:ouvrir', (demande) => telechargements.ouvrir((demande ?? {}) as { chemin: unknown; taille: unknown }));
  gerer('telechargements:bloc', (id, donnees) => telechargements.bloc(id, donnees));
  gerer('telechargements:terminer', (id) => telechargements.terminer(id));
  gerer('telechargements:annuler', (id) => telechargements.annuler(id));
  gerer('telechargements:chercher', (id) => telechargements.chercher(id));
  gerer('telechargements:montrer', (id) => {
    const chemin = telechargements.chemin(id);
    if (chemin) shell.showItemInFolder(chemin);
  });
  gerer('notifier', (titre, message) => {
    if (!Notification.isSupported()) return;
    new Notification({
      title: String(titre ?? 'Studio local').slice(0, 120),
      body: String(message ?? '').slice(0, 500),
      icon: icone,
    }).show();
  });
}
