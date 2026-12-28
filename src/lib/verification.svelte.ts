import { etatCompte } from './accounts';
import {
  type Proposition,
  parUrgence,
  propositionCalage,
  propositionImage,
  propositionsVideos,
  type Reste,
  scenesDecalees,
} from './controles';
import { corrigerPrompt } from './correction';
import { prixEnviron } from './estimation';
import { imagesCommencees } from './filmSteps';
import { repliques } from './parse';
import { preparation } from './preparation.svelte';
import { production } from './production.svelte';
import type { Reviewed } from './quality';
import { avisArret, avisEcoute, estGardee } from './relecture';
import { storyWriter, writerName, writerSite } from './settings.svelte';
import { estHiggsfield, type Site, siteName } from './tabs';
import type { VisualReview } from './visual.svelte';

const ETAPES = ['dialogues', 'images', 'videos'] as const;
type Etape = (typeof ETAPES)[number];
/** Une écoute qui a échoué n’a pas de transcription : la vidéo n’y est pour rien, l’écoute se refait. */
const aEcouter = (c: Reviewed) => c.url && c.line && !c.report?.noAudioTrack && !c.gardees && !c.dialogue?.speech && !c.dialogue?.heard;
/** L’écoute reste sur l’ordinateur. Les deux autres contrôles comptent dans un abonnement. */
const compteDe = (etape: Etape): Site | undefined =>
  etape === 'dialogues' ? undefined : etape === 'images' ? writerSite(storyWriter()) : 'gpt';
function relie(site?: Site) {
  if (!site) return true;
  const etat = production.conn[site];
  // Au lancement, un compte vérifié la dernière fois n’est pas encore recontrôlé.
  return etat === 'ok' || (etat === 'unknown' && preparation.pret(site));
}

/**
 * Planches ou images que l’IA doit relire sans clic, chaque fichier une seule fois : les planches avant la première image, les images des
 * scènes avant la miniature, puis la miniature avant la validation. Chaque groupe part complet, en une fois. Au montage, `Verification` relit celles qui n’ont jamais été envoyées.
 */
export function relectureAttendue(planches: boolean) {
  const p = production;
  if (!p.pkg || p.running || p.relectureImages || p.ecritureMagi || p.aConfirmer || filmArrete()) return false;
  // Une miniature sur trois reçue : attendre les autres plutôt que d’envoyer une demande par affiche.
  const completes = p.imagesReady || (p.scenesReady && !p.jobs.some((j) => j.group === 'mini' && p.ready[j.out]));
  const aVoir = planches ? p.stepDone(1) && !imagesCommencees(p.jobs, p.ready, p.state.jobs) : completes && !p.state.imagesApproved;
  return aVoir && relie(compteDe('images')) && !!p.imagesJamaisEnvoyees(planches).length;
}
const filmArrete = () => estGardee(production.state.avis, avisArret.cle, avisArret.source);

/** Par film, jusqu’à la fermeture de l’app : ce qui a déjà été tenté et ce qui a échoué. Rouvrir le film ne relance pas une panne. */
const sessions = $state<Record<string, { tentes: string[]; erreurs: Partial<Record<Etape, string>> }>>({});

/**
 * Contrôle du film par l’IA, sans clic : écoute locale des dialogues, relecture des images, puis vues des vidéos.
 * L’accord du créateur vaut pour ces vérifications, comptées dans l’abonnement, jamais pour refaire une image ou une vidéo.
 * Chaque fichier passe une fois. Après une panne ou une limite, seul un clic reprend ce qui manque.
 */
export class Verification {
  etape = $state<Etape>();
  depuis = $state(0);
  /** Scène dont la nouvelle prise se prépare. */
  preparation = $state<number>();
  private arret?: AbortController;
  /** Ce que la passe en cours doit voir, par étape. */
  private passe = $state.raw<Partial<Record<Etape, string[]>>>({});
  private controleComptes = $state(false);
  /** Choix du créateur, visible avant la fin de son enregistrement. */
  private choix = $state<{ film: string; arretee: boolean }>();

  /** `occupe` : un montage lit le film. Y écrire un avis pendant ce temps le ferait échouer. */
  constructor(
    private visual: VisualReview,
    private clips: () => Reviewed[],
    private occupe: () => boolean = () => false,
  ) {}

  private get session() {
    const film = production.pkg?.id ?? '';
    return sessions[film] ?? { tentes: [], erreurs: {} };
  }
  private noter(session: Partial<typeof this.session>) {
    if (production.pkg) sessions[production.pkg.id] = { ...this.session, ...session };
  }
  get erreurs() {
    const textes = [...new Set(ETAPES.flatMap((e) => (this.reste[e] && this.session.erreurs[e]) || []))];
    // La même panne revient parfois avec le numéro de la scène devant : une fois suffit.
    return textes.filter((texte) => !textes.some((autre) => texte.endsWith(` · ${autre}`)));
  }
  /** Le créateur a arrêté la vérification de ce film. */
  get arretee() {
    if (this.choix && this.choix.film === production.pkg?.id) return this.choix.arretee;
    return filmArrete();
  }
  /** Rien ne part pendant une génération, un montage ou une nouvelle vidéo en préparation. */
  get bloquee() {
    return !!(production.running || production.ecritureMagi || production.aConfirmer || this.preparation !== undefined || this.occupe());
  }
  get libre() {
    return !this.etape && !this.controleComptes && !this.bloquee && !production.relectureImages;
  }
  /** Ce qui manque à une étape, par adresse de fichier. */
  private manque(etape: Etape) {
    if (etape === 'dialogues')
      return this.clips()
        .filter(aEcouter)
        .map((c) => c.url as string);
    if (etape === 'images') return production.imagesARelire(false).map((j) => production.urls[j.out]);
    return this.visual.restantes.map((t) => t.url);
  }
  /** Ce qui peut partir sans clic : un compte relié, un fichier jamais tenté. */
  private nouveaux(etape: Etape) {
    if (!relie(compteDe(etape))) return [];
    const manque = etape === 'images' ? production.imagesJamaisEnvoyees(false).map((j) => production.urls[j.out]) : this.manque(etape);
    return manque.filter((url) => !this.session.tentes.includes(`${etape} ${url}`));
  }
  get reste(): Reste {
    return { videos: this.manque('videos').length, images: this.manque('images').length, dialogues: this.manque('dialogues').length };
  }
  /** Vrai quand la vérification doit partir seule. L’analyse locale passe d’abord : elle dit quelles vidéos ont du son. */
  get attendue() {
    if (this.arretee || !this.libre || this.clips().some((c) => c.url && !c.report)) return false;
    return ETAPES.some((e) => this.nouveaux(e).length);
  }
  /** Vidéos que la passe en cours doit encore voir : leur proposition serait incomplète. */
  get attendues() {
    if (!this.etape) return [];
    return ETAPES.slice(ETAPES.indexOf(this.etape)).flatMap((e) => (this.passe[e] ?? []).filter((url) => this.manque(e).includes(url)));
  }
  /** Scènes dont les sous-titres s’écartent de la voix, avec les temps proposés. Un écart gardé tel quel n’y est plus. */
  get calages() {
    const { avis } = production.state;
    return scenesDecalees(
      production.timeline
        .filter((s) => repliques(s.vid).length)
        .flatMap(({ n }) => {
          if (estGardee(avis, `calage:${n}`, production.urls[`video:${n}`])) return [];
          const temps = production.calagePropose(n);
          return temps ? [{ n, ...temps }] : [];
        }),
    );
  }
  /**
   * Problèmes qui attendent une réponse du créateur. `auto` : au montage, une vidéo encore à contrôler attend, pour ne pas montrer
   * une proposition qui changerait. Sinon, tout ce qui est déjà signalé.
   */
  propositions(auto = true): Proposition[] {
    const clips = this.clips();
    // L’analyse locale répond avant l’IA.
    const patience = auto && (this.attendue || clips.some((c) => c.url && !c.report));
    const attendues = new Set(auto ? this.attendues : []);
    // Une vidéo gênante passe avant une image, contrôlée plus tôt : les images attendent la fin, sinon elles occuperaient les trois premières places.
    const images = patience || (auto && this.etape) ? [] : production.jobs.filter((j) => j.kind === 'image' && j.group !== 'char');
    return parUrgence(
      [
        ...propositionsVideos(patience ? [] : clips.filter((c) => !c.url || !attendues.has(c.url))),
        ...images.map((j) => propositionImage(j, production.avisDe(j))),
        production.pkg && this.etape !== 'dialogues' ? propositionCalage(this.calages) : undefined,
      ].filter((p) => !!p),
    );
  }
  private get deconnectes() {
    const sites = new Set(ETAPES.filter((e) => this.manque(e).length).map(compteDe));
    return [...sites].filter((site) => !!site).filter((site) => !relie(site) && production.conn[site] !== 'checking');
  }
  /** Pourquoi une partie de la vérification n’est pas partie, et quoi faire. */
  get comptes() {
    return this.deconnectes.map(
      (site) =>
        etatCompte(site, production.conn[site], production.raisons[site]).message ||
        `${siteName(site)} n’est pas relié. Connecte-le dans Comptes et la vérification reprendra.`,
    );
  }
  /** `seule` : sans clic, donc seulement ce qui n’a jamais été tenté. Un clic reprend tout ce qui manque. */
  async lancer(seule = false) {
    if (!this.libre) return;
    if (!seule) {
      this.noter({ erreurs: {} });
      if (this.arretee) this.choisir(false);
      const absents = this.deconnectes;
      if (absents.length) {
        this.controleComptes = true;
        await production.checkConnections(absents, true);
        this.controleComptes = false;
        if (!this.libre) return;
      }
    }
    const arret = new AbortController();
    this.arret = arret;
    this.depuis = Date.now();
    const etapes = { dialogues: this.ecouter, images: this.relire, videos: this.regarder };
    try {
      this.passe = Object.fromEntries(ETAPES.map((e) => [e, seule ? this.nouveaux(e) : relie(compteDe(e)) ? this.manque(e) : []] as const));
      for (const etape of ETAPES) {
        const urls = this.passe[etape];
        if (!urls?.length) continue;
        this.etape = etape;
        const erreur = await etapes[etape].call(this, urls);
        if (arret.signal.aborted) return;
        const { tentes, erreurs } = this.session;
        this.noter({
          tentes: [...new Set([...tentes, ...urls.map((url) => `${etape} ${url}`)])],
          erreurs: { ...erreurs, [etape]: erreur },
        });
      }
    } finally {
      if (this.arret === arret) this.etape = undefined;
    }
  }
  /** Coupe la passe sans la refuser : elle reprendra ce qui manque. Les résultats déjà reçus restent. */
  couper() {
    const { etape } = this;
    if (!etape) return;
    this.arret?.abort();
    this.etape = undefined;
    if (etape === 'dialogues') production.dialogues.stop();
    if (etape === 'images') production.arreterRelecture(true);
    if (etape === 'videos') this.visual.stop();
  }
  /** Tient pour ce film, même après un redémarrage, jusqu’au clic qui reprend. */
  arreter() {
    if (!this.etape) return;
    this.couper();
    this.choisir(true);
  }
  private choisir(arretee: boolean) {
    if (!production.pkg) return;
    this.choix = { film: production.pkg.id, arretee };
    // Film occupé : le choix vaut quand même jusqu’à la fermeture.
    void production.noterAvis(avisArret.cle, avisArret.note(arretee)).catch(() => {});
  }
  private async ecouter(urls: string[]) {
    const clips = this.clips().filter((c) => c.url && urls.includes(c.url));
    await production.dialogues.check(clips, ({ n, url }, speech) => production.noterAvis(`dialogue:${n}`, avisEcoute(url, speech)));
    return this.clips().some((c) => c.url && urls.includes(c.url) && aEcouter(c))
      ? 'Écoute des voix impossible. Vérifie ta connexion pour le premier téléchargement, puis réessaie.'
      : '';
  }
  private async relire(urls: string[]) {
    await production.relireImages(false, urls);
    const erreur = production.erreurRelecture;
    return erreur?.projet === production.pkg?.id ? (erreur?.texte ?? '') : '';
  }
  private async regarder(urls: string[]) {
    await this.visual.passe(urls);
    return this.visual.error;
  }

  /**
   * Prépare la nouvelle prise d’une scène : la correction entre dans la consigne, puis le prompt Higgsfield est réécrit.
   * Sans correction, la vidéo refaite sortirait pareille. Rien n’est payé ici. Rend la raison d’un refus, vide si la vidéo peut être demandée.
   */
  async preparer(n: number, correction: string): Promise<string> {
    const job = production.producer(`video:${n}`);
    const url = production.urls[`video:${n}`];
    if (!job || !url) return 'Vidéo introuvable. Rouvre le film.';
    const higgsfield = estHiggsfield(production.prochainMoteur);
    if (higgsfield && production.state.magi?.[n]?.modifie)
      return 'Tu as retouché la consigne vidéo de cette scène. Pour garder ton texte, ajoute la correction toi-même dans « Consigne vidéo », à l’étape Animation.';
    this.couper();
    this.preparation = n;
    try {
      // Prompt refusé puis nouvel essai : la correction est déjà dans la consigne, sans nouvelle vidéo depuis.
      const dejaFaite = appliquees.get(url) === `${correction} ${job.prompt}`;
      if (!dejaFaite && !(await production.appliquerCorrection(job, job.prompt, url, cumuler(job.prompt, correction))))
        return 'Consigne non enregistrée. Attends la fin de l’opération en cours, puis réessaie.';
      appliquees.set(url, `${correction} ${production.producer(`video:${n}`)?.prompt}`);
      if (!higgsfield || production.magiAJour(n)) return '';
      await production.ecrireMagi([n]);
      if (production.magiAJour(n)) return '';
      return production.erreurMagi?.n === n ? production.erreurMagi.texte : 'Consigne non réécrite. Réessaie.';
    } finally {
      this.preparation = undefined;
    }
  }
}

/** Correction déjà écrite pour une vidéo, avec la consigne obtenue. */
const appliquees = new Map<string, string>();
const REPERE = corrigerPrompt('', 'x')?.slice(0, -1) ?? '';
/** `appliquerCorrection` remplace la correction précédente : la garder, sinon le premier défaut reviendrait avec la vidéo suivante. */
export function cumuler(prompt: string, correction: string) {
  const avant = prompt.split(REPERE)[1]?.trim();
  if (!avant) return correction;
  // Même défaut une seconde fois : la même consigne donnerait la même vidéo.
  const ajout = avant.includes(correction) ? `Priorité, ce point manquait encore : ${correction}` : correction;
  return [`${avant} ${ajout}`, ajout].find((texte) => corrigerPrompt('', texte)) ?? correction;
}

/** Ce que coûte la nouvelle prise, à lire avant de cliquer. */
export function coutReprise(n: number) {
  const job = production.producer(`video:${n}`);
  if (!job) return '';
  if (!estHiggsfield(production.prochainMoteur)) return `1 génération sur ${production.service(job)}`;
  return `${writerName(storyWriter())} réécrit d’abord la consigne vidéo avec ton abonnement. La vidéo coûte ${prixEnviron(job.duration ?? 0) || 'un montant affiché'} avec ${production.service(job)}, à confirmer ensuite.`;
}
