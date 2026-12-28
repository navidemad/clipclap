// Seul pont entre la page et la coquille. La page ne transmet jamais un chemin absolu ni un programme :
// la coquille choisit les dossiers et vérifie chaque appel (voir pont.ts).

import { contextBridge, ipcRenderer } from 'electron';
import type { EtatMiseAJour, EtatOutils, Evenement, Pont } from '../../src/lib/platform/contrat.ts';

import type { EtatMontage } from '../../src/lib/platform/montage.ts';
import type { SuiviVoix } from '../../src/lib/platform/transcription.ts';
import type { TravailProduction } from '../../src/lib/platform/travaux.ts';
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
const ecouteursMaj = new Set<(etat: EtatMiseAJour) => void>();
ipcRenderer.on('studio:maj', (_event, etat: EtatMiseAJour) => {
  for (const f of ecouteursMaj) f(etat);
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
const ecouteursProduction = new Set<(e: TravailProduction) => void>();
ipcRenderer.on('studio:travaux', (_event, etat: TravailProduction) => {
  for (const f of ecouteursProduction) f(etat);
});
const ecouteursVoix = new Set<(e: SuiviVoix) => void>();
ipcRenderer.on('studio:transcription', (_e, etat: SuiviVoix) => {
  for (const f of ecouteursVoix) f(etat);
});
if (process.isMainFrame && location.href === 'studio://app/transcription.html') {
  contextBridge.exposeInMainWorld('voix', {
    source: appel('voix:source'),
    passage: appel('voix:passage'),
    progression: appel('voix:progression'),
    fin: appel('voix:fin'),
  });
}
const studio = {
  bureau: {
    archive: appel('archive'),
    destination: appel('destination'),
    ecouter(f: () => void) {
      const signal = () => f();
      ipcRenderer.on('studio:destination', signal);
      return () => {
        ipcRenderer.off('studio:destination', signal);
      };
    },
  },
  transcription: {
    lancer: appel('transcription:lancer'),
    annuler: appel('transcription:annuler'),
    etat: appel('transcription:etat'),
    ecouter(f: (s: SuiviVoix) => void) {
      ecouteursVoix.add(f);
      return () => ecouteursVoix.delete(f);
    },
  },
  travaux: {
    revision: appel('travaux:revision'),
    lancer: appel('travaux:lancer'),
    liste: appel('travaux:liste'),
    arreter: appel('travaux:arreter'),
    ecouter(f: (e: TravailProduction) => void) {
      ecouteursProduction.add(f);
      return () => ecouteursProduction.delete(f);
    },
  },
  montage: {
    lancer: appel('montage:lancer'),
    etat: appel('montage:etat'),
    annuler: appel('montage:annuler'),
    gains: appel('montage:gains'),
    montrer: appel('montage:montrer'),
    ecouter(f: (e: EtatMontage) => void) {
      ecouteursMontage.add(f);
      return () => ecouteursMontage.delete(f);
    },
  },
  telephone: { ouvrir: appel('telephone:ouvrir'), fermer: appel('telephone:fermer') },
  pont: 3,
  liaison: liaison(transport),
  projets: {
    active: appel('projets:active'),
    preparer: appel('projets:preparer'),
    valider: appel('projets:valider'),
    lire: appel('projets:lire'),
    medias: appel('projets:medias'),
    catalogue: appel('projets:catalogue'),
    cles: appel('projets:cles'),
    instantane: appel('projets:instantane'),
    supprimer: appel('projets:supprimer'),
    ouvrir: appel('projets:ouvrir'),
    bloc: appel('projets:bloc'),
    terminer: appel('projets:terminer'),
    secours: appel('projets:secours'),
    restaurer: appel('projets:restaurer'),
  },
  outils: {
    etat: appel('outils:etat'),
    ecouter(f: (etat: EtatOutils) => void) {
      ecouteursOutils.add(f);
      return () => ecouteursOutils.delete(f);
    },
  },
  miseAJour: {
    etat: appel('maj:etat'),
    verifier: appel('maj:verifier'),
    installer: appel('maj:installer'),
    ecouter(f: (etat: EtatMiseAJour) => void) {
      ecouteursMaj.add(f);
      return () => ecouteursMaj.delete(f);
    },
  },
  comptes: { connecter: appel('comptes:connecter') },
  higgsfield: {
    etat: appel('higgsfield:etat'),
    enregistrer: appel('higgsfield:enregistrer'),
    oublier: appel('higgsfield:oublier'),
    estimer: appel('higgsfield:estimer'),
    couts: appel('higgsfield:couts'),
  },
  dreamina: {
    connecter: appel('dreamina:connecter'),
    oublier: appel('dreamina:oublier'),
    compte: appel('dreamina:compte'),
    estimer: appel('dreamina:estimer'),
    journal: appel('dreamina:journal'),
  },
  compteTikTok: {
    etat: appel('compteTikTok:etat'),
    connecter: appel('compteTikTok:connecter'),
    annuler: appel('compteTikTok:annuler'),
    relever: appel('compteTikTok:relever'),
    oublier: appel('compteTikTok:oublier'),
  },
  fermeture: {
    preparer(f: () => unknown) {
      avantFermeture = f;
    },
  },
  radar: {
    lire: appel('radar:lire'),
    oublier: appel('radar:oublier'),
    historique: appel('radar:historique'),
    archive: appel('radar:archive'),
    suivies: appel('radar:suivies'),
    suivre: appel('radar:suivre'),
    analyses: appel('radar:analyses'),
    garderAnalyse: appel('radar:garderAnalyse'),
    lectures: appel('radar:lectures'),
    garderLectures: appel('radar:garderLectures'),
    textes: appel('radar:textes'),
    garderTextes: appel('radar:garderTextes'),
    apparitions: appel('radar:apparitions'),
    visiter: appel('radar:visiter'),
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
    ouvrir: appel('dossier:ouvrir'),
    montrer: appel('dossier:montrer'),
  },
  telechargements: {
    ouvrir: appel('telechargements:ouvrir'),
    bloc: appel('telechargements:bloc'),
    terminer: appel('telechargements:terminer'),
    annuler: appel('telechargements:annuler'),
  },
  notifier: appel('notifier'),
} satisfies Pont;
if (process.isMainFrame && location.href.split('#')[0] === 'studio://app/studio.html') {
  contextBridge.exposeInMainWorld('studio', studio);
}

if (process.isMainFrame && location.href === 'studio://app/atelier.html') {
  const { active, lire, medias, ouvrir, bloc, terminer, valider } = studio.projets;
  contextBridge.exposeInMainWorld('studio', {
    projets: { active, lire, medias, ouvrir, bloc, terminer, valider },
    liaison: studio.liaison,
    higgsfield: { creer: appel('higgsfield:creer'), suivre: appel('higgsfield:suivre'), lacher: appel('higgsfield:lacher') },
    dreamina: { creer: appel('dreamina:creer'), suivre: appel('dreamina:suivre'), lacher: appel('dreamina:lacher') },
    telechargements: studio.telechargements,
    stockage: { lire: studio.stockage.lire },
    dossier: { actuel: studio.dossier.actuel, verifier: studio.dossier.verifier },
    notifier: () => Promise.resolve(),
  });
  contextBridge.exposeInMainWorld('atelier', {
    debut: appel('atelier:debut'),
    fin: appel('atelier:fin'),
    progres: appel('atelier:progres'),
    interruption(f: (immediat: boolean) => void) {
      ipcRenderer.on('studio:interruption', (_event, i) => f(i));
    },
  });
}
