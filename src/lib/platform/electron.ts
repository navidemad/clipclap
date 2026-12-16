/* Dans l'application de bureau, remplace les API chrome.* dont le studio se sert par le pont de la coquille
   (desktop/src/preload.ts). Seuls les contrats réellement utilisés sont reproduits : le reste du studio
   ne change pas entre l'extension et l'app. Dans l'extension, ce module ne fait rien. */

/** Même valeur que EXTENSION_ID côté coquille : le montage refuse un script venu d'ailleurs. */
export const APP_ID = 'studio-desktop';
/** Taille des blocs envoyés à la coquille : une sauvegarde de plusieurs Go ne passe jamais en un seul message. */
export const BLOC = 8 * 1024 * 1024;

/** État des outils IA (Node, Claude Code, Codex, Grok Build), téléchargés une fois par l'app. */
export type EtatOutils =
  { etat: 'absents' } | { etat: 'installation'; progression: number } | { etat: 'prets' } | { etat: 'erreur'; message: string };
type Evenement = { message: unknown } | { fin: true; erreur?: string };
export type AgentCompte = 'claude' | 'codex' | 'grok';

export interface Pont {
  pont: number;
  liaison: {
    ouvrir(rappel: (e: Evenement) => void): Promise<string>;
    poster(id: string, message: unknown): Promise<void>;
    fermer(id: string): Promise<void>;
  };
  outils: { etat(): Promise<EtatOutils>; ecouter(f: (etat: EtatOutils) => void): () => void };
  comptes: { connecter(agent: AgentCompte): Promise<void> };
  fermeture: { preparer(f: () => Promise<void>): void };
  stockage: {
    lire(cles?: unknown): Promise<Record<string, unknown>>;
    ecrire(objet: Record<string, unknown>): Promise<void>;
    retirer(cles: unknown): Promise<void>;
  };
  telechargements: {
    ouvrir(demande: { chemin: string; conflit?: string; taille: number }): Promise<string>;
    bloc(id: string, donnees: Uint8Array): Promise<void>;
    terminer(id: string): Promise<number>;
    annuler(id: string): Promise<void>;
    chercher(id: number): Promise<chrome.downloads.DownloadItem | null>;
    montrer(id: number): Promise<void>;
  };
  notifier(titre: string, message: string): Promise<void>;
}

// Electron préfixe les erreurs de la coquille (« Error invoking remote method … ») : l'utilisateur ne voit que la cause.
function cause(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  if (/ENOSPC|no space left/i.test(message)) return new Error('Espace disque insuffisant. Libère de la place puis réessaie.');
  if (/EACCES|EPERM|read-only/i.test(message)) return new Error('Écriture refusée dans Téléchargements. Vérifie les droits du dossier.');
  return new Error(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
}

async function telecharger(pont: Pont, { url, filename, conflictAction }: chrome.downloads.DownloadOptions) {
  if (!filename) throw new Error('Nom de fichier manquant');
  const blob = await (await fetch(url)).blob();
  let id: string;
  try {
    id = await pont.telechargements.ouvrir({ chemin: filename, conflit: conflictAction, taille: blob.size });
  } catch (e) {
    throw cause(e);
  }
  try {
    for (let debut = 0; debut < blob.size; debut += BLOC) {
      await pont.telechargements.bloc(id, new Uint8Array(await blob.slice(debut, debut + BLOC).arrayBuffer()));
    }
    // La coquille ne répond qu'une fois le fichier complet, synchronisé et à sa place.
    return await pont.telechargements.terminer(id);
  } catch (e) {
    await pont.telechargements.annuler(id).catch(() => {});
    throw cause(e);
  }
}

type Ecouteurs<F> = { addListener(f: F): void; removeListener(f: F): void; hasListener(f: F): boolean };
function ecouteurs<F>(liste: Set<F>): Ecouteurs<F> {
  return { addListener: (f) => void liste.add(f), removeListener: (f) => void liste.delete(f), hasListener: (f) => liste.has(f) };
}

/**
 * Port vers la liaison locale, rendu tout de suite comme chrome.runtime.connectNative : les messages postés avant
 * l'ouverture attendent, et une rupture renseigne chrome.runtime.lastError le temps de prévenir les écouteurs.
 */
function portNatif(pont: Pont, runtime: { lastError?: { message: string } }) {
  const messages = new Set<(message: unknown, port: chrome.runtime.Port) => void>();
  const deconnexions = new Set<(port: chrome.runtime.Port) => void>();
  const attente: unknown[] = [];
  let id: string | undefined;
  let ferme = false;
  const rompre = (erreur: string) => {
    if (ferme) return;
    ferme = true;
    runtime.lastError = { message: erreur };
    try {
      for (const f of deconnexions) f(port);
    } finally {
      runtime.lastError = undefined;
    }
  };
  const envoyer = (message: unknown) =>
    pont.liaison.poster(id as string, message).catch(() => rompre('Error when communicating with the native messaging host.'));
  const port = {
    name: '',
    onMessage: ecouteurs(messages),
    onDisconnect: ecouteurs(deconnexions),
    postMessage(message: unknown) {
      if (ferme) throw new Error('Attempting to use a disconnected port object');
      if (id) void envoyer(message);
      else attente.push(message);
    },
    // Comme dans Chrome, celui qui se déconnecte n'est pas prévenu par onDisconnect.
    disconnect() {
      if (ferme) return;
      ferme = true;
      if (id) void pont.liaison.fermer(id).catch(() => {});
    },
  } as unknown as chrome.runtime.Port;
  pont.liaison
    .ouvrir((e) => {
      if ('message' in e) {
        if (!ferme) for (const f of messages) f(e.message, port);
      } else rompre(e.erreur ?? 'Native host has exited.');
    })
    .then(
      (ouvert) => {
        id = ouvert;
        if (ferme) return void pont.liaison.fermer(ouvert).catch(() => {});
        for (const message of attente.splice(0)) void envoyer(message);
      },
      (e) => rompre(cause(e).message),
    );
  return port;
}

export function chromeDeBureau(pont: Pont, origine: string): typeof chrome {
  const local = {
    get: (cles?: unknown) => pont.stockage.lire(cles ?? null),
    set: (objet: Record<string, unknown>) => pont.stockage.ecrire(objet),
    remove: (cles: unknown) => pont.stockage.retirer(cles),
  };
  const runtime: { id: string; getURL(chemin: string): string; lastError?: { message: string }; connectNative(nom: string): unknown } = {
    id: APP_ID,
    getURL: (chemin: string) => `${origine}/${String(chemin).replace(/^\/+/, '')}`,
    lastError: undefined,
    connectNative(nom: string) {
      if (nom !== 'fr.studio.acp') throw new Error('Liaison inconnue');
      return portNatif(pont, runtime);
    },
  };
  const api = {
    runtime,
    storage: { local },
    downloads: {
      download: (options: chrome.downloads.DownloadOptions) => telecharger(pont, options),
      search: async ({ id }: chrome.downloads.DownloadQuery) => {
        const element = typeof id === 'number' ? await pont.telechargements.chercher(id) : null;
        return element ? [element] : [];
      },
      show: (id: number) => void pont.telechargements.montrer(id),
    },
    notifications: {
      create(...args: unknown[]) {
        const options = (typeof args[0] === 'string' ? args[1] : args[0]) as chrome.notifications.NotificationOptions;
        void pont.notifier(options?.title ?? 'Studio local', options?.message ?? '').catch(() => {});
      },
    },
  };
  return api as unknown as typeof chrome;
}

const pont = (globalThis as { studioBridge?: Pont }).studioBridge;
if (pont) (globalThis as { chrome?: typeof chrome }).chrome = chromeDeBureau(pont, location.origin);

/** Services propres à l'app de bureau (outils IA, connexion des comptes) ; absents ailleurs. */
export const bureau = pont?.outils && pont.comptes ? { outils: pont.outils, comptes: pont.comptes, fermeture: pont.fermeture } : undefined;
