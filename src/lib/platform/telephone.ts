/** Lien ouvert sur le réseau local pour un seul film. `expire` est une date en millisecondes. `miniature` et `texte` disent ce qui part avec le film. */
export type LienTelephone = { adresse: string; expire: number; miniature: boolean; texte: boolean };
export interface Telephone {
  /** Remplace le lien précédent. Un échec revient avec une phrase à afficher. */
  ouvrir(projet: string): Promise<LienTelephone | { erreur: string }>;
  fermer(): Promise<void>;
}
