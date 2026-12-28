import type { Retouche } from './correction';
import { type Job, production } from './production.svelte';
import { errText } from './util';

/** Une demande de changement à l’IA, de la question à la réponse acceptée. Chaque fenêtre a la sienne. */
export class DemandeIA {
  proposition = $state.raw<Retouche & { source?: string }>();
  erreur = $state('');
  /** Début de l’écriture en cours, pour le chronomètre. */
  depuis = $state<number>();
  enregistre = $state(false);
  /** Texte affiché au moment de la demande : c’est lui que la proposition remplace. */
  avant = $state('');
  private garde = '';
  private arret?: AbortController;

  /** Texte que le service recevrait aujourd’hui. */
  texte(job: Job) {
    return production.suitPromptMagi(job) ? (production.state.magi?.[job.n ?? 0]?.texte ?? '') : job.prompt;
  }
  async demander(job: Job, demande: string, texte = this.texte(job)) {
    this.oublier();
    const arret = new AbortController();
    this.arret = arret;
    this.depuis = Date.now();
    this.avant = texte;
    this.garde = this.texte(job);
    try {
      const recue = await production.proposerRetouche(job, texte, demande, arret.signal);
      if (!arret.signal.aborted) this.proposition = recue;
    } catch (e) {
      if (!arret.signal.aborted) this.erreur = errText(e);
    } finally {
      if (this.arret === arret) this.depuis = undefined;
    }
  }
  /** Rend vrai une fois la proposition enregistrée à la place du texte. */
  async garder(job: Job) {
    if (!this.proposition || this.enregistre) return false;
    this.enregistre = true;
    this.erreur = await production.garderRetouche(job, this.garde, this.proposition);
    this.enregistre = false;
    if (this.erreur) return false;
    this.proposition = undefined;
    return true;
  }
  arreter() {
    this.arret?.abort();
    this.arret = undefined;
    this.depuis = undefined;
  }
  /** Repart du texte en place : la proposition non acceptée est oubliée. */
  oublier() {
    this.arreter();
    this.proposition = undefined;
    this.erreur = '';
  }
}
