/** Lien ouvert sur le réseau local pour un seul film. `expire` est une date en millisecondes. */
export type LienTelephone = { adresse: string; expire: number };
export interface Telephone {
  /** Remplace le lien précédent. Un échec revient avec une phrase à afficher. */
  ouvrir(projet: string): Promise<LienTelephone | { erreur: string }>;
  fermer(): Promise<void>;
}
