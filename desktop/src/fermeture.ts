// Fermer ou redémarrer l'app sans couper une génération : une image ou une vidéo en cours coûte du quota,
// et quitter arrête l'hôte qui l'attend. Avant de fermer, la page enregistre son journal et ses réglages.

export interface Occupation {
  /** Ports ouverts vers la liaison : une demande d'IA ou une lecture TikTok est en cours. */
  liaisons: number;
  montage?: boolean;
  transcription?: boolean;
  /** Fichiers en cours d'écriture dans Téléchargements (sauvegarde, export du film). */
  transferts: number;
}

/** Ce qui serait interrompu, en mots simples, ou null si rien n'est en cours. */
export function enCours({ liaisons, transferts, montage, transcription }: Occupation): string | null {
  if (liaisons > 0) return 'Une génération est en cours.';
  if (transcription) return 'Une transcription est en cours.';
  if (montage) return 'Le montage du film est en cours.';
  if (transferts > 0) return 'Un fichier est en cours d’enregistrement.';
  return null;
}

export interface Dependances {
  occupation: () => Occupation;
  /** Demande à l'utilisateur ; vrai pour quitter quand même. */
  confirmer: (raison: string) => Promise<boolean>;
  /** Laisse la page enregistrer son journal et ses réglages ; ne doit jamais bloquer la fermeture. */
  vider: () => Promise<void>;
  delaiVidage?: number;
}

/**
 * Décide d'une demande de fermeture. Rend vrai si la fenêtre peut se fermer maintenant.
 * Un refus de l'utilisateur laisse l'app ouverte ; une page muette n'empêche pas de quitter.
 */
export async function peutFermer(d: Dependances): Promise<boolean> {
  const raison = enCours(d.occupation());
  if (raison && !(await d.confirmer(raison))) return false;
  await Promise.race([d.vider().catch(() => {}), new Promise((r) => setTimeout(r, d.delaiVidage ?? 3000))]);
  return true;
}

/** Attend que plus rien ne soit en cours (redémarrage pour une mise à jour). */
export async function attendreLibre(occupation: () => Occupation, intervalle = 2000, signal?: AbortSignal) {
  while (enCours(occupation())) {
    if (signal?.aborted) throw new Error('Arrêté');
    await new Promise((r) => setTimeout(r, intervalle));
  }
}

// Une seule demande au système même si plusieurs travaux se chevauchent. L’écran peut s’éteindre.
interface Energie {
  start(type: 'prevent-app-suspension'): number;
  isStarted(id: number): boolean;
  stop(id: number): void;
}
export class Veille {
  private id?: number;
  constructor(private energie: Energie) {}
  suivre(o: Occupation) {
    if (!o.liaisons && !o.montage && !o.transcription) return this.liberer();
    if (this.id === undefined || !this.energie.isStarted(this.id)) this.id = this.energie.start('prevent-app-suspension');
  }
  liberer() {
    if (this.id !== undefined && this.energie.isStarted(this.id)) this.energie.stop(this.id);
    this.id = undefined;
  }
}
