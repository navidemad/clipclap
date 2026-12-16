// Adaptateur transitoire pour les ports ACP.
import type { Pont } from './contrat';

export type { AgentCompte, EtatOutils } from './contrat';

// Electron préfixe les erreurs de la coquille (« Error invoking remote method … ») : l'utilisateur ne voit que la cause.
export function cause(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  if (/ENOSPC|no space left/i.test(message)) return new Error('Espace disque insuffisant. Libère de la place puis réessaie.');
  if (/EACCES|EPERM|read-only/i.test(message)) return new Error('Écriture refusée. Vérifie les droits du dossier.');
  return new Error(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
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

export function chromeDeBureau(pont: Pont): typeof chrome {
  const runtime: { lastError?: { message: string }; connectNative(nom: string): unknown } = {
    lastError: undefined,
    connectNative(nom: string) {
      if (nom !== 'fr.studio.acp') throw new Error('Liaison inconnue');
      return portNatif(pont, runtime);
    },
  };
  return { runtime } as unknown as typeof chrome;
}

const pont = globalThis.window?.studio;
if (pont?.liaison) (globalThis as { chrome?: typeof chrome }).chrome = chromeDeBureau(pont);

/** Services propres à l'app de bureau (outils IA, connexion des comptes) ; absents ailleurs. */
export const bureau = pont?.outils && pont.comptes ? { outils: pont.outils, comptes: pont.comptes, fermeture: pont.fermeture } : undefined;
