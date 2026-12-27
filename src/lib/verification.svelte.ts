import type { Reste } from './controles';
import { production } from './production.svelte';
import type { Reviewed } from './quality';
import { storyWriter, writerName } from './settings.svelte';
import { estHiggsfield } from './tabs';
import type { VisualReview } from './visual.svelte';

type Etape = 'dialogues' | 'images' | 'videos';
/** Une écoute qui a échoué n’a pas de transcription : la vidéo n’y est pour rien, l’écoute se refait. */
const aEcouter = (c: Reviewed) => c.url && c.line && !c.report?.noAudioTrack && !c.gardees && !c.dialogue?.speech && !c.dialogue?.heard;

/**
 * « Demander à l’IA de vérifier » : enchaîne les contrôles qui existent déjà, sans en ajouter. L’écoute, locale, passe d’abord :
 * ses résultats restent si un compte est en panne. Un contrôle qui échoue n’empêche pas les suivants, et une reprise ne
 * redemande que ce qui manque.
 */
export class Verification {
  etape = $state<Etape>();
  depuis = $state(0);
  erreurs = $state<string[]>([]);
  arretee = $state(false);
  /** Scène dont la nouvelle prise se prépare. */
  preparation = $state<number>();
  private arret?: AbortController;

  constructor(
    private visual: VisualReview,
    private clips: () => Reviewed[],
  ) {}

  get reste(): Reste {
    return {
      videos: this.visual.restantes.length,
      images: production.imagesARelire(false).length,
      dialogues: this.clips().filter(aEcouter).length,
    };
  }
  async lancer() {
    if (this.etape || production.running) return;
    const arret = new AbortController();
    this.arret = arret;
    this.erreurs = [];
    this.arretee = false;
    this.depuis = Date.now();
    const etapes: [Etape, () => Promise<string>][] = [
      ['dialogues', () => this.ecouter()],
      ['images', () => this.relire()],
      ['videos', () => this.regarder()],
    ];
    try {
      for (const [etape, verifier] of etapes) {
        if (!this.reste[etape]) continue;
        this.etape = etape;
        const erreur = await verifier();
        if (arret.signal.aborted) return;
        if (erreur) this.erreurs = [...this.erreurs, erreur];
      }
    } finally {
      if (this.arret === arret) this.etape = undefined;
    }
  }
  /** Les résultats déjà reçus restent. */
  arreter() {
    if (!this.etape) return;
    this.arretee = true;
    this.arret?.abort();
    if (this.etape === 'dialogues') production.dialogues.stop();
    if (this.etape === 'images') production.arreterRelecture();
    if (this.etape === 'videos') this.visual.stop();
    this.etape = undefined;
  }
  private async ecouter() {
    await production.dialogues.check(this.clips().filter(aEcouter));
    const restants = this.clips().filter(aEcouter);
    if (restants.some((c) => c.dialogue)) return 'Écoute impossible. Vérifie ta connexion pour le premier téléchargement, puis reprends.';
    // Écoute coupée depuis le détail des dialogues : rien n’a échoué, il en reste.
    if (restants.length) this.arretee = true;
    return '';
  }
  private async relire() {
    await production.relireImages(false);
    const erreur = production.erreurRelecture;
    return erreur?.projet === production.pkg?.id ? (erreur?.texte ?? '') : '';
  }
  private async regarder() {
    await this.visual.passe();
    return this.visual.error;
  }

  /**
   * Prépare la nouvelle prise d’une scène : la correction entre dans la consigne, puis le prompt Higgsfield est réécrit s’il ne suit plus.
   * Rien n’est payé ici. Rend la raison d’un refus, vide si la vidéo peut être demandée.
   */
  async preparer(n: number, correction?: string): Promise<string> {
    const job = production.producer(`video:${n}`);
    const url = production.urls[`video:${n}`];
    if (!job || !url) return 'Vidéo introuvable. Rouvre le film.';
    const higgsfield = estHiggsfield(production.prochainMoteur);
    if (higgsfield && (correction || !production.magiAJour(n)) && production.state.magi?.[n]?.modifie)
      return 'Tu as retouché le prompt de cette scène. Pour garder ton texte, ajoute la correction toi-même dans « Prompt Higgsfield », à l’étape Animation.';
    this.preparation = n;
    try {
      if (correction && !(await production.appliquerCorrection(job, job.prompt, url, correction)))
        return 'Consigne non enregistrée. Attends la fin de l’opération en cours, puis réessaie.';
      if (!higgsfield || production.magiAJour(n)) return '';
      await production.ecrireMagi([n]);
      if (production.magiAJour(n)) return '';
      return production.erreurMagi?.n === n ? production.erreurMagi.texte : 'Prompt non réécrit. Réessaie.';
    } finally {
      this.preparation = undefined;
    }
  }
}

/** Ce que coûte la nouvelle prise, à lire avant de cliquer. */
export function coutReprise(n: number, correction?: string) {
  const moteur = production.prochainMoteur;
  const job = production.producer(`video:${n}`);
  if (!job) return '';
  if (!estHiggsfield(moteur)) return `1 génération sur ${production.service(job)}`;
  const ecrire = correction || !production.magiAJour(n);
  return `${ecrire ? `${writerName(storyWriter())} réécrit d’abord le prompt avec ton abonnement. ` : ''}Payant avec ${production.service(job)}. Le prix s’affiche avant l’envoi.`;
}
