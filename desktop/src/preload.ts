// Seul pont entre la page et la coquille. La page ne transmet jamais un chemin absolu ni un programme :
// la coquille choisit les dossiers et vérifie chaque appel (voir pont.ts).
import { contextBridge, ipcRenderer } from 'electron';

const appel =
  (canal: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(`studio:${canal}`, ...args);

contextBridge.exposeInMainWorld('studioBridge', {
  pont: 1,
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
