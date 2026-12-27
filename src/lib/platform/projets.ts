// Les identifiants de média ne sont jamais des chemins. Les objets File conservent leur nom et leur date.
export type Media = { id: string; taille: number; type: string; nom?: string; modifie?: number };
export type Magasin = 'state' | 'media' | 'pkgs';
export type Ligne = ['state' | 'pkgs', string, string] | ['media', string, Media];
export type Prise = { cle: string; id: string };
export type Mode = 'save' | 'restore' | 'migration';

export interface Projets {
  medias(cles: string[]): Promise<(Media | undefined)[]>;
  catalogue(ids?: string[]): Promise<import('../catalogue.ts').Catalogue>;
  active(): Promise<boolean>;
  preparer(lignes: Ligne[]): Promise<string[]>;
  valider(lignes: Ligne[], mode: Mode, retraits: string[], prises?: Prise[]): Promise<void>;
  lire(magasin: Magasin, cle: string): Promise<string | Media | undefined>;
  cles(magasin: Magasin): Promise<string[]>;
  espace(): Promise<{ total: number; horsProjets: number }>;
  instantane(): Promise<Ligne[]>;
  supprimer(cle: string): Promise<void>;
  ouvrir(media: Media): Promise<string | null>;
  bloc(cle: string, bloc: Uint8Array): Promise<void>;
  terminer(cle: string, annuler: boolean): Promise<void>;
  /** Date de la copie qui peut remplacer un fichier de projets abîmé. `null` si les projets s'ouvrent ou sans copie. */
  secours(): Promise<number | null>;
  restaurer(): Promise<void>;
}
