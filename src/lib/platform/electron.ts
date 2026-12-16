/* Dans l'application de bureau, remplace les API chrome.* dont le studio se sert par le pont de la coquille
   (desktop/src/preload.ts). Seuls les contrats réellement utilisés sont reproduits : le reste du studio
   ne change pas entre l'extension et l'app. Dans l'extension, ce module ne fait rien. */

/** Même valeur que EXTENSION_ID côté coquille : le montage refuse un script venu d'ailleurs. */
export const APP_ID = 'studio-desktop';
/** Taille des blocs envoyés à la coquille : une sauvegarde de plusieurs Go ne passe jamais en un seul message. */
export const BLOC = 8 * 1024 * 1024;

export interface Pont {
  pont: number;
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

export function chromeDeBureau(pont: Pont, origine: string): typeof chrome {
  const local = {
    get: (cles?: unknown) => pont.stockage.lire(cles ?? null),
    set: (objet: Record<string, unknown>) => pont.stockage.ecrire(objet),
    remove: (cles: unknown) => pont.stockage.retirer(cles),
  };
  const api = {
    runtime: {
      id: APP_ID,
      getURL: (chemin: string) => `${origine}/${String(chemin).replace(/^\/+/, '')}`,
      lastError: undefined,
      // La liaison locale arrive dans l'app avec sa propre version : acp.ts affiche alors « Liaison locale indisponible ».
      connectNative() {
        throw new Error('Liaison locale absente');
      },
    },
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
