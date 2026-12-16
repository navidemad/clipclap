// Seul pont entre la page et la coquille. La page ne transmet jamais un chemin absolu ni un programme :
// la coquille choisit les dossiers et vérifie chaque appel (voir pont.ts).
import { contextBridge, ipcRenderer } from 'electron';

const appel =
  (canal: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(`studio:${canal}`, ...args);

// Messages de l'hôte vers la page : un rappel par port, inscrit avant le lancement pour ne rien perdre.
type Evenement = { message: unknown } | { fin: true; erreur?: string };
const rappels = new Map<string, (e: Evenement) => void>();
ipcRenderer.on('studio:liaison', (_event, id: string, e: Evenement) => {
  rappels.get(id)?.(e);
  if ('fin' in e) rappels.delete(id);
});
const ecouteursOutils = new Set<(etat: unknown) => void>();
ipcRenderer.on('studio:outils', (_event, etat: unknown) => {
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

contextBridge.exposeInMainWorld('studioBridge', {
  pont: 2,
  liaison: {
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
    fermer: appel('liaison:fermer'),
  },
  outils: {
    etat: appel('outils:etat'),
    ecouter(f: (etat: unknown) => void) {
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
  telechargements: {
    ouvrir: appel('telechargements:ouvrir'),
    bloc: appel('telechargements:bloc'),
    terminer: appel('telechargements:terminer'),
    annuler: appel('telechargements:annuler'),
    chercher: appel('telechargements:chercher'),
    montrer: appel('telechargements:montrer'),
  },
  notifier: appel('notifier'),
});
