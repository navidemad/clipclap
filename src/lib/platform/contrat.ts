// Contrat de la page et du preload. Aucune dépendance à Node, Electron ou Svelte.
declare global {
  interface Window {
    readonly studio: Pont;
  }
}

/** État des outils IA (Node, Claude Code, Codex, Grok Build), téléchargés une fois par l'app. */
export type EtatOutils =
  { etat: 'absents' } | { etat: 'installation'; progression: number } | { etat: 'prets' } | { etat: 'erreur'; message: string };
export type Evenement = { message: unknown } | { fin: true; erreur?: string };
export type AgentCompte = 'claude' | 'codex' | 'grok';

export interface Pont {
  pont: 3;
  version(): Promise<{ coquille: string; pont: 3; plateforme: string }>;
  liaison: {
    ouvrir(rappel: (e: Evenement) => void): Promise<string>;
    poster(id: string, message: unknown): Promise<void>;
    fermer(id: string): Promise<void>;
  };
  outils: { etat(): Promise<EtatOutils>; ecouter(f: (etat: EtatOutils) => void): () => void };
  comptes: { connecter(agent: AgentCompte): Promise<void> };
  fermeture: { preparer(f: () => Promise<void>): void };
  stockage: {
    lire(cles?: string | string[] | null): Promise<Record<string, unknown>>;
    ecrire(objet: Record<string, unknown>): Promise<void>;
    retirer(cles: string | string[]): Promise<void>;
  };
  telechargements: {
    ouvrir(demande: { chemin: string; conflit?: string; taille: number }): Promise<string>;
    bloc(id: string, donnees: Uint8Array): Promise<void>;
    terminer(id: string): Promise<number>;
    annuler(id: string): Promise<void>;
    chercher(
      id: number,
    ): Promise<{ id: number; filename: string; fileSize: number; exists: boolean; state: 'complete'; byExtensionId: string } | null>;
    montrer(id: number): Promise<void>;
  };
  notifier(message: string): Promise<void>;
}
