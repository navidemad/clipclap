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

export type Dossier = { id: string; name: string };
export type Recu = { id: number; nom: string; taille: number };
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
  dossier: {
    actuel(): Promise<Dossier | null>;
    choisir(): Promise<Dossier | null>;
    oublier(): Promise<void>;
    verifier(id: string): Promise<boolean>;
  };
  telechargements: {
    ouvrir(demande: { chemin: string; dossier?: string; conflit?: 'overwrite' | 'uniquify'; taille: number }): Promise<string>;
    bloc(id: string, donnees: Uint8Array): Promise<void>;
    terminer(id: string): Promise<Recu>;
    annuler(id: string): Promise<void>;
    script(id: number, relatif: string, copier: boolean): Promise<string | undefined>;
  };
  notifier(message: string): Promise<void>;
}
