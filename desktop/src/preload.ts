// Seul pont entre la page et la coquille. La page ne transmet jamais un chemin absolu ni un programme :
// la coquille choisit les dossiers et vérifie chaque appel (voir pont.ts).

import { contextBridge, ipcRenderer } from 'electron';
import type { EtatOutils, Evenement, Pont } from '../../src/lib/platform/contrat.ts';

import type { EtatMontage } from '../../src/lib/platform/montage.ts';
import { liaison } from './demande.ts';

const appel =
  (canal: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(`studio:${canal}`, ...args);

// Messages de l'hôte vers la page : un rappel par port, inscrit avant le lancement pour ne rien perdre.
const rappels = new Map<string, (e: Evenement) => void>();
ipcRenderer.on('studio:liaison', (_event, id: string, e: Evenement) => {
  rappels.get(id)?.(e);
  if ('fin' in e) rappels.delete(id);
});
const ecouteursOutils = new Set<(etat: EtatOutils) => void>();
ipcRenderer.on('studio:outils', (_event, etat: EtatOutils) => {
  for (const f of ecouteursOutils) f(etat);
});

// Avant la fermeture : la page enregistre ce qui attend encore (journal, réglages), puis la coquille ferme.
let avantFermeture: (() => unknown) | undefined;
ipcRenderer.on('studio:fermeture', () => {
  void Promise.resolve()
    .then(() => avantFermeture?.())
    .catch(() => {})
    .finally(() => ipcRenderer.invoke('studio:fermeture:prete'));
});

const transport = {
  async ouvrir(rappel: (e: Evenement) => void) {
    const id = crypto.randomUUID();
    rappels.set(id, rappel);
    try {
      await ipcRenderer.invoke('studio:liaison:ouvrir', id);
    } catch (e) {
      rappels.delete(id);
      throw e;
    }
    return id;
  },
  poster: appel('liaison:poster'),
  async fermer(id: string) {
    rappels.delete(id);
    await ipcRenderer.invoke('studio:liaison:fermer', id);
  },
};

const ecouteursMontage = new Set<(e: EtatMontage) => void>();
ipcRenderer.on('studio:montage', (_event, etat: EtatMontage) => {
  for (const f of ecouteursMontage) f(etat);
});
const studio = {
  montage: {
    lancer: appel('montage:lancer'),
    etat: appel('montage:etat'),
    annuler: appel('montage:annuler'),
    montrer: appel('montage:montrer'),
    ecouter(f: (e: EtatMontage) => void) {
      ecouteursMontage.add(f);
      return () => ecouteursMontage.delete(f);
    },
  },
  pont: 3,
  liaison: liaison(transport),
  projets: {
    active: appel('projets:active'),
    preparer: appel('projets:preparer'),
    valider: appel('projets:valider'),
    lire: appel('projets:lire'),
    cles: appel('projets:cles'),
    instantane: appel('projets:instantane'),
    supprimer: appel('projets:supprimer'),
    ouvrir: appel('projets:ouvrir'),
    bloc: appel('projets:bloc'),
    terminer: appel('projets:terminer'),
  },
  outils: {
    etat: appel('outils:etat'),
    ecouter(f: (etat: EtatOutils) => void) {
      ecouteursOutils.add(f);
      return () => ecouteursOutils.delete(f);
    },
  },
  comptes: { connecter: appel('comptes:connecter') },
  fermeture: {
    preparer(f: () => unknown) {
      avantFermeture = f;
    },
  },
  version: appel('version'),
  stockage: {
    lire: appel('stockage:lire'),
    ecrire: appel('stockage:ecrire'),
    retirer: appel('stockage:retirer'),
  },
  dossier: {
    actuel: appel('dossier:actuel'),
    choisir: appel('dossier:choisir'),
    oublier: appel('dossier:oublier'),
    verifier: appel('dossier:verifier'),
  },
  telechargements: {
    ouvrir: appel('telechargements:ouvrir'),
    bloc: appel('telechargements:bloc'),
    terminer: appel('telechargements:terminer'),
    annuler: appel('telechargements:annuler'),
    script: appel('telechargements:script'),
  },
  notifier: appel('notifier'),
} satisfies Pont;
if (process.isMainFrame && location.href.split('#')[0] === 'studio://app/studio.html') {
  contextBridge.exposeInMainWorld('studio', studio);
}
