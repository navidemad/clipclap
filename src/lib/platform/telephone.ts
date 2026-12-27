/** Nom et adresse TikTok de la musique choisie : ClipClap ne l’ajoute jamais au film. */
export type MusiqueEnvoyee = { titre: string; lien: string };
/** Lien ouvert sur le réseau local pour un seul film. `expire` est une date en millisecondes. `miniature`, `texte` et `musique` disent ce qui part avec le film. */
export type LienTelephone = { adresse: string; expire: number; miniature: boolean; texte: boolean; musique?: MusiqueEnvoyee };
export interface Telephone {
  /** Remplace le lien précédent. Un échec revient avec une phrase à afficher. */
  ouvrir(projet: string): Promise<LienTelephone | { erreur: string }>;
  fermer(): Promise<void>;
}
