export type { AgentCompte, EtatOutils } from './contrat.ts';

// Electron préfixe les erreurs de la coquille (« Error invoking remote method … ») : l'utilisateur ne voit que la cause.
export function cause(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  if (/ENOSPC|no space left/i.test(message)) return new Error('Espace disque insuffisant. Libère de la place puis réessaie.');
  if (/EACCES|EPERM|read-only/i.test(message)) return new Error('Écriture refusée. Vérifie les droits du dossier.');
  return new Error(message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, ''));
}

const pont = globalThis.window?.studio;
/** Services propres à l'app de bureau (outils IA, connexion des comptes) ; absents ailleurs. */
export const bureau = pont?.outils && pont.comptes ? { outils: pont.outils, comptes: pont.comptes, fermeture: pont.fermeture } : undefined;
