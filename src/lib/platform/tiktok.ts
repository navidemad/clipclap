// Compte TikTok du créateur, lu avec la clé développeur qu'il a créée lui-même. Aucune dépendance à Node, Electron ou Svelte.

export type VideoTikTok = {
  id: string;
  titre: string;
  /** Absent si TikTok donne une adresse hors de tiktok.com. */
  lien?: string;
  /** Date de publication, en ms. */
  creee: number;
  /** En secondes. `null`, comme les compteurs : TikTok ne l'a pas donné. */
  duree: number | null;
  vues: number | null;
  likes: number | null;
  commentaires: number | null;
  partages: number | null;
};
export type ReleveTikTok = {
  le: number;
  nom: string;
  abonnes: number;
  /** Vidéos publiques, de la plus récente à la plus ancienne. */
  videos: VideoTikTok[];
  /** Le compte a plus de vidéos que ce que ClipClap lit. */
  partiel?: true;
};
export type MesureTikTok = 'vues' | 'likes' | 'commentaires' | 'partages';
export type EcartTikTok = 'haut' | 'bas' | 'normal';
/** Une vidéo face aux autres vidéos récentes du compte. */
export type AnalyseTikTok = {
  /** Âge auquel les vues se comparent, sept jours au plus. */
  jours: number;
  /** Nombre d'autres vidéos qui font l'habitude. */
  comparees: number;
  /** Vues au même âge, réactions pour 1 000 vues. Une mesure absente ne se compare pas encore. */
  mesures: Partial<Record<MesureTikTok, { valeur: number; habitude: number; ecart: EcartTikTok }>>;
  /** Ce qui manque avant toute comparaison : un jour de recul, d'autres vidéos ou des vues. */
  attente?: 'age' | 'videos' | 'vues';
};
export type BilanTikTok = {
  /** Vidéos récentes, par identifiant. */
  analyses: Record<string, AnalyseTikTok>;
  /** Vues des 30 derniers jours. `complet` est faux tant que les relevés ne couvrent pas 30 jours : c'est alors un minimum. */
  vues30: { vues: number; complet: boolean };
  /** Abonnés gagnés pour 1 000 vues, sur tout le compte. `null` : pas encore assez de vues entre deux relevés. */
  taux: { valeur: number; depuis: number } | null;
};
/** `cle` : une clé est gardée sur ce poste. `connecte` : TikTok donne encore accès au compte. */
export type EtatTikTok = { cle: boolean; connecte: boolean; releve?: ReleveTikTok; bilan?: BilanTikTok };

export interface CompteTikTok {
  etat(): Promise<EtatTikTok>;
  /**
   * Ouvre TikTok dans le navigateur, attend l'accord du créateur, puis lit le compte. La clé et le secret remplacent ceux du poste
   * une fois l'accord reçu. Sans eux, la clé déjà gardée sert de nouveau. La page ne reçoit jamais ni clé, ni secret, ni jeton.
   */
  connecter(cle?: string, secret?: string): Promise<EtatTikTok>;
  /** Cesse d'attendre l'accord. */
  annuler(): Promise<void>;
  relever(): Promise<EtatTikTok>;
  /** Efface la clé, l'accès et les relevés de ce poste. `revoque` est faux si TikTok n'a pas confirmé le retrait de l'accès. */
  oublier(): Promise<{ revoque: boolean }>;
}
