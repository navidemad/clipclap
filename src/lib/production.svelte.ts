import { SvelteSet } from 'svelte/reactivity';
import { acp } from './acp';
import { codex, grok } from './acpMedia';
import { type Bilan, coutsAChercher, delaiMinutes, dureeHabituelle, prixAffiche, tarifValide } from './bilan';
import { type Catalogue, ficheBrouillon, ficheFilm, type SourceCourte } from './catalogue';
import { continuitySource, decorStable, raccordPrincipal, raccordPrompt, scenesDecor } from './continuity';
import { ecartCalage } from './controles';
import { corrigerPrompt, proposerCorrection, type Retouche, retoucherConsigne, retoucherPrompt } from './correction';
import { COULEUR_HORS_CHAMP, couleursDuFilm, teintesImage } from './couleurs';
import { couper, vueRaccord } from './coupe';
import { correspond, empreinte } from './demandeMedia';
import { editScript, remplacerPlanche, remplacerPrompt, spoken } from './dialogueEdit';
import { prixEnviron } from './estimation';
import { continuityFrame } from './frames';
import { TEXTE_FIGE } from './histoire';
import { imageReduite } from './imageReduite';
import { imagesIndependantes, jobOrder, prioriserImages, prioriserWan } from './jobOrder';
import { mediasEnParallele, type Places, type TourMedia } from './mediasEnParallele';
import { checkedMix, defaultMix, type Mix, styleRepris, tailleRetenue } from './mix';
import type { Dossier } from './platform/contrat';
import { cause } from './platform/electron';
import { enregistrer } from './platform/fichiers';
import type { Prise } from './platform/projets';
import {
  type Avis,
  correctionImage,
  DEPARTAGE,
  duGroupe,
  formatVertical,
  type Groupe,
  lots,
  type Piece,
  sourceDepartage,
} from './relecture';
import { relireLot } from './relectureImages';
import { takeKey, takeSource } from './takes';
import { couleurSerie, reprendreVisuels } from './visuelsSerie';

/* Production d'un scénario : tâches (planches, images, vidéos, miniature), file d'exécution, fichiers de sortie. */

import { type Conn, type Raison, verdict } from './accounts';
import { buildAss } from './ass';
import { acousticTiming, dansPlans, envelope, passagesParles } from './audioCues';
import { etatGarde, type FilmFiles, filmGarde, packFilm } from './backup';
import { calerVoix } from './calage';
import { attendreEcritures, commit, deleteProject, get, keys, projectNameKey, put } from './db';
import { copyFailure } from './delivery';
import { Dialogues } from './dialogues.svelte';
import type { Draft } from './draft.svelte';
import { codeDe, codeTache, ErreurService } from './erreurs';
import { log, notify, reportIssue, toast } from './feedback.svelte';
import {
  bordsMuets,
  coupesPrevues,
  DefautPrompt,
  erreurPrompt,
  IMAGES_MAX,
  lirePrompt,
  type PromptMagi,
  plansParles,
  plansPrecedents,
  type Reference,
  voixParlees,
} from './magi';
import { ecrirePrompt } from './magiEcriture';
import { magi, seedance } from './magiMedia';
import { mediaResponse, validateMedia } from './media';
import { type MediaProgress, mediaTitle } from './mediaProgress';
import { montage, POLICE } from './montage';
import { groupesMots } from './motsSousTitres';
import { dossierDuFilm } from './nomFichier';
import {
  buildSrt,
  cap,
  direction,
  genreDe,
  norm,
  type Package,
  parlant,
  parsePackage,
  previewPackage,
  repliques,
  type Scene,
  splitCues,
  subtitleCues,
  subtitleLines,
  thumbnailFields,
} from './parse';
import type { CodeErreur, DefinitionWan, MoteurHiggsfield, MoteurPayant } from './platform/contrat';
import {
  type ActionProduction,
  limiteVideos,
  montants,
  montantValide,
  type PrixConfirmes,
  prixMinimum,
  type Reprise,
  type TravailProduction,
} from './platform/travaux';
import { type Publication, publicationValide } from './publication';
import { ecrireTextePublication } from './publicationEcriture';
import type { Mesure } from './quota';
import { idVideo } from './radar';
import { bilanEtape, imageDuFilm, problemGroups, projectStatus, refLabel, videoBatchLabel } from './refs';
import { cleSerie, numeroter, type Place, placerFilm, placeSeule, seriesDuStudio } from './serie';
import { flushSettings, files as prompts, settings, storyWriter, type WritingTask, writingTask } from './settings.svelte';
import { brouillonDuFilm } from './sourceFilm';
import { decodeMono, type Recognition, recognize } from './speech';
import { cardState } from './states';
import { dependants, suites } from './suites';
import { estHiggsfield, estPayant, fournisseur, type MoteursVideo, type Site, serviceMessage, siteName } from './tabs';
import { cleanTitle, deNom, filmDuration, sceneCount } from './text';
import { couleurDe, poserCouleur, type Thumbnail, thumbnailPrompt, validThumbnail } from './thumbnail';
import { alignSpeech, fits, type Timing } from './timing';
import { errText, pad, safe, slug, toData } from './util';

type Listen = { signal: AbortSignal; progress: (text: string) => void };
export type Lane = 'gpt' | 'grok';
export interface Job {
  id: string;
  group: 'char' | 'scene' | 'mini';
  n?: number;
  name?: string;
  description?: string;
  lane: Lane;
  kind: 'image' | 'video';
  label: string;
  prompt: string;
  refs: string[];
  thumbnail?: Thumbnail;
  /** Rang de cette affiche parmi celles à départager, tant que la miniature du premier épisode n’est pas choisie. */
  proposition?: number;
  charRefs?: string[];
  duration?: number;
  out: string;
  file: string;
}
export interface JobState {
  st?: 'run' | 'done' | 'err' | 'blocked';
  err?: string;
  /** Cause de `err`, donnée par le service. Absente des films enregistrés avant elle : lire par `codeTache`. */
  code?: CodeErreur;
  manual?: boolean;
  /** Ancien emplacement du moteur de la vidéo reçue, repris dans `moteurs` à l'ouverture. */
  moteur?: MoteurHiggsfield;
  at?: number;
  /** Heure d'envoi de la demande au site : elle est peut-être encore en cours là-bas */
  sent?: number;
  request?: { id: string; tab?: number; moteur?: MoteurPayant; illustration?: boolean; decor?: string; sansReprise?: boolean };
  pendingResult?: boolean;
  collectionFailed?: boolean;
  lastCollection?: number;
  accountFailureAt?: number;
  /** Compte refusé, quand la vidéo ne passait pas par Grok. */
  accountFailureSite?: 'seedance';
}
/** Une donnée ajoutée ici se classe dans `REGLES_ETAT` (backup.ts) : gardée dans le fichier .studio, ou exclue avec sa raison. */
export interface PkgState {
  bilan?: Bilan;
  copyMissing?: boolean;
  mix?: Mix;
  /** Heure du dernier réglage. Un nouveau film reprend les sous-titres du film réglé en dernier. */
  mixAt?: number;
  takes?: string[];
  thumbnail?: Thumbnail;
  /** Titre écrit sur l’affiche de la série, reprise de l’épisode précédent (média `affiche`). */
  affiche?: string;
  /** Rang de l’affiche choisie parmi les propositions du premier épisode. Absent : le choix reste à faire. */
  miniature?: number;
  stale?: Record<string, boolean>;
  timings?: Record<string, Timing[]>;
  /** Service qui a créé chaque vidéo, prises écartées comprises. Absent : ajoutée à la main ou origine inconnue. */
  moteurs?: MoteursVideo;
  /** Consignes vidéo par numéro de scène, écrites d’après les images du film. Communes à tous les moteurs payés à l’unité. */
  magi?: Record<string, PromptMagi>;
  brouillonEnAttente?: number;
  /** Description et hashtags à coller dans TikTok. */
  publication?: Publication;
  /** Heure à laquelle le créateur a dit avoir publié ce film. Son nom et celui de sa série ne changent plus. */
  publie?: number;
  /** Avis de l’IA par image, gardé tant que la prise ne change pas. */
  avis?: Record<string, Avis>;
  /** Durées mesurées des clips. Absent sur les anciens films. */
  clipSeconds?: Record<string, number>;
  jobs: Record<string, JobState>;
  imagesApproved?: boolean;
  /** Heure du dernier export des fichiers de montage */
  exported?: number;
  exportFolder?: string;
  script?: { id: number; relative: string };
}
export interface StoredPkg {
  musiqueRadar?: string;
  draftId?: string;
  id: string;
  title: string;
  html: string;
  scenes?: number[];
  added: number;
  origin: string;
}

const horsFilm = { duFilm: false };

const COUPURE = Symbol('relecture coupée');

class Production {
  private logFilm(text: string, error = false) {
    log(text, error, this.pkg?.id);
  }
  musiqueRadar = $state<string>();
  pkg = $state<Package | null>(null);
  state = $state<PkgState>({ jobs: {} });
  jobs = $state<Job[]>([]);
  /** Fichier présent par clé de sortie (job.out) */
  recu = $state<string>();
  ready = $state<Record<string, boolean>>({});
  /** Adresse d'aperçu par clé de sortie */
  urls = $state<Record<string, string>>({});
  running = $state(false);
  stopFlag = false;
  /** Les demandes acceptées vont au bout, la suite ne part pas. */
  pausing = $state(false);
  progress = $state<Record<string, MediaProgress>>({});
  montageError = $state('');
  private begin(j: Job, stage: string) {
    const cle = j.id;
    this.progress[cle] = { id: j.id, title: mediaTitle(j, this.jobs), stage, since: Date.now() };
    return this.progress[cle];
  }
  suivi(j: Job) {
    const suivi = this.progress[j.id];
    return suivi?.id === j.id ? suivi : undefined;
  }
  /** État affiché sur la carte d’un visuel. */
  etat(j: Job) {
    const s = this.st(j);
    return cardState(!!this.ready[j.out], this.suivi(j) ? 'run' : s.st, s.pendingResult, s.collectionFailed);
  }
  private stage(j: Job, stage: string) {
    const current = this.suivi(j);
    if (!current) return;
    current.stage = stage;
    this.logFilm(`${j.label} · ${stage}`);
  }
  conn = $state<Record<Site, Conn>>({
    gpt: 'unknown',
    grok: 'unknown',
    claude: 'unknown',
    wan: 'unknown',
    magi: 'unknown',
    seedance: 'unknown',
  });
  outDir = $state<Dossier | null>(null);

  get folder() {
    return this.pkg ? dossierDuFilm(this.pkg.id, this.pkg.title) : '';
  }
  full = (k: string) => `${this.pkg?.id}:${k}`;
  private async media(k: string) {
    if (this.state.stale?.[k]) return;
    return get<Blob>('media', this.full(k));
  }
  st = (j: Job): JobState => this.state.jobs[j.id] || {};
  producer = (k: string) => this.jobs.find((j) => j.out === k);
  refLabel = (r: string) => refLabel(r, this.jobs);
  saveState = () => (this.pkg ? put('state', this.pkg.id, $state.snapshot(this.state)) : Promise.resolve());
  has = async (k: string) => !!(await this.media(k));

  /* ---------- package -> tâches ---------- */
  refsFrom(text: string, selfN?: number) {
    const P = this.pkg;
    if (!P) return [];
    const r = norm(text || '');
    const out: string[] = [];
    for (const c of P.chars) {
      const n = norm(c.name);
      const last = n.split(' ').pop() || '';
      if (r.includes(n) || (last.length > 3 && r.split(' ').includes(last))) out.push(`char:${n}`);
    }
    for (const n of scenesDecor(text || '')) if (n !== selfN) out.push(`scene:${n}`);
    return [...new Set(out)];
  }
  get thumbnail() {
    const job = this.producer('mini');
    if (job?.thumbnail || !this.pkg) return job?.thumbnail;
    const { affiche } = this.state;
    return { ...thumbnailFields(this.pkg, '', []).options, ...(affiche && { title: affiche }) };
  }
  /** `annonce` : faux pour le studio de miniatures, qui enregistre à chaque réglage et le dit sur place. */
  async setThumbnail(options: Thumbnail, annonce = true) {
    return this.exclusive(async () => {
      const job = this.producer('mini');
      if (!this.pkg || this.running || (job && this.awaitingResult(job)) || this.propositions.some((j) => this.awaitingResult(j)))
        return false;
      if (!validThumbnail(options) || options.refs.some((key) => !this.producer(key))) return false;
      const next = $state.snapshot(this.state);
      next.thumbnail = options;
      await put('state', this.pkg.id, next);
      this.state = next;
      this.jobs = [...this.jobs.filter((j) => j.group !== 'mini'), ...this.thumbnailJobs(this.pkg)];
      if (annonce) toast('Miniature réglée pour la prochaine génération.');
      return true;
    });
  }
  buildJobs() {
    const P = this.pkg;
    const J: Job[] = [];
    if (!P) return;
    for (const c of P.chars)
      J.push({
        id: `char:${norm(c.name)}`,
        group: 'char',
        lane: 'gpt',
        kind: 'image',
        name: cap(c.name),
        description: c.desc,
        label: `Planche ${deNom(cap(c.name))}`,
        prompt: c.sheet,
        refs: [],
        out: `char:${norm(c.name)}`,
        file: `00-planche-${slug(c.name)}.png`,
      });
    for (const s of P.scenes) {
      J.push({
        id: `img:${s.n}`,
        group: 'scene',
        n: s.n,
        lane: 'gpt',
        kind: 'image',
        label: `Image de départ, scène ${s.n}`,
        prompt: s.img,
        refs: this.refsFrom(`${s.refs}\n${s.cont}`, s.n),
        out: `scene:${s.n}`,
        file: `${pad(s.n)}-scene-image.png`,
      });
      J.push({
        id: `vid:${s.n}`,
        group: 'scene',
        n: s.n,
        lane: 'grok',
        kind: 'video',
        label: `Vidéo, scène ${s.n}`,
        prompt: s.vid,
        refs: [`scene:${s.n}`],
        charRefs: this.refsFrom(s.refs, s.n).filter((k) => k.startsWith('char:')),
        duration: s.dur,
        out: `video:${s.n}`,
        file: `${pad(s.n)}-scene.mp4`,
      });
    }
    J.push(...this.thumbnailJobs(P));
    this.jobs = J;
  }
  private thumbnailJobs(P: Package): Job[] {
    // Miniature : section dédiée du scénario, sinon dernier prompt du bloc unique
    const mini = P.others.find((o) => /MINIATURE/i.test(o.title) && o.prompts.length);
    let prompt = mini?.prompts[0];
    let refs = mini ? this.refsFrom(mini.lines.find((l) => /R[ée]f[ée]rences|Planches à joindre/i.test(l)) || '') : [];
    if (!prompt && P.bloc) {
      const it = P.bloc.items?.find((i) => i.key === 'mini');
      if (it) {
        const head = it.body.split('\n')[0];
        prompt = it.body.split('\n').slice(1).join('\n').trim();
        refs = (head.match(/PROMPT\s+\d+/g) || [])
          .map((x) => P.bloc?.items?.find((i) => i.n === +x.split(/\s+/)[1])?.key)
          .filter((k): k is string => !!k && k !== 'mini');
      }
    }
    if (!prompt && !this.state.thumbnail) return [];
    // Un ancien prompt complet peut déjà demander du texte. Garder ses références, jamais ses consignes de lettrage.
    const fields = thumbnailFields(P, prompt ?? '', refs);
    const { affiche, miniature } = this.state;
    const choisie = miniature ? fields.idees[miniature - 1] : undefined;
    const options = this.state.thumbnail ?? { ...fields.options, ...(choisie && { idee: choisie }), ...(affiche && { title: affiche }) };
    const serie = !!affiche && !options.neuve;
    const legacy = !this.state.thumbnail && !fields.useModel;
    if (legacy) {
      options.moment = P.scenes[0]?.title ?? '';
    }
    const tache = (thumbnail: Thumbnail): Job => ({
      thumbnail,
      id: 'mini',
      group: 'mini',
      lane: 'gpt',
      kind: 'image',
      label: 'Miniature TikTok',
      prompt: thumbnailPrompt(prompts.thumbnail, thumbnail, serie),
      // La consigne de série parle de « la première image jointe ».
      refs: [...(serie ? ['affiche'] : []), ...(legacy && refs.length ? new Set(refs) : options.refs)],
      out: 'mini',
      file: '99-miniature.png',
    });
    if (serie || miniature || fields.idees.length < 2) return [tache(options)];
    // Une couleur choisie par le créateur est celle de la série : elle vaut pour toutes les propositions. Celle du scénario reste propre à son idée.
    const choix = couleurDe(options.idee);
    const couleur = choix === couleurDe(fields.idees[0]) ? undefined : choix;
    // La première garde la clé `mini` : aperçus, sauvegarde et épisode suivant ont une miniature même avant le choix.
    return fields.idees.map((idee, i) => {
      const rang = i + 1;
      const cle = i ? `mini:${rang}` : 'mini';
      return {
        ...tache(i ? { ...options, idee: couleur ? poserCouleur(idee, couleur) : idee } : options),
        id: cle,
        out: cle,
        proposition: rang,
        label: `Miniature, proposition ${rang}`,
        file: `99-miniature-proposition-${rang}.png`,
      };
    });
  }
  /** Affiches à départager. Vide dès que le choix est fait, et pour une suite, qui reprend l’affiche de la série. */
  get propositions() {
    return this.jobs.filter((j) => j.proposition);
  }
  /** L’affiche choisie devient la miniature du film, donc le modèle des épisodes suivants. Les autres restent dans ses prises. */
  async choisirMiniature(rang: number) {
    return this.exclusive(async () => {
      const lot = this.propositions;
      const choisie = lot.find((j) => j.proposition === rang);
      if (!this.pkg || this.running || !choisie || !this.ready[choisie.out]) return false;
      const attendue = lot.find((j) => this.awaitingResult(j));
      if (attendue) {
        reportIssue(`Récupère d’abord le résultat de « ${attendue.label} », ou abandonne cette demande.`, this.pkg.id);
        return false;
      }
      const image = await this.media(choisie.out);
      if (!image) throw new Error('Image introuvable. Rouvre le film, puis choisis de nouveau.');
      const next = $state.snapshot(this.state);
      next.miniature = rang;
      if (next.thumbnail) next.thumbnail.idee = choisie.thumbnail?.idee;
      // Le même fichier change de place : son avis le suit, sans nouvelle demande à l’IA.
      const avis = $state.snapshot(this.avisDe(choisie));
      if (avis) next.avis = { ...next.avis, mini: avis };
      const archives: Parameters<typeof commit>[0] = [];
      const prises: Prise[] = [];
      for (const { out } of lot) if (out !== choisie.out && this.ready[out]) await this.archiver(out, next, archives, prises);
      const recue = next.jobs[choisie.id];
      for (const { id, out } of lot) {
        delete next.jobs[id];
        delete next.stale?.[out];
      }
      next.jobs.mini = recue ?? { st: 'done' };
      if (choisie.out !== 'mini') archives.push(['media', this.full('mini'), image]);
      const retires = lot.filter((j) => j.out !== 'mini').map((j) => this.full(j.out));
      await commit([...archives, ['state', this.pkg.id, next]], 'save', retires, prises);
      this.state = next;
      for (const { out } of lot) this.dropUrl(out);
      this.buildJobs();
      await this.refresh();
      toast('Miniature choisie. Les prochains épisodes la reprendront.');
      return true;
    });
  }
  /** Garde l’ancienne version d’un média dans les prises, dans la même transaction que ce qui la remplace. */
  private async archiver(out: string, next: PkgState, archives: Parameters<typeof commit>[0], prises: Prise[]) {
    const key = takeKey(out);
    // Le moteur copie une prise depuis l’emplacement qu’elle nomme. Une proposition change d’emplacement : elle s’enregistre comme un média.
    if (window.studio?.projets && takeSource(key) === out) {
      const id = this.urls[out]?.match(/^\/media\/([a-f0-9]{64})$/)?.[1];
      if (!id) throw new Error('La prise a changé. Rouvre le film.');
      prises.push({ cle: this.full(key), id });
    } else {
      const previous = await this.media(out);
      if (!previous) return;
      archives.push(['media', this.full(key), previous]);
    }
    next.takes ??= [];
    next.takes.unshift(key);
    return key;
  }

  /* ---------- aperçus ---------- */
  // Le package conserve la durée demandée à Grok, même si le clip reçu est plus court.
  /** Scènes du film monté : durées, voix et temps des sous-titres après la coupe des blancs. */
  get timeline() {
    return this.timedScenes(this.state.clipSeconds);
  }
  /** Mêmes scènes, en temps de la vidéo reçue : l'écoute, le calage et `state.timings` ne connaissent que ce repère. */
  get prises() {
    return this.mesurees(this.state.clipSeconds);
  }
  get durationSummary() {
    const scenes = this.pkg?.scenes ?? [];
    const measured = scenes.filter(({ n }) => this.ready[`video:${n}`] && this.state.clipSeconds?.[`video:${n}`]);
    return filmDuration(
      scenes.reduce((t, s) => t + s.dur, 0),
      this.prises.reduce((t, s) => t + s.dur, 0),
      measured.length,
      scenes.length,
      this.timeline.reduce((t, s) => t + s.dur, 0),
    );
  }
  private timedScenes(seconds: PkgState['clipSeconds']): Scene[] {
    const scenes = this.mesurees(seconds);
    if (!this.mix.couper) return scenes;
    return scenes.map((scene) => {
      const key = `video:${scene.n}`;
      // Sans durée mesurée, la fin est inconnue. En émotion et en action, le geste muet avant ou après la réplique est la scène.
      if (!seconds?.[key] || direction(scene).mode !== 'dialogue') return scene;
      // Grok n'a pas reçu ce prompt. Un fichier importé peut venir d'une prise Higgsfield retouchée : dans le doute, le geste reste.
      return couper(scene, this.state.moteurs?.[key] === 'grok' ? undefined : bordsMuets(this.state.magi?.[scene.n]?.texte));
    });
  }
  /** Plans parlés du prompt qui a donné cette vidéo. Un fichier importé ou une vidéo Grok a son propre découpage. */
  private plansParles(n: number) {
    return estPayant(this.state.moteurs?.[`video:${n}`]) ? plansParles(this.state.magi?.[n]?.texte) : [];
  }
  /** Changements de plan demandés pour cette vidéo, quand elle vient de ce prompt. */
  coupesPrevues(n: number) {
    return estPayant(this.state.moteurs?.[`video:${n}`]) ? coupesPrevues(this.state.magi?.[n]?.texte) : [];
  }
  private mesurees(seconds: PkgState['clipSeconds']): Scene[] {
    return (this.pkg?.scenes ?? []).map((scene) => {
      const key = `video:${scene.n}`;
      const dur = this.ready[key] && seconds?.[key];
      const voix = this.ready[key] ? this.voix[this.urls[key]] : undefined;
      const son = voix?.length ? { voix: dansPlans(voix, this.plansParles(scene.n)) } : {};
      if (!dur)
        return this.ready[key] && (this.state.timings?.[key] || voix?.length)
          ? { ...scene, ...son, timing: this.state.timings?.[key] }
          : scene;
      // Sous 400 ms, les deux marges du SRT se chevaucheraient.
      return { ...scene, ...son, dur, timing: this.state.timings?.[key], vid: dur <= 0.4 ? '' : scene.vid };
    });
  }
  // Par adresse de média : une nouvelle prise a la sienne, et rien n'est à enregistrer dans le film.
  private voix = $state<Record<string, Timing[]>>({});
  private ecoutes = new Map<string, Promise<Timing[] | undefined>>();
  // Teintes de chaque planche, par adresse de média elles aussi.
  private teintes = $state<Record<string, number[]>>({});
  /** Couleur de chaque personnage dans les sous-titres : le choix du créateur, sinon celle de sa fiche ou de sa planche. */
  get couleurs() {
    return this.couleursAvec(this.mix);
  }
  couleursAvec(mix: Mix) {
    const chars = this.pkg?.chars ?? [];
    const auto = couleursDuFilm(
      chars.map((c) => ({
        identite: norm(c.name).replace(/ (AVANT|APRES)$/, ''),
        couleur: c.couleur,
        genre: genreDe(c),
        planche: this.teintes[this.urls[`char:${norm(c.name)}`]] ?? [],
      })),
    );
    return chars.map((c, i) => ({ cle: norm(c.name), nom: cap(c.name), couleur: mix.couleurs?.[norm(c.name)] ?? auto[i] }));
  }
  /** Sous-titres mot par mot, pour l'aperçu comme pour le film */
  groupes(scenes = this.timeline, mix = this.mix) {
    const couleurs = this.couleursAvec(mix);
    const parNom = (qui: string) => {
      const c = parlant(qui, this.pkg?.chars ?? []);
      return couleurs.find((x) => x.cle === norm(c?.name ?? ''))?.couleur ?? COULEUR_HORS_CHAMP;
    };
    return groupesMots(scenes, mix.font, parNom);
  }
  /** Sous-titres incrustés dans le film. Vide seulement sans aucune réplique : une scène non écoutée garde des temps estimés. */
  private fichierAss(scenes: Scene[], mix: Mix) {
    return buildAss(
      this.groupes(scenes, mix),
      mix,
      scenes.map((s) => s.n),
    );
  }
  /** D’où viennent les temps des sous-titres d’une scène : la voix ou la main, une écoute en cours, sinon le nombre de mots. */
  calage({ n, timing, voix }: Pick<Scene, 'n' | 'timing' | 'voix'>) {
    if (timing || voix?.length) return 'cale';
    return this.ready[`video:${n}`] && !this.voix[this.urls[`video:${n}`]] ? 'ecoute' : 'estime';
  }
  /** Écoute les voix et lit la couleur des planches, sur l'ordinateur et sans modèle. */
  async preparerSousTitres() {
    await Promise.all([this.ecouterVoix(), this.lireTeintes()]);
  }
  private async lireTeintes() {
    await Promise.all(
      (this.pkg?.chars ?? []).map(async ({ name }) => {
        const key = `char:${norm(name)}`;
        const url = this.urls[key];
        if (!this.ready[key] || !url || this.teintes[url]) return;
        const blob = await this.media(key).catch(() => undefined);
        const lues = blob ? await teintesImage(blob).catch(() => []) : [];
        if (this.urls[key] === url) this.teintes[url] = lues;
      }),
    );
  }
  /** Repère les passages parlés des vidéos reçues, sur l'ordinateur et sans modèle, pour estimer les sous-titres. */
  async ecouterVoix() {
    const attente = (this.pkg?.scenes ?? [])
      .map((s) => ({ key: `video:${s.n}`, vid: s.vid }))
      .filter(({ key, vid }) => this.ready[key] && this.urls[key] && !this.voix[this.urls[key]] && repliques(vid).length);
    const lues: { key: string; url: string; voix?: Timing[] }[] = [];
    for (const { key } of attente) {
      const url = this.urls[key];
      if (!url) continue;
      let ecoute = this.ecoutes.get(url);
      if (!ecoute) {
        ecoute = this.media(key)
          .then(async (blob) => blob && passagesParles(envelope(await decodeMono(blob))))
          // Vidéo sans piste audio lisible : l'estimation au nombre de mots reste, et la prise reste entière.
          .catch(() => []);
        this.ecoutes.set(url, ecoute);
      }
      lues.push({ key, url, voix: await ecoute });
    }
    // Tout d'un coup : la durée du film coupé change une seule fois, pas à chaque scène écoutée.
    for (const { key, url, voix } of lues) {
      // Un film changé ou une prise remplacée pendant la lecture n'a plus cette adresse.
      if (voix && this.urls[key] === url) this.voix[url] = voix;
      this.ecoutes.delete(url);
    }
  }
  async refresh() {
    const ready: Record<string, boolean> = {};
    const api = window.studio?.projets;
    const refs = new Map<string, string>();
    if (api) {
      const actifs = this.jobs.filter((j) => !this.state.stale?.[j.out]);
      for (let i = 0; i < actifs.length; i += 500) {
        const lot = actifs.slice(i, i + 500);
        const medias = await api.medias(lot.map((j) => this.full(j.out)));
        medias.forEach((m, k) => {
          if (m) refs.set(lot[k].out, m.id);
        });
      }
    }
    for (const j of this.jobs) {
      if (this.state.stale?.[j.out]) {
        ready[j.out] = false;
        this.dropUrl(j.out);
      } else if (api) {
        const id = refs.get(j.out);
        ready[j.out] = !!id;
        if (id) this.urls[j.out] = '/media/' + id;
        else this.dropUrl(j.out);
      } else {
        const b = await this.media(j.out);
        ready[j.out] = !!b;
        if (b && !this.urls[j.out]) this.urls[j.out] = URL.createObjectURL(b);
      }
    }
    this.ready = ready;
  }
  dropUrl(k: string) {
    if (this.urls[k]) {
      URL.revokeObjectURL(this.urls[k]);
      delete this.urls[k];
    }
  }
  /** Références attendues que ce scénario ne fabrique pas et qui manquent (partie précédente non importée) */
  async absent() {
    const out: string[] = [];
    for (const r of new Set(this.jobs.flatMap((j) => j.refs.filter((x) => !this.producer(x))))) if (!(await this.has(r))) out.push(r);
    return out;
  }

  /* ---------- dossier de sortie : choisi une fois (ex. D:\Video IA ou Films/Video IA), sinon Téléchargements ---------- */
  async loadOutDir() {
    this.outDir = (await window.studio.dossier?.actuel()) ?? null;
    // Un ancien FileSystemDirectoryHandle ne révèle pas son chemin à Electron. Ne jamais rediriger l'export en silence.
    if (!this.outDir) {
      const ancien = await get<{ name: string }>('state', '__outDir');
      if (ancien?.name) this.outDir = { name: ancien.name, id: '' };
    }
  }
  async chooseOutDir() {
    if (!window.studio.dossier) return reportIssue('Dans ClipClap, choisis un dossier ou garde Téléchargements.');
    try {
      const h = await window.studio.dossier.choisir();
      if (!h) return;
      this.outDir = h;
      toast(`Dossier de sortie : ${h.name}`);
      log(`Dossier de sortie choisi : ${h.name}`);
    } catch {
      reportIssue('Choix impossible. Vérifie les droits du dossier puis réessaie.');
    }
  }
  async clearOutDir() {
    try {
      if (await get('state', '__outDir')) await put('state', '__outDir', null);
      await window.studio.dossier.oublier();
      this.outDir = null;
      toast('Retour au dossier Téléchargements');
    } catch (e) {
      this.report(e);
    }
  }
  async dirReady() {
    if (!this.outDir) return true;
    try {
      return await window.studio.dossier.verifier(this.outDir.id);
    } catch {
      return false;
    }
  }
  private destination() {
    return { dir: this.outDir, folder: this.folder, root: safe(settings.folder) };
  }
  async writeOut(name: string, blob: Blob, target = this.destination()) {
    const { dir, folder, root } = target;
    const relative = dir ? `${folder}/${name}` : `${root}/${folder}/${name}`;
    const { id } = await enregistrer(blob, relative, 'overwrite', dir?.id);
    return { id, relative };
  }
  private filename(j: Job, blob: Blob) {
    const t = blob.type;
    const ext = /mp4/.test(t)
      ? 'mp4'
      : /webm/.test(t)
        ? 'webm'
        : /jpe?g/.test(t)
          ? 'jpg'
          : /webp/.test(t)
            ? 'webp'
            : j.kind === 'video'
              ? 'mp4'
              : 'png';
    return j.file.replace(/\.\w+$/, `.${ext}`);
  }
  async saveFile(j: Job, blob: Blob) {
    await this.writeOut(this.filename(j, blob), blob);
  }

  /* ---------- moteur vidéo ---------- */
  /** Prix acceptés pour la production en cours. Ils choisissent aussi le modèle, pas le réglage du moment. */
  private lancement?: { prix?: PrixConfirmes; deuxImages?: boolean; quotaBloque?: boolean };
  /** Vidéos payantes à lancer dès que leur prix est confirmé. */
  aConfirmer = $state<{
    titre: string;
    moteur: MoteurPayant;
    definition: DefinitionWan;
    taches: Job[];
    lancer: (prix: PrixConfirmes) => unknown;
  }>();
  /** Service qui a la demande en cours, sinon celui qui recevra la prochaine. */
  site(j: Job): 'gpt' | MoteursVideo[string] {
    if (j.kind === 'image') return 'gpt';
    const s = this.st(j);
    // Pendant l'envoi, la fiche garde encore l'ancienne demande : l'ordre confirmé fait foi.
    if (this.lancement && s.st === 'run') return this.prochainMoteur;
    if (s.request && (s.st === 'run' || s.pendingResult)) return s.request.moteur ?? 'grok';
    return this.prochainMoteur;
  }
  /** Un ordre confirmé avec Magi 2 avant son retrait garde son moteur. */
  get prochainMoteur(): MoteursVideo[string] {
    if (this.lancement) return this.lancement.prix?.moteur ?? 'grok';
    return settings.moteurVideo;
  }
  /** Service qui a créé la vidéo affichée, ou qui la créera. Vide si la vidéo a été ajoutée à la main. */
  origine(j: Job) {
    const site = j.kind === 'video' && this.ready[j.out] ? this.state.moteurs?.[j.out] : this.site(j);
    return site ? siteName(site) : '';
  }
  /** Lecture locale seule. Un ancien découpage reste utilisable après relecture explicite.
   * Une référence absente ou un prompt périmé, en revanche, ne se confirment pas. */
  async verifierAvantPrix(taches: Job[]) {
    const pkg = this.pkg;
    if (!pkg || !taches.length) throw new Error('Rouvre le film avant de lancer les vidéos.');
    const alertes: string[] = [];
    const images = new Set<string>();
    const lot = new Set(taches.map((j) => j.n));
    for (const j of taches) {
      const n = j.n ?? 0;
      const scene = pkg.scenes.find((s) => s.n === n);
      const texte = this.state.magi?.[n]?.texte;
      const refs = this.referencesMagi(n);
      if (!scene || !texte || !this.magiAJour(n) || !refs.length)
        throw new Error(`Scène ${n} · Vérifie la consigne vidéo avant de continuer.`);
      const erreur = erreurPrompt(texte, refs.length);
      if (erreur) throw new Error(`Scène ${n} · ${erreur}`);
      try {
        lirePrompt(texte, scene, refs.length, voixParlees(pkg, scene), scene === pkg.scenes[0]);
      } catch (e) {
        if (!(e instanceof DefautPrompt)) throw e;
        alertes.push(`Scène ${n} · ${e.raison}.`);
      }
      for (const { cle, nom } of refs) {
        if (cle.startsWith('raccord:')) {
          const parent = this.raccordVideo(j);
          // La vidéo du parent sera disponible dans le lot. Un essai isolé utiliserait son image fixe.
          if (lot.has(parent)) continue;
          const video = this.videoRaccord(cle);
          if (video && parent != null) {
            if (images.has(video)) continue;
            const clip = await this.media(video);
            if (!clip || !(await continuityFrame(clip, this.vueRaccord(parent))))
              throw new Error(`Scène ${n} · Vérifie la vidéo de raccord de la scène ${parent}. Elle est illisible.`);
            images.add(video);
            continue;
          }
          alertes.push(`Scène ${n} · le raccord utilisera l’image de départ de la scène ${parent} au lieu de sa vidéo.`);
        }
        const key = cle.replace('raccord:', 'scene:');
        if (images.has(key)) continue;
        const image = await this.media(key);
        const bitmap = image && (await createImageBitmap(image).catch(() => undefined));
        if (!bitmap) throw new Error(`Scène ${n} · Vérifie cette image absente ou illisible dans Visuels (${nom}).`);
        const { width, height } = bitmap;
        bitmap.close();
        images.add(key);
        if (key.startsWith('scene:') && !formatVertical(width, height))
          alertes.push(`Scène ${n} · l’image ${width} × ${height} risque d’être coupée au format 9:16.`);
      }
    }
    return alertes;
  }
  // La fenêtre demande toujours un prix. Le contexte de production, lui, exécute l'ordre déjà confirmé.
  private demanderPrix(titre: string, taches: Job[], prix: PrixConfirmes | undefined, lancer: (prix: PrixConfirmes) => unknown) {
    const moteur = settings.moteurVideo;
    if (window.atelier || prix || !estPayant(moteur)) return false;
    this.aConfirmer = { titre, moteur, definition: settings.definitionWan, taches, lancer };
    return true;
  }
  private raccordVideo(j: Job) {
    return this.pkg && j.n != null ? continuitySource(this.pkg, j.n) : undefined;
  }
  // Un accord porte sur une seule destination. Le raccord reste dans les références du prompt.
  private decorPossible(n: number) {
    const prompt = this.state.magi?.[n];
    if (!this.pkg || !this.state.imagesApproved || !prompt || prompt.source !== this.sourceMagi(n, false)) return;
    const refs = this.referencesMagi(n);
    const parent = continuitySource(this.pkg, n);
    if (parent == null || refs.at(-1)?.cle !== `raccord:${parent}` || !this.magiAJour(parent)) return;
    const repere = decorStable(this.pkg, n, prompt.texte, refs.length);
    if (repere) return { parent, repere };
  }
  private async empreinteDecor(n: number, images: string[]) {
    const choix = this.decorPossible(n);
    if (!choix) throw new Error('Raccord modifié. Vérifie les scènes et redemande le prix.');
    const { parent } = choix;
    return empreinte([
      this.pkg?.id,
      n,
      parent,
      this.pkg?.scenes.map((s) => [s.n, s.cont, s.realisation, s.raccords]),
      this.state.magi?.[parent]?.texte,
      this.state.magi?.[n]?.texte,
      this.sourceMagi(n, false),
      images,
    ]);
  }
  async decorsDuLot(lot: Job[]) {
    const choix = [];
    for (const { id, n } of lot) {
      if (n == null) continue;
      const option = this.decorPossible(n);
      if (!option || this.ready[`video:${n}`] || this.ready[`video:${option.parent}`] || !lot.some((j) => j.n === option.parent)) continue;
      const accord = await this.empreinteDecor(n, await this.imagesMagi(n, true));
      choix.push({ id, n, ...option, accord });
    }
    return choix;
  }
  // Chaque scène a au plus un parent. Les fins de chaîne donnent le nombre maximal
  // de vidéos indépendantes, même si certaines doivent d’abord attendre un raccord.
  maxVideos(moteur: MoteurPayant, lot: Job[], decors?: PrixConfirmes['decors']) {
    if (moteur !== 'wan') return 1;
    const parents = new Set(lot.map((j) => (decors?.[j.id] ? undefined : this.raccordVideo(j))));
    return Math.min(4, lot.filter((j) => !parents.has(j.n)).length);
  }
  /** Vidéos à créer dont la consigne manque ou ne correspond plus à la scène. */
  get promptsManquants() {
    if (!estPayant(settings.moteurVideo)) return [];
    return this.jobs.filter((j) => j.kind === 'video' && !this.ready[j.out] && !this.magiAJour(j.n ?? 0)).map((j) => j.n ?? 0);
  }

  /* ---------- exécution ---------- */
  /** La scène suivante repart d'une image que le film montre encore. */
  private vueRaccord(n: number) {
    const prise = this.prises.find((s) => s.n === n);
    return vueRaccord(this.timeline.find((s) => s.n === n)?.coupe, prise?.dur ?? 0);
  }
  async filesFor(j: Job, decor = this.lancement?.prix?.decors?.[j.id]) {
    if (estPayant(this.site(j)) && j.n != null) {
      // Le prompt cite les images par leur rang : envoyer exactement la liste qui a servi à l'écrire.
      const images = await this.imagesMagi(j.n, !!decor);
      if (decor && (await this.empreinteDecor(j.n, images)) !== decor)
        throw new Error('Les références ont changé. Vérifie le décor et redemande le prix.');
      return { files: images.map((data, i) => ({ name: `image-${i + 1}`, data })), names: [] };
    }
    const files: { name: string; data: string }[] = [];
    const names: string[] = [];
    const add = async (r: string, what: string) => {
      const b = await this.media(r);
      if (!b) {
        if (j.refs.includes(r)) throw new Error('Référence manquante. Ajoute l’image avant de relancer.');
        return;
      }
      files.push({ name: `${r.replace(':', '-').toLowerCase().replace(/ /g, '-')}.png`, data: await toData(b) });
      names.push(what);
    };
    for (const r of j.refs)
      await add(
        r,
        r === 'affiche'
          ? 'l’affiche de l’épisode précédent'
          : r.startsWith('char:')
            ? `la planche de référence de ${r.slice(5)}`
            : `l'image de départ de la scène ${r.slice(6)} (référence de décor uniquement, sans reprendre ses personnages)`,
      );
    if (j.kind === 'image' && j.group === 'scene' && this.pkg?.scenes[0]?.n === j.n) {
      await add(
        'episode',
        'dernière image de l’épisode précédent, pour le raccord uniquement. Respecte le nouveau décor et les personnages du plan demandé',
      );
    }
    if (j.kind === 'video')
      for (const r of j.charRefs || []) await add(r, `la planche de référence de ${r.slice(5)} (pour garder le personnage identique)`);
    if (j.kind === 'video' && this.pkg && j.n != null) {
      const source = continuitySource(this.pkg, j.n);
      if (source != null) {
        const key = `video:${source}`;
        const clip = this.state.stale?.[key] ? undefined : (this.urls[key] ?? (await this.media(key)));
        const frame = clip && (await continuityFrame(clip, this.vueRaccord(source)));
        if (frame) {
          files.push({ name: `raccord-${source}.jpg`, data: frame });
          names.push(`une image de la vidéo de la scène ${source} (raccord uniquement)`);
        } else await add(`scene:${source}`, `l’image de la scène ${source} (raccord uniquement)`);
      }
    }
    return { files, names };
  }
  messageFor(j: Job, names: string[]) {
    if (estPayant(this.site(j))) return this.state.magi?.[j.n ?? 0]?.texte ?? '';
    // La durée et les références voyagent séparément : Grok reçoit le texte de la scène tel quel.
    if (j.lane === 'grok') return j.prompt;
    const raccord = j.group === 'scene' && this.pkg && j.n != null ? raccordPrompt(this.pkg, j.n) : '';
    const refs = j.group === 'char' ? [j.out] : (j.charRefs ?? j.refs);
    const univers = this.pkg?.chars
      .filter((c) => c.univers && refs.includes('char:' + norm(c.name)))
      .map((c) => c.name + ' — ' + c.univers)
      .join('\n');
    const image = [j.prompt, univers, raccord].filter(Boolean).join('\n\n');
    return names.length
      ? `Images jointes, dans l'ordre : ${names.map((n, i) => `${i + 1}) ${n}`).join(' ; ')}. Génère une seule image.\n\n${image}`
      : image;
  }
  service(j: Job) {
    return siteName(this.site(j));
  }
  private verifiedAt: Partial<Record<Site, number>> = {};
  /** Dernière erreur de chaque compte, pour dire quoi faire. Elle ne vaut que si `conn` n’est pas `ok`. */
  raisons = $state<Partial<Record<Site, Raison>>>({});
  /** Quota restant de chaque compte, relevé par son dernier contrôle réussi. */
  quotas = $state<Partial<Record<Site, Mesure[]>>>({});
  /** Crédits du compte Dreamina, relevés par son dernier contrôle réussi. */
  creditsDreamina = $state<number>();
  /** Contrôle lancé par un écran, sans clic : il ne refait pas un contrôle réussi depuis moins de dix minutes. */
  async verifierSeul(sites: Site[]) {
    const recent = (s: Site) => this.conn[s] === 'ok' && Date.now() - (this.verifiedAt[s] ?? 0) < 600000;
    await this.checkConnections(
      sites.filter((s) => !recent(s)),
      true,
    );
  }
  async checkConnections(only?: Site | Site[], seul = false) {
    const sites: Site[] = only
      ? [only].flat()
      : [...(storyWriter() === 'claude' ? (['claude'] as const) : []), 'gpt', settings.moteurVideo];
    // Un contrôle déjà parti pour un compte n’empêche pas de vérifier les autres.
    const libres = sites.filter((s) => this.conn[s] !== 'checking');
    await Promise.all(
      libres.map(async (site) => {
        this.conn[site] = 'checking';
        try {
          // Higgsfield n'a pas de compte à ouvrir : demander un prix vérifie la clé et l'accès au modèle sans rien générer.
          if (estHiggsfield(site)) {
            const prix = await window.studio.higgsfield?.estimer(6, site, settings.definitionWan);
            if (prix && 'code' in prix) throw new ErreurService(prix.message, prix.code);
          } else if (site === 'seedance') {
            const compte = await window.studio.dreamina?.compte();
            if (compte && 'code' in compte) throw new ErreurService(compte.message, compte.code);
            this.creditsDreamina = compte?.credits;
          } else this.quotas[site] = (await acp(site === 'gpt' ? 'codex-text' : site, { check: true }, { timeout: 60000 }))?.quota;
          this.conn[site] = 'ok';
          this.verifiedAt[site] = Date.now();
        } catch (e) {
          const err = cause(e).message;
          const code = codeDe(e);
          delete this.quotas[site];
          if (site === 'seedance') this.creditsDreamina = undefined;
          this.raisons[site] = { texte: err, code };
          this.conn[site] = verdict(code);
          // Le journal compte comme une donnée : y écrire sans clic empêcherait de restaurer une sauvegarde sur un ordinateur neuf.
          if (!seul) log(`Vérification ${siteName(site)} : ${err}`, true);
        }
      }),
    );
  }
  /** Un compte refusé pendant une génération. */
  private refuser(site: Site, texte: string) {
    this.raisons[site] = { texte, code: 'connexion' };
    this.conn[site] = 'bad';
  }
  /* ---------- consignes vidéo des moteurs payants ---------- */
  ecritureMagi = $state<{ projet: string; n: number; fait: number; total: number; depuis: number }>();
  erreurMagi = $state<{ projet: string; n: number; texte: string }>();
  private arretMagi?: AbortController;
  brouillon = $state<number>();
  private avantBrouillon?: AbortController;
  get peutAnticiper() {
    return (
      storyWriter() === 'claude' &&
      estPayant(settings.moteurVideo) &&
      !this.ecritureMagi &&
      this.state.brouillonEnAttente == null &&
      !this.jobs.some((j) => j.kind === 'video' && this.ready[j.out]) &&
      this.pkg?.scenes.some(({ n }) => !this.state.magi?.[n]) === true
    );
  }

  /** Images jointes, dans l’ordre des @Image. Le choix des planches pour Grok ne s’applique pas ici. */
  referencesMagi(n: number): Reference[] {
    const j = this.producer(`video:${n}`);
    if (!j || !this.pkg) return [];
    const raccord = this.raccordVideo(j);
    const planches = (j.charRefs ?? []).slice(0, IMAGES_MAX - 1 - Number(raccord != null));
    return [
      { cle: `scene:${n}`, nom: `image de départ de la scène ${n}` },
      ...planches.map((cle) => ({ cle, nom: this.refLabel(cle) })),
      ...(raccord != null ? [{ cle: `raccord:${raccord}`, nom: `image de raccord, scène ${raccord}` }] : []),
    ];
  }
  /** Vidéo dont une vue sert de raccord, sinon l’image de sa scène. Seule règle pour l’envoi et pour l’empreinte du prompt. */
  private videoRaccord(cle: string) {
    const video = cle.replace('raccord:', 'video:');
    return video !== cle && this.ready[video] && !this.state.stale?.[video] ? video : undefined;
  }
  private precedentMagi(n: number) {
    const scenes = this.pkg?.scenes ?? [];
    const avant = scenes[scenes.findIndex((s) => s.n === n) - 1];
    return avant && this.state.magi?.[avant.n]?.texte;
  }
  // Une image ou une vidéo de raccord refaite, une réplique corrigée ou une planche en plus périme le prompt sans l’effacer.
  private sourceMagi(n: number, videos = true) {
    const image = (cle: string) => this.st(this.producer(cle.replace('raccord:', 'scene:')) ?? ({ id: '' } as Job)).at;
    const reference = (cle: string) => {
      const video = videos && this.videoRaccord(cle);
      // L’adresse suit le contenu : une relance échouée efface la date de la tâche, pas la vidéo déjà reçue.
      return video ? [video, this.urls[video]] : [cle, image(cle)];
    };
    const scene = this.pkg?.scenes.find((s) => s.n === n);
    const plans = plansPrecedents(this.precedentMagi(n));
    return JSON.stringify([scene?.vid, scene?.dur, this.referencesMagi(n).map(({ cle }) => reference(cle)), plans]);
  }
  magiAJour(n: number) {
    const source = this.state.magi?.[n]?.source;
    // Un prompt écrit d’après l’image reste bon quand la vidéo arrive : dans un lot, tous sont écrits et payés avant elle.
    return source === this.sourceMagi(n) || source === this.sourceMagi(n, false);
  }
  /** Ce qui manque avant d’écrire le prompt de cette scène, en une phrase à afficher. */
  attenteMagi(n: number) {
    return this.running ? 'Attends la fin de la production.' : this.manqueReference(n);
  }
  private manqueReference(n: number) {
    for (const { cle } of this.referencesMagi(n)) {
      const out = cle.replace('raccord:', 'scene:');
      if (this.ready[out] && !this.state.stale?.[out]) continue;
      return out.startsWith('char:')
        ? `Crée d’abord la planche : ${this.refLabel(out)}.`
        : `Crée d’abord l’image de la scène ${out.slice(6)}.`;
    }
    return '';
  }
  async imagesMagi(n: number, fixe = false) {
    const images: string[] = [];
    for (const { cle } of this.referencesMagi(n)) {
      const video = fixe ? undefined : this.videoRaccord(cle);
      const clip = video && (await this.media(video));
      const vue = clip && (await continuityFrame(clip, this.vueRaccord(Number(cle.split(':')[1]))));
      if (!fixe && cle.startsWith('raccord:') && !vue && (this.lancement?.prix?.decors || limiteVideos(this.lancement?.prix) > 1))
        throw new Error('Impossible de lire la vidéo de raccord. Vérifie la scène précédente avant de relancer.');
      const image = vue ? undefined : await this.media(cle.replace('raccord:', 'scene:'));
      if (!vue && !image) throw new Error('Référence manquante. Ajoute l’image avant de relancer.');
      images.push(vue || (await toData(image as Blob)));
    }
    return images;
  }
  /**
   * Écrit les prompts l’un après l’autre. Ceux déjà reçus restent si l’on arrête ou si une scène échoue.
   * Un texte corrigé à la main n’est remplacé qu’avec l’accord donné dans la scène.
   */
  async ecrireMagi(scenes: number[], remplacer = false) {
    const pkg = this.pkg;
    if (!pkg || this.ecritureMagi || !scenes.length) return;
    const arret = new AbortController();
    this.arretMagi = arret;
    this.erreurMagi = undefined;
    const projet = pkg.id;
    try {
      for (const [fait, n] of scenes.entries()) {
        this.ecritureMagi = { projet, n, fait, total: scenes.length, depuis: Date.now() };
        try {
          const attente = this.attenteMagi(n);
          if (attente) throw new Error(attente);
          if (this.state.magi?.[n]?.modifie && !remplacer)
            throw new Error(
              'Tu as corrigé cette consigne vidéo à la main. Dans la scène, choisis « Réécrire » pour garder ton texte ou le remplacer.',
            );
          const source = this.sourceMagi(n);
          const precedent = this.precedentMagi(n);
          const { texte } = await ecrirePrompt(pkg, n, this.referencesMagi(n), await this.imagesMagi(n), arret.signal, precedent);
          await this.garderMagi(projet, n, { texte, source }, arret.signal);
          log(`Consigne vidéo écrite · Scène ${n}`, false, projet);
        } catch (e) {
          if (arret.signal.aborted) return;
          this.erreurMagi = { projet, n, texte: errText(e) };
          log(`Consigne vidéo, scène ${n} : ${errText(e)}`, true, projet);
          return;
        }
      }
    } finally {
      this.ecritureMagi = undefined;
    }
  }
  arreterMagi() {
    this.arretMagi?.abort();
  }
  /** Un réglage peut être en cours d’enregistrement quand une réponse arrive. Ne pas la perdre pour autant. */
  private async attendreLibre(signal?: AbortSignal) {
    for (let i = 0; this.occupied && i < 100 && !signal?.aborted; i++) await new Promise((ok) => setTimeout(ok, 100));
    signal?.throwIfAborted();
  }
  ecriturePublication = $state<{ projet: string; depuis: number }>();
  erreurPublication = $state<{ projet: string; texte: string }>();
  private arretPublication?: AbortController;
  /** Écrit la description et les hashtags, sur demande. Quitter la page n’arrête pas l’écriture. */
  async ecrirePublication() {
    const pkg = this.pkg;
    if (!pkg || this.ecriturePublication) return;
    const arret = new AbortController();
    this.arretPublication = arret;
    this.erreurPublication = undefined;
    this.ecriturePublication = { projet: pkg.id, depuis: Date.now() };
    try {
      await this.garderPublication(pkg.id, await ecrireTextePublication(pkg, arret.signal), arret.signal);
      log('Description TikTok écrite', false, pkg.id);
    } catch (e) {
      if (arret.signal.aborted) return;
      this.erreurPublication = { projet: pkg.id, texte: errText(e) };
      log(`Description TikTok : ${errText(e)}`, true, pkg.id);
    } finally {
      this.ecriturePublication = undefined;
    }
  }
  arreterPublication() {
    this.arretPublication?.abort();
  }
  async modifierPublication(publication: Omit<Publication, 'modifie'>) {
    if (!this.pkg) return 'Film fermé.';
    if (!publicationValide(publication)) return 'Description trop longue. Raccourcis-la.';
    try {
      await this.garderPublication(this.pkg.id, { ...publication, modifie: true });
      return '';
    } catch {
      return 'Texte non enregistré. Attends la fin de l’opération en cours, puis réessaie.';
    }
  }
  private async garderPublication(projet: string, recue: Publication, signal?: AbortSignal) {
    // Le champ non retouché vient de l’état affiché : la base refuse un tableau encore lié à l’écran.
    const publication = $state.snapshot(recue);
    await this.attendreLibre(signal);
    const garde = await this.exclusive(async () => {
      if (this.pkg?.id !== projet || this.running) return false;
      await put('state', projet, { ...$state.snapshot(this.state), publication });
      this.state.publication = publication;
      return true;
    });
    if (!garde) throw new Error('Le film était occupé ou fermé à la réception du texte. Relance l’écriture.');
  }
  private async enregistrerMagi(projet: string, n: number, prompt: PromptMagi) {
    const next = $state.snapshot(this.state);
    next.magi = { ...next.magi, [n]: prompt };
    if (next.brouillonEnAttente === n) delete next.brouillonEnAttente;
    await put('state', projet, next);
    this.state = next;
  }
  private async garderMagi(projet: string, n: number, prompt: PromptMagi, signal?: AbortSignal) {
    await this.attendreLibre(signal);
    const garde = await this.exclusive(async () => {
      if (this.pkg?.id !== projet || this.running || prompt.source !== this.sourceMagi(n)) return false;
      await this.enregistrerMagi(projet, n, prompt);
      return true;
    });
    if (!garde) throw new Error('Le film a changé pendant l’écriture. Rouvre la scène, puis relance l’écriture.');
  }
  /** Relire et corriger à la main vaut accord sur la scène telle qu’elle est maintenant. */
  async modifierMagi(n: number, texte: string) {
    const erreur = erreurPrompt(texte, this.referencesMagi(n).length);
    if (erreur) return erreur;
    if (!this.pkg) return 'Film fermé.';
    try {
      await this.garderMagi(this.pkg.id, n, { texte: texte.trim(), source: this.sourceMagi(n), modifie: true });
      return '';
    } catch {
      return 'Prompt non enregistré. Attends la fin de l’opération en cours, puis réessaie.';
    }
  }
  private priseDisponible(j: Job) {
    return j.group !== 'mini' && j.prompt && this.jobs.includes(j) && this.ready[j.out] && !this.running && !this.awaitingResult(j);
  }
  /** Le début, le milieu et la fin d’une vidéo reçue. */
  private async vuesDe(url: string, signal: AbortSignal) {
    const vues: string[] = [];
    for (const fraction of [0.1, 0.5, 0.9]) {
      signal.throwIfAborted();
      const vue = await continuityFrame(url, fraction);
      if (vue) vues.push(vue);
    }
    return vues;
  }
  /** Un moteur payant suit un prompt écrit d’après la scène, pas la consigne du scénario. */
  suitPromptMagi(j: Job) {
    return j.kind === 'video' && j.n != null && estPayant(this.site(j)) && !!this.state.magi?.[j.n];
  }
  /** Demande une autre version du texte affiché, retouches comprises. N’enregistre rien et ne lance aucune génération. */
  async proposerRetouche(j: Job, texte: string, demande: string, signal: AbortSignal): Promise<Retouche & { source?: string }> {
    const { pkg } = this;
    if (!pkg || !this.jobs.includes(j)) throw new Error('Film fermé.');
    const refus = this.st(j).st === 'err' ? serviceMessage(this.st(j).err ?? '') : '';
    if (!this.suitPromptMagi(j) || j.n == null) return retoucherConsigne({ demande, refus, texte }, signal);
    const attente = this.attenteMagi(j.n);
    if (attente) throw new Error(attente);
    const source = this.sourceMagi(j.n);
    const url = this.ready[j.out] ? this.urls[j.out] : undefined;
    const vues = url ? await this.vuesDe(url, signal) : [];
    const images = await this.imagesMagi(j.n);
    return { ...(await retoucherPrompt(pkg, j.n, this.referencesMagi(j.n), images, vues, { demande, refus, texte }, signal)), source };
  }
  /**
   * Le créateur a comparé et accepté : son choix est protégé comme une retouche à la main. Rend la raison d’un refus.
   * `avant` : texte enregistré au moment de la demande. S’il a changé depuis, rien n’est écrasé.
   */
  async garderRetouche(j: Job, avant: string, { texte, source }: Retouche & { source?: string }) {
    if (source === undefined)
      return (await this.modifierConsigne(j, avant, texte)) ? '' : 'Texte non enregistré. La scène a changé : redemande une proposition.';
    if (!this.pkg || j.n == null || this.state.magi?.[j.n]?.texte !== avant)
      return 'La consigne a changé entre-temps. Redemande une proposition.';
    try {
      await this.garderMagi(this.pkg.id, j.n, { texte, source, modifie: true });
      return '';
    } catch {
      return 'La scène a changé pendant l’écriture. Redemande une proposition.';
    }
  }
  async conseiller(j: Job, defaut: string, precision: string, signal: AbortSignal) {
    const url = this.urls[j.out];
    if (!this.priseDisponible(j) || !url) throw new Error('Retrouve cette prise avant de la corriger.');
    const { files, names } = await this.filesFor(j);
    const prises: string[] = [];
    if (j.kind === 'video') prises.push(...(await this.vuesDe(url, signal)));
    else {
      const image = await this.media(j.out);
      if (image) prises.push(await toData(image));
    }
    signal.throwIfAborted();
    if (!prises.length || !this.priseDisponible(j) || url !== this.urls[j.out])
      throw new Error('Impossible de relire la prise. Rouvre le film.');
    const action = j.kind === 'video' && this.pkg && j.n != null ? raccordPrincipal(this.pkg, j.n) : undefined;
    return proposerCorrection(this.messageFor(j, names), defaut, precision, names, [...files.map((f) => f.data), ...prises], signal, {
      action,
      planche: j.group === 'char',
    });
  }
  async appliquerCorrection(j: Job, before: string, url: string, ajout: string) {
    return this.exclusive(async () => {
      if (!this.priseDisponible(j) || j.prompt !== before || this.urls[j.out] !== url) return false;
      if (!(await this.ecrireConsigne(j, corrigerPrompt(before, ajout)))) return false;
      toast('Consigne corrigée. La prise actuelle reste en place.');
      return true;
    });
  }
  /** Réécrit la consigne d’une tâche en échec. Une vidéo existe déjà : ses répliques restent celles que l’on entend. */
  async modifierConsigne(j: Job, before: string, after: string) {
    return this.exclusive(async () => {
      if (j.prompt !== before || this.awaitingResult(j)) return false;
      const fige = j.kind === 'video' && j.n != null && this.dialogueLock(j.n);
      if (fige && spoken(before).join('\n') !== spoken(after).join('\n')) return false;
      return this.ecrireConsigne(j, after.trim());
    });
  }
  /** À appeler sous `exclusive`. Change la consigne d’une planche, d’une image ou d’une vidéo dans le scénario. */
  private async ecrireConsigne(j: Job, after?: string) {
    const pkg = this.pkg;
    const stored = pkg && (await get<StoredPkg>('pkgs', pkg.id));
    if (!after || !stored || this.pkg !== pkg || !this.jobs.includes(j) || this.running) return false;
    const champ = j.kind === 'video' ? 'vid' : 'img';
    const updated =
      j.group === 'char'
        ? remplacerPlanche(stored.html, j.out, j.prompt, after)
        : j.n && remplacerPrompt(stored.html, j.n, champ, j.prompt, after);
    if (!updated) return false;
    await put('pkgs', stored.id, { ...stored, html: updated.html });
    const char = pkg.chars.find((c) => `char:${norm(c.name)}` === j.out);
    const scene = pkg.scenes.find((x) => x.n === j.n);
    if (j.group === 'char' && char) char.sheet = after;
    else if (scene) scene[champ] = after;
    j.prompt = after;
    return true;
  }

  /* ---------- relecture des images ---------- */
  relectureImages = $state<{ projet: string; cles: string[]; fait: number; total: number; depuis: number }>();
  erreurRelecture = $state<{ projet: string; texte: string }>();
  private arretRelecture?: AbortController;
  avisDe(j: Job) {
    const avis = this.state.avis?.[j.out];
    return avis && avis.source === this.urls[j.out] && !this.awaitingResult(j) ? avis : undefined;
  }
  private relisible = (j: Job) => j.kind === 'image' && this.ready[j.out] && !this.state.stale?.[j.out] && !this.awaitingResult(j);
  /** Affiches reçues que l’IA peut comparer. */
  private get aDepartager() {
    const lot = this.propositions.filter(this.relisible);
    return lot.length > 1 ? lot : [];
  }
  /** La miniature que l’IA conseille, et pourquoi. Refaire une affiche efface ce conseil. */
  get miniatureConseillee() {
    const lot = this.aDepartager;
    const avis = this.state.avis?.[DEPARTAGE];
    const valable = avis?.source === sourceDepartage(lot.map((j) => this.urls[j.out])) && lot.some((j) => j.out === avis.preferee);
    return valable ? avis : undefined;
  }
  /** Images reçues du groupe. Celles qui ont déjà un avis ne sont pas renvoyées : chaque demande compte dans l’abonnement.
   * Les affiches à départager partent toutes, dans une seule demande, tant qu’aucun conseil ne porte sur elles. */
  imagesARelire(groupe: Groupe) {
    const comparer = this.miniatureConseillee ? [] : this.aDepartager;
    return this.jobs.filter((j) => this.relisible(j) && duGroupe(groupe, j.out) && (!this.avisDe(j) || comparer.includes(j)));
  }
  /** Images déjà parties en relecture, par film et par fichier, jusqu’à la fermeture de l’app. Après une panne ou un arrêt, seul un clic les renvoie. */
  private envoyees = $state.raw<string[]>([]);
  imagesJamaisEnvoyees(groupe: Groupe) {
    return this.imagesARelire(groupe).filter((j) => !this.envoyees.includes(`${this.pkg?.id} ${this.urls[j.out]}`));
  }
  /** Quitter la page n’arrête pas la relecture. Les avis reçus restent si l’on arrête ou si un envoi échoue. */
  async relireImages(groupe: Groupe, seulement?: string[]) {
    const pkg = this.pkg;
    const cles = this.imagesARelire(groupe)
      .map((j) => j.out)
      .filter((cle) => !seulement || seulement.includes(this.urls[cle]));
    if (!pkg || this.relectureImages || this.running || !cles.length) return;
    const arret = new AbortController();
    this.arretRelecture = arret;
    this.erreurRelecture = undefined;
    this.relectureImages = { projet: pkg.id, cles, fait: 0, total: cles.length, depuis: Date.now() };
    const envoi = cles.map((cle) => `${pkg.id} ${this.urls[cle]}`);
    try {
      const images = this.jobs.filter((j) => j.kind === 'image');
      const presentes = images.filter((j) => this.ready[j.out]).map((j) => j.out);
      const refs = Object.fromEntries(images.map((j) => [j.out, j.refs.filter((r) => r.startsWith('char:') && this.ready[r])]));
      let fait = 0;
      for (const lot of lots(cles, presentes, refs)) {
        this.relectureImages = { ...this.relectureImages, cles: lot.relire, fait };
        const pieces = await Promise.all([...lot.references, ...lot.relire].map((cle) => this.pieceARelire(cle)));
        arret.signal.throwIfAborted();
        const departager = this.aDepartager.map((j) => j.out).filter((cle) => lot.relire.includes(cle));
        const recus = await relireLot(
          pieces.slice(lot.references.length).map((p) => p.piece),
          pieces.slice(0, lot.references.length).map((p) => p.piece),
          pieces.map((p) => p.data),
          arret.signal,
          departager,
        );
        const sources = Object.fromEntries(pieces.map((p) => [p.piece.cle, p.source]));
        // Une affiche déjà jugée ne repart que pour être comparée : son premier avis reste.
        const avis = Object.fromEntries(
          Object.entries(recus).filter(([cle]) => this.state.avis?.[cle]?.source !== sources[cle] || cle === DEPARTAGE),
        );
        if (departager.length) sources[DEPARTAGE] = sourceDepartage(departager.map((cle) => sources[cle]));
        // Une production lancée entre-temps tient le film : l’avis, déjà compté dans l’abonnement, attend sa fin.
        while (this.running && this.pkg?.id === pkg.id && !arret.signal.aborted) await new Promise((ok) => setTimeout(ok, 500));
        await this.garderAvis(pkg.id, avis, sources, arret.signal);
        fait += lot.relire.length;
      }
      log('Images relues', false, pkg.id);
    } catch (e) {
      if (arret.signal.aborted) return;
      this.erreurRelecture = { projet: pkg.id, texte: errText(e) };
      log(`Relecture des images : ${errText(e)}`, true, pkg.id);
    } finally {
      if (arret.signal.reason !== COUPURE) this.envoyees = [...this.envoyees, ...envoi];
      this.relectureImages = undefined;
    }
  }
  /** `coupee` : une production prend la place. Ces images repartiront seules, alors qu’un arrêt du créateur attend son clic. */
  arreterRelecture(coupee = false) {
    this.arretRelecture?.abort(coupee ? COUPURE : undefined);
  }
  private async pieceARelire(cle: string) {
    const j = this.producer(cle);
    const source = this.urls[cle];
    const image = j && (await this.media(cle));
    if (!image) throw new Error('Image introuvable. Rouvre le film, puis relance la relecture.');
    const { data, largeur, hauteur } = await imageReduite(image, 1024);
    const action = j.n != null ? this.pkg?.scenes.find((s) => s.n === j.n)?.vid : undefined;
    const piece: Piece = { cle, titre: j.label, consigne: j.prompt, action, largeur, hauteur, essais: this.takesFor(cle).length };
    return { piece, data, source };
  }
  private async garderAvis(projet: string, avis: Record<string, Avis>, sources: Record<string, string>, signal: AbortSignal) {
    await this.attendreLibre(signal);
    const garde = await this.exclusive(async () => {
      if (this.pkg?.id !== projet || this.running) return false;
      const recus = Object.entries(avis).map(([cle, a]) => [cle, { ...a, source: sources[cle] }]);
      const next = { ...$state.snapshot(this.state).avis, ...Object.fromEntries(recus) };
      await put('state', projet, { ...$state.snapshot(this.state), avis: next });
      this.state.avis = next;
      return true;
    });
    if (!garde) throw new Error('Le film était occupé ou fermé à la réception de l’avis. Relance la relecture.');
  }
  /** Garde avec le film un contrôle ou une décision du créateur, tant que ce qui a été jugé ne change pas. */
  async noterAvis(cle: string, avis: Avis & { source: string }) {
    if (this.pkg)
      await this.garderAvis(this.pkg.id, { [cle]: $state.snapshot(avis) }, { [cle]: avis.source }, new AbortController().signal);
  }
  /** Ajoute la correction de l’avis à la consigne, puis refait l’image. L’ancienne reste dans les prises. */
  async refaireSelonAvis(j: Job) {
    const avis = this.avisDe(j);
    const correction = avis && correctionImage(avis);
    const pret = !correction || (await this.corrigerSelonAvis(j, correction));
    if (pret) return this.runOne(j.id);
    reportIssue('Consigne non corrigée, rien n’a été relancé. Réessaie, ou utilise « Refaire ».', this.pkg?.id);
  }
  private async corrigerSelonAvis(j: Job, correction: string) {
    if (j.group !== 'mini') return this.exclusive(() => this.ecrireConsigne(j, corrigerPrompt(j.prompt, correction)));
    const reglages = this.thumbnail;
    const moment = reglages && corrigerPrompt(reglages.moment, correction);
    return !!moment && this.setThumbnail({ ...$state.snapshot(reglages), moment });
  }
  dialogueLock(n: number) {
    const job = this.producer('video:' + n);
    if (!job || this.running) return 'Attends la fin de la production.';
    if (this.awaitingResult(job) || this.st(job).st === 'run')
      return 'Une vidéo a déjà été demandée. Termine la recherche avant de modifier le texte.';
    if (this.ready[job.out] || this.state.stale?.[job.out] || this.takesFor(job.out).length) return TEXTE_FIGE;
  }
  async editDialogue(n: number, before: string, lines: string[]) {
    return this.editVideo(n, before, (html) => editScript(html, n, before, lines));
  }
  private async editVideo(n: number, before: string, modifier: (html: string) => ReturnType<typeof editScript>) {
    return this.exclusive(async () => {
      if (!this.pkg || this.dialogueLock(n)) return false;
      const stored = await get<StoredPkg>('pkgs', this.pkg.id);
      const scene = this.pkg.scenes.find((s) => s.n === n);
      const job = this.producer('video:' + n);
      if (!stored || !scene || !job || scene.vid !== before || job.prompt !== before) return false;
      const updated = modifier(stored.html);
      if (!updated || this.dialogueLock(n)) return false;
      await put('pkgs', stored.id, { ...stored, html: updated.html });
      scene.vid = updated.after;
      job.prompt = updated.after;
      return true;
    });
  }
  takesFor(out: string) {
    return this.state.takes?.filter((key) => takeSource(key) === out) ?? [];
  }
  async takeFile(key: string) {
    if (takeSource(key) && this.state.takes?.includes(key)) return this.media(key);
  }
  // Comme pour la frise, laisser Electron servir les vidéos sans les copier en mémoire.
  async takePreview(key: string) {
    if (!takeSource(key) || !this.state.takes?.includes(key)) return;
    if (window.studio?.projets) {
      const file = await window.studio.projets.lire('media', this.full(key));
      if (file && typeof file === 'object') return '/media/' + file.id;
      return;
    }
    const blob = await this.takeFile(key);
    if (blob) return URL.createObjectURL(blob);
  }
  async deleteTake(key: string) {
    return this.exclusive(async () => {
      if (!this.pkg || !takeSource(key) || !this.state.takes?.includes(key)) return;
      const next = $state.snapshot(this.state);
      next.takes = next.takes?.filter((k) => k !== key);
      if (next.timings) delete next.timings[key];
      if (next.moteurs) delete next.moteurs[key];
      await commit([['state', this.pkg.id, next]], 'save', [this.full(key)]);
      this.state = next;
      return true;
    });
  }
  async chooseTake(out: string, key: string) {
    return this.exclusive(async () => {
      const job = this.producer(out);
      if (!job || takeSource(key) !== out || this.awaitingResult(job) || this.retenuPar(job)) return;
      const blob = await this.takeFile(key);
      if (!blob) throw new Error('Prise introuvable. Choisis une autre prise.');
      await this.storeMedia(job, blob, true, key);
      toast(job.group === 'mini' ? 'Version retenue pour ce film.' : 'Prise retenue. Vérifie les raccords du film.');
      return true;
    });
  }
  /** Ajouter ce fichier rend-il obsolète ce qui en dépend ? Une planche compte même nouvelle : les images ont été faites sans elle. */
  private retire = (j: Job) => this.ready[j.out] || j.group === 'char';
  /** Changer une image oublie les tâches faites d’après elle. Une demande déjà partie, peut-être payée, se récupère ou s’abandonne d’abord. */
  private retenuPar(j: Job) {
    if (!this.retire(j)) return;
    const attendue = dependants(j.out, this.jobs).find((d) => this.awaitingResult(d));
    if (attendue) reportIssue(`Récupère d’abord le résultat de « ${attendue.label} », ou abandonne cette demande.`, this.pkg?.id);
    return attendue;
  }
  private async storeMedia(j: Job, blob: Blob, manual = false, selected?: string, automatique = false) {
    if (!this.pkg) throw new Error('Film fermé');
    if (!manual) this.stage(j, 'Vérification du fichier reçu');
    const seconds = await validateMedia(blob, j.kind);
    // Dernier point d’arrêt avant la transaction qui invalide les descendants.
    if (!manual && this.stopFlag) throw new Error('Arrêté');
    const next = $state.snapshot(this.state);
    if (j.kind === 'image') delete next.imagesApproved;
    next.stale ??= {};
    delete next.stale[j.out];
    // Un fichier remplacé rend ses descendants obsolètes, même après réouverture.
    // L’historique, les médias et les dépendances basculent dans une transaction.
    const changed = new Set([j.out]);
    if (this.retire(j)) {
      for (const child of dependants(j.out, this.jobs)) {
        changed.add(child.out);
        if (this.ready[child.out]) next.stale[child.out] = true;
        delete next.jobs[child.id];
      }
    }
    const archives: Parameters<typeof commit>[0] = [];
    const prises: Prise[] = [];
    const remove: string[] = [];
    for (const out of changed) {
      if (!this.ready[out]) continue;
      const key = await this.archiver(out, next, archives, prises);
      if (!key) continue;
      if (next.timings?.[out]) next.timings[key] = next.timings[out];
      if (next.moteurs?.[out]) next.moteurs[key] = next.moteurs[out];
      if (out !== j.out) remove.push(this.full(out));
    }
    for (const key of changed)
      if (key.startsWith('video:')) {
        if (next.clipSeconds) delete next.clipSeconds[key];
        if (next.timings) delete next.timings[key];
        if (next.moteurs) delete next.moteurs[key];
        delete next.exported;
        delete next.exportFolder;
        delete next.script;
      }
    if (seconds) {
      next.clipSeconds ??= {};
      next.clipSeconds[j.out] = seconds;
    }
    if (selected) {
      next.takes = next.takes?.filter((k) => k !== selected);
      if (next.timings?.[selected]) {
        next.timings[j.out] = next.timings[selected];
        delete next.timings[selected];
      }
      if (next.moteurs?.[selected]) {
        next.moteurs[j.out] = next.moteurs[selected];
        delete next.moteurs[selected];
      }
      remove.push(this.full(selected));
    }
    if (!manual && this.stopFlag) throw new Error('Arrêté');
    if (!manual) this.stage(j, 'Enregistrement dans le film');
    if (!manual && j.kind === 'video') {
      if (automatique) next.copyMissing = true;
      next.moteurs ??= {};
      next.moteurs[j.out] = this.st(j).request?.moteur ?? 'grok';
    }
    // Reprendre une prise générée n'en fait pas un fichier ajouté à la main. L'origine d'une prise d'image n'est pas notée : ne rien affirmer.
    const ajoutee = manual && !next.moteurs?.[j.out] && !(selected && j.kind === 'image');
    next.jobs[j.id] = { st: 'done', at: Date.now(), manual: ajoutee };
    const key = this.full(j.out);
    const urls = await commit([...archives, ['media', key, blob], ['state', this.pkg.id, next]], 'save', remove, prises);
    this.state = next;
    for (const key of changed) {
      this.dropUrl(key);
      this.ready[key] = false;
    }
    this.ready[j.out] = true;
    this.urls[j.out] = urls?.get(key) ?? URL.createObjectURL(blob);
    if (window.atelier) this.recu = j.id;
    // Les références restent dans le studio. Seules les vidéos rejoignent automatiquement le montage.
    if (j.kind === 'image' || automatique) return;
    try {
      if (!manual) this.stage(j, 'Copie de la vidéo dans le dossier du film');
      await this.saveFile(j, blob);
    } catch (e) {
      this.deliveryError = copyFailure(errText(e));
      this.logFilm(this.deliveryError, true);
      await this.markCopyMissing(true);
    }
  }
  private requetes = new Set<AbortController>();
  private preparation?: AbortController;
  async runJob(j: Job, tour?: TourMedia) {
    const previous = this.awaitingResult(j) ? this.st(j) : undefined;
    try {
      return await this.generateJob(j, previous, tour);
    } catch (error) {
      // Même si IndexedDB refuse le tout premier enregistrement, la carte doit quitter « en cours ».
      if (this.st(j).st === 'run')
        this.state.jobs[j.id] = previous ?? { ...this.fichierRecu(j), st: 'err', err: errText(error), code: codeDe(error) };
      throw error;
    } finally {
      if (this.suivi(j)) delete this.progress[j.id];
    }
  }
  /**
   * Remplace le prix accepté des vidéos Higgsfield par leur coût réel, promotion déduite. Higgsfield le publie après coup :
   * l'app le cherche à l'ouverture du film et de son activité. Personne ne l'attend, donc un échec reste silencieux.
   */
  async releverCouts() {
    const service = window.studio?.higgsfield;
    const projet = this.pkg?.id;
    const cherches = coutsAChercher(this.state.bilan);
    if (!service?.couts || !projet || this.running || !cherches.length) return;
    const lignes = $state.snapshot(cherches.map((c) => c.ligne));
    const reels = await service.couts(projet, lignes).catch(() => []);
    if (!reels.some((r) => typeof r === 'number' && tarifValide(r))) return;
    // Le film a pu changer pendant la lecture : n'écrire que si le bilan pose encore la même question.
    if (!(await this.libre()) || this.running || this.pkg?.id !== projet) return;
    const memes = coutsAChercher(this.state.bilan);
    if (JSON.stringify(memes) !== JSON.stringify(cherches)) return;
    // Comme une relecture : une action lancée pendant cette écriture l'attend au lieu d'être refusée.
    const ecriture = this.tenir(async () => {
      const next = $state.snapshot(this.state);
      cherches.forEach(({ place }, i) => {
        const reel = reels[i];
        if (typeof reel === 'number' && tarifValide(reel) && next.bilan) next.bilan.demandes[place].reel = reel;
      });
      await put('state', projet, next);
      this.state = next;
      void loadProjects([projet]).catch((e) => this.report(e));
    }).finally(() => {
      if (this.relecture === ecriture) this.relecture = undefined;
    });
    this.relecture = ecriture;
    await ecriture;
  }
  /** Date et origine du fichier en place. Une relance ratée ou abandonnée ne le change pas : elle les garde. */
  private fichierRecu(j: Job): JobState {
    const { at, manual } = this.st(j);
    return this.ready[j.out] ? { ...(at && { at }), ...(manual && { manual }) } : {};
  }
  private async generateJob(j: Job, previous?: JobState, tour?: TourMedia) {
    const preparation = performance.now();
    const recu = this.fichierRecu(j);
    // Une relance peut échouer pendant la préparation. Garder la demande précédente jusque-là.
    this.state.jobs[j.id] = { ...recu, ...previous, st: 'run' };
    await this.saveState();
    const progress = this.begin(j, j.refs.length ? 'Préparation des références' : 'Préparation de la consigne');
    this.logFilm(`Début : ${j.label}`);
    let submission: JobState | undefined;
    const { files, names } = await this.filesFor(j);
    progress.references = files.length;
    const prompt = this.messageFor(j, names);
    const minutes = delaiMinutes(this.state.bilan, this.site(j), (sortie) => !!this.ready[sortie]);
    try {
      if (this.stopFlag || (tour && (tour.annulation.aborted || this.pausing))) throw new Error('Arrêté');
      progress.stage = `Connexion à ${this.service(j)}`;
      // Enregistrer l'identifiant avant l'envoi pour retrouver la copie après une interruption.
      const site = this.site(j);
      const moteur = estPayant(site) ? site : undefined;
      const accord = this.lancement?.prix;
      const prix = moteur && accord && montants(accord)[j.id];
      if (moteur && !montantValide(moteur, prix)) throw new Error('Confirme le prix de cette vidéo avant de la lancer.');
      const decor = this.lancement?.prix?.decors?.[j.id];
      const request = { id: crypto.randomUUID(), ...(moteur && { moteur }), ...(decor && { decor }) };
      const sent = Date.now();
      this.state.jobs[j.id] = { ...recu, st: 'run', sent, request };
      // Même transaction que la demande récupérable. Une reprise ou un import de fichier
      // ne passe pas ici. Une fermeture brutale laisse une durée inconnue.
      this.state.bilan ??= { demandes: [] };
      const demandes = this.state.bilan.demandes;
      const index = demandes.length;
      demandes.push({
        sortie: j.out,
        reprise: !!this.ready[j.out] || !!this.state.stale?.[j.out] || demandes.some((d) => d.sortie === j.out),
        ...(moteur && { moteur, ...(moteur === 'seedance' ? { credits: prix } : { usd: prix }), id: request.id }),
      });
      try {
        await this.saveState();
        if (this.stopFlag || (tour && (tour.annulation.aborted || this.pausing))) throw new Error('Arrêté');
      } catch (error) {
        demandes.splice(index, 1);
        throw error;
      }
      submission = { sent, request, pendingResult: true };
      const debut = performance.now();
      const resp = await this.requestMedia(
        j,
        {
          cmd: 'run',
          requestId: request.id,
          prompt,
          files,
          ...(j.kind === 'video' && { duration: j.duration }),
          ...(moteur && { modele: moteur, definition: this.lancement?.prix?.definition, prix }),
          timeout: minutes * 60000,
        },
        tour,
      );
      // Une autre scène peut avoir remplacé l’état entier ou retiré sa ligne après un refus.
      // Dans ce lot, chaque sortie a au plus une demande en vol.
      const bilan = this.state.bilan.demandes;
      const ligne = bilan.findLastIndex((d) => d.sortie === j.out);
      if (ligne < 0) throw new Error('Demande introuvable dans le bilan. Vérifie le résultat avant de relancer.');
      // Une vidéo ratée dont le service ne dit pas s’il a rendu le prix garde sa ligne : la dépense a pu avoir lieu.
      if (!resp.ok && resp.submitted === false && !('payee' in resp)) bilan.splice(ligne, 1);
      else {
        const d = bilan[ligne];
        d.ms = Math.round(performance.now() - debut);
        if (moteur === 'wan') {
          d.tempsWan = { preparationMs: Math.round(debut - preparation) };
          if ('acceptationMs' in resp) d.tempsWan.acceptationMs = resp.acceptationMs;
          if ('suiviWan' in resp) d.tempsWan.suivi = resp.suiviWan;
        }
      }
      if (resp.ok && 'usd' in resp && resp.usd) bilan[ligne].usd = resp.usd;
      if (resp.ok && 'credits' in resp && resp.credits !== undefined) bilan[ligne].credits = resp.credits;
      if (!resp.ok) {
        if (resp.submitted === false) submission = undefined;
        throw new ErreurService(resp.error, resp.code);
      }
      if (this.stopFlag) throw new Error('Arrêté');
      await this.receive(j, resp.results, moteur === 'wan' ? { id: request.id, preparation } : undefined);
      return true;
    } catch (e) {
      const code = this.stopFlag ? 'panne' : codeDe(e);
      const err = this.stopFlag ? 'Arrêté' : code === 'delai' ? this.lateText(j, minutes) : errText(e);
      if (code === 'connexion') this.refuser(this.site(j), err);
      this.logFilm(`Erreur (${j.label}) : ${err}`, true);
      this.state.jobs[j.id] = (!submission && previous) || {
        ...recu,
        st: 'err',
        err,
        code,
        ...submission,
        ...(submission?.request && (this.stopFlag || this.pausing) && { request: { ...submission.request, sansReprise: true } }),
        ...(code === 'connexion' && {
          accountFailureAt: Date.now(),
          ...(this.site(j) === 'seedance' && { accountFailureSite: 'seedance' as const }),
        }),
      };
    }
    await this.saveState();
    return false;
  }
  private async requestMedia(j: Job, command: Parameters<typeof magi>[0], tour?: TourMedia) {
    const requete = new AbortController();
    this.requetes.add(requete);
    const annuler = () => requete.abort();
    if (tour) {
      this.preparation = requete;
      tour.annulation.addEventListener('abort', annuler);
    }
    const detacher = () => {
      if (this.preparation === requete) this.preparation = undefined;
      tour?.annulation.removeEventListener('abort', annuler);
    };
    let ok = false;
    try {
      const video = j.kind === 'video';
      const site = this.site(j);
      const send = estHiggsfield(site) ? magi : { gpt: codex, grok, seedance }[site];
      if (estPayant(site) && command.cmd === 'run') this.stage(j, `Envoi des images à ${fournisseur(site)}`);
      const reponse = await send(command, requete.signal, (phase, limiteImages?: number) => {
        const suivi = this.suivi(j);
        if (phase === 'receiving') {
          if (suivi) suivi.limite = undefined;
          this.stage(j, video ? 'Réception de la vidéo' : 'Réception de l’image');
        } else if (command.cmd === 'run') {
          if (suivi) {
            suivi.limite = command.timeout;
            suivi.habituel = dureeHabituelle(this.state.bilan, site, (sortie) => !!this.ready[sortie]);
          }
          this.stage(j, `Demande envoyée à ${this.service(j)}`);
          detacher();
          if (!video && limiteImages !== 2) {
            this.avantBrouillon?.abort();
            tour?.enSerie();
          }
          tour?.acceptee();
        }
      });
      ok = reponse.ok;
      if (tour && !video && reponse.ok) {
        const limite = 'limiteImages' in reponse ? reponse.limiteImages : undefined;
        if (limite === 1) {
          this.avantBrouillon?.abort();
          tour.enSerie();
        } else if (limite !== 2) {
          // Le PNG est acquis. Fermer uniquement les nouveaux départs, même si le contrôle a échoué.
          ok = false;
          if (this.lancement) this.lancement.quotaBloque = true;
        }
      }
      return reponse;
    } finally {
      detacher();
      this.requetes.delete(requete);
      if (tour) await tour.retour(ok);
    }
  }
  private async receive(j: Job, results: unknown[], wan?: { id: string; preparation?: number }, automatique = false) {
    const debut = performance.now();
    const r = results[results.length - 1] as { url?: string; data?: string | null; blob?: Blob } | undefined;
    if (!r?.url && !r?.blob) throw new Error('Résultat média manquant');
    this.stage(j, 'Lecture du fichier reçu');
    const blob = r.blob ?? (await mediaResponse(r.data || (r.url as string)));
    if (this.stopFlag) throw new Error('Arrêté');
    await this.storeMedia(j, blob, false, undefined, automatique);
    // La transaction a remplacé l’état. Le dernier chronométrage ne doit jamais remettre en cause la prise payée.
    const temps = wan && this.state.bilan?.demandes.find((d) => d.id === wan.id)?.tempsWan;
    if (wan && temps) {
      const fin = performance.now();
      temps.enregistrementMs = Math.round(fin - debut);
      if (wan.preparation != null) temps.totalMs = Math.round(fin - wan.preparation);
      try {
        await this.saveState();
      } catch {
        this.logFilm('Vidéo enregistrée, durée de l’enregistrement indisponible.');
      }
    }
    this.logFilm(`Terminé : ${j.label}`);
  }
  /** Un délai dépassé ne dit pas que le site a échoué : seulement que le studio n'a rien reçu à temps */
  private lateText(j: Job, min: number) {
    return `${j.kind === 'image' ? 'Image' : 'Vidéo'} non reçue après ${min} min. Récupère le résultat sans nouvelle génération.`;
  }
  private async repriseValide(j: Job, r: Reprise) {
    const { request, sent, pendingResult, st, at, manual, collectionFailed } = this.st(j);
    if (
      window.studio?.travaux ||
      r.projet !== this.pkg?.id ||
      r.tache !== j.id ||
      !request ||
      request.id !== r.id ||
      request.illustration ||
      request.sansReprise ||
      !sent ||
      !pendingResult ||
      st !== 'err' ||
      collectionFailed ||
      at ||
      manual ||
      this.ready[j.out] ||
      this.state.stale?.[j.out] ||
      this.takesFor(j.out).length ||
      this.missingImages(j).length
    )
      return false;
    const d = this.state.bilan?.demandes.findLast((x) => x.sortie === j.out);
    if (!d || d.reprise || d.moteur !== request.moteur || (d.moteur && (d.id !== r.id || !montantValide(d.moteur, d.credits ?? d.usd))))
      return false;
    const acquise = (x: Job) => this.ready[x.out] || this.awaitingResult(x);
    if (j.kind === 'video') {
      if (
        !this.state.imagesApproved ||
        !this.imagesReady ||
        this.propositions.length ||
        (request.moteur && !this.magiAJour(j.n ?? 0)) ||
        this.jobs.some((x) => x.kind === 'video' && this.raccordVideo(x) === j.n && acquise(x))
      )
        return false;
    } else if (this.state.imagesApproved || dependants(j.out, this.jobs).some(acquise)) return false;
    if (!(await this.readyState(j)).ok) return false;
    const { files, names } = await this.filesFor(j, request.decor);
    return correspond(r.revision, {
      requestId: r.id,
      prompt: this.messageFor(j, names),
      files,
      ...(j.kind === 'video' && { duration: j.duration, modele: request.moteur, prix: d.credits ?? d.usd }),
    });
  }
  /** Va chercher le résultat d'une demande déjà envoyée (délai dépassé, studio fermé entre-temps), sans la renvoyer */
  async collectOne(id: string, reprise?: Reprise) {
    return this.exclusive(async () => {
      const j = this.jobs.find((x) => x.id === id);
      if (!j || this.running) return;
      const before = this.st(j);
      if (reprise && (!(await this.repriseValide(j, reprise)) || this.stopFlag)) return;
      if (!before.request || before.request.tab != null) {
        this.operationError = 'Demande introuvable. Ajoute le fichier à la main ou relance la tâche.';
        return;
      }
      if (window.studio?.travaux) return this.confier({ tache: id, recuperer: true });
      if (!reprise && j.kind === 'video') await this.dirReady();
      this.running = true;
      this.stopFlag = false;
      const progress = this.begin(j, `Recherche du résultat de ${this.service(j)}, sans nouvel envoi`);
      this.logFilm(`${j.label} · ${progress.stage}`);
      // Un service payant dit clairement quand une vidéo a échoué. Il n'y a alors plus rien à récupérer.
      let perdue = false;
      let rendue = true;
      try {
        const resp = await this.requestMedia(j, { cmd: 'collect', requestId: before.request.id });
        const wan = before.request.moteur === 'wan' ? { id: before.request.id } : undefined;
        if (wan && (!reprise || resp.ok) && 'suiviWan' in resp) {
          const demande = this.state.bilan?.demandes.find((d) => d.id === wan.id);
          if (demande) demande.tempsWan = { ...demande.tempsWan, recuperation: resp.suiviWan };
        }
        if (this.stopFlag) throw new Error('Arrêté');
        if (!resp.ok) {
          perdue = !!before.request.moteur && resp.submitted === false;
          rendue = !('payee' in resp);
          throw new ErreurService(resp.error, resp.code);
        }
        await this.receive(j, resp.results, wan, !!reprise);
        toast(`Récupéré : ${j.label}`);
      } catch (e) {
        const err = errText(e);
        const code = this.stopFlag ? 'panne' : codeDe(e);
        this.logFilm(`Récupération impossible (${j.label}) : ${err}`, true);
        // Un contrôle automatique infructueux ne vaut pas une tentative manuelle et ne débloque aucune relance.
        if (reprise && !perdue && !this.stopFlag) return;
        const facture = this.state.bilan?.demandes.findLast((d) => d.sortie === j.out && d.moteur);
        if (perdue && rendue && facture) facture[facture.moteur === 'seedance' ? 'credits' : 'usd'] = 0;
        this.state.jobs[j.id] = perdue
          ? { ...this.fichierRecu(j), st: 'err', err, code }
          : {
              ...this.fichierRecu(j),
              st: 'err',
              err: this.stopFlag ? 'Arrêté' : err,
              code,
              sent: before.sent,
              request: this.stopFlag ? { ...before.request, sansReprise: true } : before.request,
              pendingResult: true,
              collectionFailed: !this.stopFlag,
              lastCollection: this.stopFlag ? before.lastCollection : Date.now(),
              ...(code === 'connexion' && { accountFailureAt: Date.now() }),
            };
        await this.saveState();
      } finally {
        delete this.progress[j.id];
        this.running = false;
        this.pausing = false;
        await this.refresh();
      }
    });
  }
  async readyState(j: Job) {
    if (!j.prompt && j.kind === 'video') return { blocked: 'Pas de prompt vidéo. Ajoute la vidéo à la main.' };
    if (!j.prompt && j.group === 'scene') return { blocked: 'Pas de prompt image. Ajoute cette image à la main.' };
    if (estPayant(this.site(j)) && !this.magiAJour(j.n ?? 0)) return { blocked: 'Écris d’abord la consigne vidéo de cette scène.' };
    if (!j.prompt) return { blocked: 'Pas de prompt pour cette planche. Copie-la depuis un autre film ou ajoute un fichier.' };
    for (const r of j.refs) {
      if (await this.has(r)) continue;
      const p = this.producer(r);
      if (p && ['err', 'blocked'].includes(this.st(p).st || ''))
        return { blocked: `« ${p.label} » est en échec ou bloquée. Corrige-la d’abord.` };
      return { blocked: `Il manque ${this.refLabel(r)}. Ajoute cette image avant de continuer.` };
    }
    return { ok: true };
  }

  async keepPrevious(id: string) {
    return this.exclusive(async () => {
      const job = this.jobs.find((j) => j.id === id);
      if (!this.pkg || !job || !this.awaitingResult(job)) return;
      const next = $state.snapshot(this.state);
      if (this.ready[job.out]) next.jobs[id] = { ...this.fichierRecu(job), st: 'done' };
      else delete next.jobs[id];
      await put('state', this.pkg.id, next);
      this.state = next;
    });
  }
  awaitingResult(j: Job) {
    const state = this.st(j);
    return state.st === 'err' && state.pendingResult;
  }
  /** Tâches qui attendent un geste, une ligne par cause. Le bandeau et Produire lisent la même liste. */
  get problemes() {
    return problemGroups(this.jobs, this.ready, (j) => this.st(j)).filter(({ job }) => !this.suivi(job));
  }
  // Un seul rédacteur suit le film, même si les images arrivent dans le désordre.
  // Seule l'attente de Claude se fait hors du verrou commun aux écritures du film.
  private async rediger(tour: TourMedia, writing: WritingTask['writing'], fin: AbortController) {
    const pkg = this.pkg;
    const fini = () => fin.signal.aborted || this.stopFlag || this.pausing || tour.annulation.aborted || this.stepDone(2);
    if (!pkg || fini()) return;
    while (!fini()) {
      const demande = await tour.serialiser(async () => {
        if (fini() || !this.peutAnticiper || this.pkg !== pkg) return;
        const scene = pkg.scenes.find(({ n }) => !this.magiAJour(n));
        if (!scene || this.state.magi?.[scene.n] || this.manqueReference(scene.n)) return;
        const n = scene.n;
        const source = this.sourceMagi(n);
        const images = await this.imagesMagi(n);
        if (fini() || source !== this.sourceMagi(n)) return;
        // Même une fermeture brutale ne doit pas faire renvoyer le prompt au prochain lot.
        this.state.brouillonEnAttente = n;
        await this.saveState();
        return { n, source, images, refs: this.referencesMagi(n), precedent: this.precedentMagi(n) };
      });
      if (!demande || fini()) return;
      const { n, source, images, refs, precedent } = demande;
      this.brouillon = n;
      const arret = new AbortController();
      this.arretMagi = arret;
      const avant = AbortSignal.any([tour.annulation, fin.signal]);
      const annuler = () => arret.abort();
      avant.addEventListener('abort', annuler);
      const envoye = () => avant.removeEventListener('abort', annuler);
      try {
        const { texte, suiteBrouillons } = await ecrirePrompt(pkg, n, refs, images, arret.signal, precedent, { writing, envoye });
        await tour.serialiser(async () => {
          if (this.stopFlag || this.pkg !== pkg || this.state.magi?.[n] || this.manqueReference(n) || source !== this.sourceMagi(n)) {
            fin.abort();
            return;
          }
          await this.enregistrerMagi(pkg.id, n, { texte, source });
        });
        if (suiteBrouillons !== true) fin.abort();
      } finally {
        envoye();
        this.arretMagi = undefined;
        this.brouillon = undefined;
      }
    }
  }
  async lane(list: Job[], writing?: WritingTask['writing']) {
    const { queue, pending } = jobOrder(list, this.ready);
    const prix = queue.every((j) => j.kind === 'video') ? this.lancement?.prix : undefined;
    if (prix) {
      if (pending.size || queue.some((j) => !montantValide(prix.moteur, montants(prix)[j.id]) || !this.magiAJour(j.n ?? 0)))
        throw new Error('Vérifie les consignes vidéo et confirme le prix de chaque vidéo.');
    }
    if (prix?.decors) {
      const possibles = await this.decorsDuLot(queue);
      if (
        prix.moteur !== 'wan' ||
        Object.entries(prix.decors).some(([id, accord]) => !possibles.some((c) => c.id === id && c.accord === accord))
      )
        throw new Error('Le raccord a changé. Vérifie le décor et confirme à nouveau le prix.');
    }
    const parent = (j: Job) => (prix?.decors?.[j.id] ? undefined : this.raccordVideo(j));
    const images = this.lancement?.deuxImages && queue.every((j) => j.kind === 'image');
    if (images && pending.size) throw new Error('Des images dépendent les unes des autres. Ajoute une image avant de relancer.');
    const limite = images ? 2 : limiteVideos(prix);
    if (limite !== 1) {
      let places: Places<Job>;
      if (limite === 4) {
        if (!prix || Object.keys(montants(prix)).length !== queue.length || this.maxVideos(prix.moteur, queue, prix.decors) < 4)
          throw new Error('Le lot a changé. Vérifie les scènes et confirme à nouveau le prix.');
        // Un résultat ou une remise ne doit jamais relever le plafond en cours de lot.
        const minimum = prixMinimum(prix);
        places = { quatrieme: (j) => montants(prix)[j.id] === minimum };
      } else places = limite;
      const disponibles = (j: Job) => {
        // Une image venue d’un autre film, comme l’affiche de la série, n’est pas produite ici : `readyState` vérifie sa présence.
        if (images) return j.refs.every((ref) => !this.producer(ref) || (this.ready[ref] && !this.state.stale?.[ref]));
        const source = parent(j);
        return source == null || !!this.ready[`video:${source}`];
      };
      const fin = new AbortController();
      if (writing) this.avantBrouillon = fin;
      let redaction = Promise.resolve();
      try {
        await mediasEnParallele(
          places,
          images ? prioriserImages(queue, !!writing) : prioriserWan(queue, parent),
          disponibles,
          () => this.stopFlag || this.pausing,
          async (j, tour) => {
            const r = await this.readyState(j);
            if (!r.ok) throw new Error(r.blocked);
            if (this.stopFlag || this.pausing || tour.annulation.aborted) return false;
            const ok = await this.runJob(j, tour);
            // Ne pas attendre le rédacteur ici : la réception de l'image tient encore le verrou.
            if (ok && writing && !fin.signal.aborted)
              redaction = redaction
                .then(() => this.rediger(tour, writing, fin))
                .catch(() => {
                  fin.abort();
                  this.logFilm('Écriture suspendue. Vérifie ton quota Claude avant de reprendre les consignes vidéo.');
                });
            return ok;
          },
        );
      } finally {
        fin.abort();
        await redaction;
        this.avantBrouillon = undefined;
      }
      return;
    }
    for (const j of queue) {
      if (this.stopFlag || this.pausing) return;
      const r = await this.readyState(j);
      if (this.stopFlag || this.pausing) return;
      if (r.ok) {
        const success = await this.runJob(j);
        // Un refus de compte ou une génération incertaine concerne toute la file vidéo.
        if (this.awaitingResult(j) || (j.kind === 'video' && !success)) return;
      } else this.state.jobs[j.id] = { ...this.fichierRecu(j), st: 'blocked', err: r.blocked };
    }
    for (const j of pending.values()) {
      this.state.jobs[j.id] = {
        st: 'blocked',
        err: 'Des scènes dépendent les unes des autres. Ajoute une image à la main pour débloquer la suite.',
      };
    }
    await this.saveState();
  }
  /** Quatre lots, chacun avec son bouton : 1 planches, 2 images des scènes, 4 miniature (Codex), puis 3 vidéos (Grok).
   * La miniature a son propre lot : le créateur juge ses images avant de la demander. */
  readonly steps: Record<number, { name: string; f: (j: Job) => boolean }> = {
    1: { name: 'les planches', f: (j) => j.group === 'char' },
    2: { name: 'les images des scènes', f: (j) => j.lane === 'gpt' && j.group === 'scene' },
    3: { name: 'les vidéos', f: (j) => j.lane === 'grok' },
    4: { name: 'la miniature', f: (j) => j.group === 'mini' },
  };
  stepDone = (n: number) => this.jobs.filter(this.steps[n].f).every((j) => this.ready[j.out]);
  hasStep = (n: number) => this.jobs.some(this.steps[n].f);
  /** Planches et images des scènes reçues : on peut les regarder, puis passer à la miniature. */
  get scenesReady() {
    return (
      this.stepDone(1) && this.stepDone(2) && !this.jobs.some((j) => j.kind === 'image' && j.group !== 'mini' && this.awaitingResult(j))
    );
  }
  get imagesReady() {
    return this.scenesReady && this.stepDone(4) && !this.jobs.some((j) => j.group === 'mini' && this.awaitingResult(j));
  }
  /** Les images des scènes sont là, la miniature reste à créer ou à choisir. */
  get miniatureAFaire() {
    return this.scenesReady && (!this.imagesReady || this.propositions.length > 0);
  }
  async approveImages() {
    return this.exclusive(async () => {
      if (!this.pkg || !this.imagesReady) return;
      if (this.propositions.length) return reportIssue('Choisis d’abord ta miniature dans Visuels, onglet Miniature.', this.pkg.id);
      const next = $state.snapshot(this.state);
      next.imagesApproved = true;
      await put('state', this.pkg.id, next);
      this.state = next;
      toast('Images validées. Tu peux lancer les vidéos.');
    });
  }
  /** Même ordre pour le bouton de l’étape, une carte et la relance d’une demande. */
  blockedReason(step: number, retry?: string) {
    const waiting = this.jobs.find((j) => j.id !== retry && this.awaitingResult(j));
    if (waiting) return `Récupère d’abord le résultat de « ${waiting.label} ».`;
    if (step > 1 && !this.stepDone(1)) return 'Termine d’abord les planches.';
    if (step === 3) {
      if (!this.imagesReady)
        return this.scenesReady ? 'Crée d’abord ta miniature dans Visuels, onglet Miniature.' : 'Termine d’abord les images du film.';
      if (this.propositions.length) return 'Choisis d’abord ta miniature dans Visuels, onglet Miniature.';
      if (!this.state.imagesApproved) return 'Valide d’abord les images, à l’étape Visuels.';
    }
  }
  // Une vidéo exige toutes les planches, les images de départ et la miniature.
  missingImages(j: Job) {
    if (j.group === 'char') return [];
    return this.jobs.filter(
      (other) => !this.ready[other.out] && (other.group === 'char' || (j.kind === 'video' && other.kind === 'image')),
    );
  }
  blockedJob(j: Job) {
    const raison = this.blockedReason(j.kind === 'video' ? 3 : j.group === 'char' ? 1 : j.group === 'mini' ? 4 : 2, j.id);
    if (raison || j.kind === 'image' || !estPayant(this.prochainMoteur) || this.magiAJour(j.n ?? 0)) return raison;
    // Le bouton du haut ne prépare que les vidéos manquantes : une scène déjà tournée se réécrit depuis sa fiche.
    if (this.ready[j.out])
      return `Dans la fiche de la scène, ouvre « Consigne vidéo » et clique sur « ${this.state.magi?.[j.n ?? 0] ? 'Réécrire' : 'Écrire la consigne'} ». Le bouton « Refaire » s’affichera ensuite.`;
    return 'Prépare la vidéo avec le bouton en haut, ou écris sa consigne ci-dessous.';
  }
  report(e: unknown) {
    const text = `Opération interrompue (${errText(e)}). Vérifie les fichiers et réessaie.`;
    this.operationError = text;
    this.logFilm(text, true);
    toast(text);
  }
  private deliveryError = '';
  operationError = $state('');
  private async markCopyMissing(missing: boolean) {
    if (missing === !!this.state.copyMissing) return;
    if (missing) this.state.copyMissing = true;
    else delete this.state.copyMissing;
    // La vidéo est déjà enregistrée. Un refus de cette écriture ne doit pas la faire régénérer.
    await this.saveState().catch((e) => this.report(e));
  }
  private travaux = $state<Record<string, TravailProduction>>({});
  private aRelire = new Set<string>();
  /** Film dont la relecture a échoué : l’état affiché est périmé et ne doit rien enregistrer. */
  private perime = '';
  private relecture?: Promise<unknown>;
  statutTravail(cle: string) {
    if (!cle.startsWith('pkg:')) return;
    const t = this.travaux[cle.slice(4)];
    if (t) return { attente: 'En attente', actif: 'En production', pause: 'Pause demandée', arret: 'Arrêt en cours', termine: '' }[t.etat];
  }
  private synchroniser() {
    if (!window.studio?.travaux) return;
    const suivi = this.pkg && this.travaux[this.pkg.id];
    this.running = !!suivi;
    this.pausing = suivi?.etat === 'pause' || suivi?.etat === 'arret';
    const { gpt, autreImage, grok, autresVideos = [] } = suivi?.progres ?? {};
    const progress: Record<string, MediaProgress> = {};
    if (gpt) progress[gpt.id] = gpt;
    if (autreImage) progress[autreImage.id] = autreImage;
    if (grok) progress[grok.id] = grok;
    for (const video of autresVideos) progress[video.id] = video;
    this.brouillon = suivi?.progres?.brouillon;
    this.progress = progress;
  }
  private relire() {
    if (this.occupied || !this.aRelire.size) return;
    const actif = this.pkg?.id;
    const recharger = actif && this.aRelire.has(actif);
    const changements = [...this.aRelire];
    this.aRelire.clear();
    // Une ouverture de B pendant la fin de A a priorité. Ne recharger que le film encore affiché.
    if (recharger) {
      // Sans passer par `exclusive`, qui attendrait la fin de cette même relecture.
      const lecture = this.tenir(() => this.recharger(actif)).finally(() => {
        // Une seconde relecture a pu partir à la fin de celle-ci.
        if (this.relecture === lecture) this.relecture = undefined;
      });
      this.relecture = lecture;
    }
    void loadProjects(changements).catch((e) => this.report(e));
  }
  private async recharger(id: string) {
    try {
      await this.loadPackage(id);
    } catch (e) {
      // Sans ceci, la production finie resterait « en cours ». La prochaine action relit d’abord le film.
      this.perime = id;
      this.synchroniser();
      throw e;
    }
  }
  suivre() {
    const t = window.studio?.travaux;
    if (!t) return;
    let ferme = false;
    const retirerMp4 = suivreMp4();
    const recus = new Set<string>();
    const appliquer = (s: TravailProduction) => {
      const cle = s.projet;
      if (s.etat === 'termine') {
        delete this.travaux[cle];
        delete this.lots[cle];
        const titre = projects.list.find((p) => p.key === 'pkg:' + cle)?.title;
        const message = s.message || 'Production terminée.';
        log(message, s.erreur, cle, true);
        toast(titre ? titre + ' · ' + message : message);
        this.aRelire.add(cle);
        this.relire();
      } else {
        const recu = s.progres?.recu;
        const nouveau = recu && recu !== this.travaux[cle]?.progres?.recu;
        this.travaux[cle] = s;
        // L’atelier signale la transaction terminée. Les simples changements de phase
        // ne doivent ni recharger les vignettes ni doubler les lignes du journal.
        if (nouveau) {
          const job = cle === this.pkg?.id && this.jobs.find((j) => j.id === recu);
          if (job) log(job.label + ' · Fichier reçu', false, cle);
          this.aRelire.add(cle);
          this.relire();
        }
        if (cle === this.pkg?.id) this.synchroniser();
      }
    };
    const retirer = t.ecouter((s) => {
      recus.add(s.projet);
      appliquer(s);
    });
    void t
      .liste()
      .then((liste) => {
        if (!ferme) for (const s of liste) if (!recus.has(s.projet)) appliquer(s);
        recus.clear();
      })
      .catch((e) => this.report(e));
    return () => {
      ferme = true;
      retirer();
      retirerMp4?.();
    };
  }
  private lots = $state<Record<string, { ids: string[]; since: number; prix?: string; deuxImages?: boolean }>>({});
  get lot() {
    return this.running && this.pkg ? this.lots[this.pkg.id] : undefined;
  }
  private async confier(action: ActionProduction, prix?: PrixConfirmes) {
    const t = window.studio?.travaux,
      projet = this.pkg?.id;
    if (!t || !projet) return;
    await flushSettings();
    await attendreEcritures();
    const revision = await t.revision(projet);
    const ids =
      'etape' in action ? jobOrder(this.jobs.filter(this.steps[action.etape].f), this.ready).queue.map((j) => j.id) : [action.tache];
    await t.lancer({ projet, revision, action, ...(prix && { prix }) });
    const total =
      prix &&
      prixAffiche(
        prix.moteur,
        Object.values(montants(prix)).reduce((t, p) => t + p, 0),
      );
    this.lots[projet] = { ids, since: Date.now(), prix: total, deuxImages: 'etape' in action && action.deuxImages };
    this.logFilm('Production confiée à ClipClap.');
  }
  occupied = false;
  /** Rien d’autre en cours. Une relecture lancée par l’app est attendue : elle dure peu et personne ne l’a demandée. */
  async libre() {
    while (this.relecture) await this.relecture;
    return !this.occupied;
  }
  /**
   * Une seule action à la fois. Elle attend une relecture de l’app, jamais une autre action de l’utilisateur :
   * un double clic mis en file paierait deux générations. `duFilm: false` : l’action ne porte pas sur le film ouvert.
   */
  private async exclusive<T>(action: () => Promise<T>, { duFilm = true } = {}) {
    const projet = this.pkg?.id;
    if (this.relecture) await this.libre();
    if (duFilm && this.pkg?.id !== projet) {
      reportIssue('Action annulée : un autre film s’est ouvert entre-temps. Rouvre le premier pour recommencer.', projet);
      return;
    }
    return this.tenir(async () => {
      if (duFilm && projet && this.perime === projet) await this.recharger(projet);
      return action();
    });
  }
  private async tenir<T>(action: () => Promise<T>) {
    if (this.occupied) {
      reportIssue("Attends la fin de l'opération en cours avant de continuer.", this.pkg?.id);
      return;
    }
    this.deliveryError = '';
    this.operationError = '';
    this.occupied = true;
    try {
      return await action();
    } catch (e) {
      this.report(e);
    } finally {
      if (this.deliveryError) toast(this.deliveryError);
      this.occupied = false;
      this.relire();
    }
  }
  async runStep(n: number, prix?: PrixConfirmes, deuxImages = false, anticiper = false) {
    return this.exclusive(async () => {
      if (this.running || !this.steps[n]) return;
      const reason = this.blockedReason(n);
      if (reason) return reportIssue(reason, this.pkg?.id);
      if (n === 3) {
        const taches = this.jobs.filter((j) => this.steps[3].f(j) && !this.ready[j.out]);
        if (!window.atelier && this.promptsManquants.length)
          return reportIssue('Écris d’abord les consignes vidéo manquantes.', this.pkg?.id);
        if (
          this.demanderPrix(videoBatchLabel(taches.length, this.jobs.filter(this.steps[3].f).length), taches, prix, (p) =>
            this.runStep(3, p),
          )
        )
          return;
      }
      const duo = deuxImages === true && !prix && n !== 3;
      const step = this.steps[n];
      const list = this.jobs.filter(step.f);
      const avecClaude =
        duo && n === 2 && anticiper === true && this.peutAnticiper && imagesIndependantes(list.filter((j) => !this.ready[j.out]));
      if (window.studio?.travaux && (n === 1 || n === 2 || n === 3 || n === 4))
        return this.confier({ etape: n, ...(duo && { deuxImages: true }), ...(avecClaude && { anticiper: true }) }, prix);
      const writing = avecClaude ? writingTask('packageWriter').writing : undefined;
      if (n === 3) await this.dirReady();
      this.running = true;
      this.lancement = { prix, deuxImages: duo };
      this.stopFlag = false;
      this.pausing = false;
      for (const j of list) if (['err', 'blocked', 'run'].includes(this.st(j).st || '')) this.state.jobs[j.id] = this.fichierRecu(j);
      // La miniature passe avant les vidéos : l’appeler « Étape 4 » ferait croire l’inverse.
      const etape = n === 4 ? 'Miniature' : `Étape ${n}`;
      this.logFilm(`${etape} : ClipClap génère ${step.name}`);
      try {
        await this.saveState();
        await this.lane(list, writing);
        const paused = this.pausing;
        await this.refresh();
        const pending = list.find((j) => this.awaitingResult(j));
        if (pending && !this.stopFlag) {
          const message = `${pending.label} · Récupère le résultat avant de continuer.`;
          this.logFilm(message);
          notify(`${this.pkg?.title || 'Film'} · ${message}`);
          toast(message);
          return;
        }
        const restantes = list.filter((j) => !this.ready[j.out]);
        const left = restantes.length;
        const reste = bilanEtape(restantes.map((j) => ({ label: j.label, kind: j.kind, echec: this.st(j).st === 'err' })));
        if (left && this.lancement.quotaBloque && !this.stopFlag) {
          return reportIssue(
            'Quota ChatGPT épuisé ou impossible à vérifier. Les images reçues sont conservées. Vérifie ton compte avant de reprendre.',
            this.pkg?.id,
          );
        }
        const halted = this.stopFlag
          ? 'Arrêté'
          : paused && left
            ? 'Production arrêtée. Relance-la pour terminer les tâches restantes.'
            : '';
        this.logFilm(halted || (left ? `${etape} interrompue. ${reste}` : `${etape} terminée`));
        if (!halted)
          notify(
            `${this.pkg?.title || 'Film'} : ${
              left ? reste : n === 3 ? 'vidéos prêtes, tu peux préparer le montage' : `${etape.toLowerCase()} terminée, vérifie le résultat`
            }`,
          );
        toast(
          halted
            ? halted
            : left
              ? reste
              : n === 3
                ? 'Vidéos prêtes ! Tu peux préparer le montage.'
                : "Vérifie le résultat, puis passe à l'étape suivante.",
        );
      } finally {
        this.running = false;
        this.lancement = undefined;
        this.pausing = false;
      }
    });
  }
  async runOne(id: string, prix?: PrixConfirmes) {
    return this.exclusive(async () => {
      const j = this.jobs.find((x) => x.id === id);
      if (!j || this.running) return;
      const reason = this.blockedJob(j);
      if (reason) return reportIssue(reason, this.pkg?.id);
      if (j.kind === 'video' && this.demanderPrix(j.label, [j], prix, (p) => this.runOne(id, p))) return;
      if (window.studio?.travaux) return this.confier({ tache: id, recuperer: false }, prix);
      if (j.kind === 'video') await this.dirReady();
      this.lancement = { prix };
      const r = await this.readyState(j);
      if (!r.ok) {
        this.lancement = undefined;
        reportIssue(r.blocked || 'Ajoute les images manquantes.', this.pkg?.id);
        return;
      }
      this.running = true;
      this.stopFlag = false;
      try {
        const ok = await this.runJob(j);
        if (!ok && !this.stopFlag) notify(`${this.pkg?.title || 'Film'} : ${j.label} à régler`);
      } finally {
        this.running = false;
        this.lancement = undefined;
        this.pausing = false;
        await this.refresh();
      }
    });
  }
  /** Une demande partie ne s’annule pas sur le site. */
  pauseAfter() {
    if (!this.running || this.pausing) return;
    if (window.studio?.travaux && this.pkg) return window.studio.travaux.arreter(this.pkg.id, false).catch((e) => this.report(e));
    this.pausing = true;
    this.avantBrouillon?.abort();
    this.preparation?.abort();
    this.logFilm('Arrêt demandé après les tâches en cours');
  }
  async stopAll() {
    if (window.studio?.travaux && this.pkg) return window.studio.travaux.arreter(this.pkg.id, true).catch((e) => this.report(e));
    this.stopFlag = true;
    this.avantBrouillon?.abort();
    this.arretMagi?.abort();
    for (const requete of this.requetes) requete.abort();
    this.logFilm('Arrêt demandé');
    toast('Arrêt en cours…');
  }
  async copySheets(source: string, accord = false) {
    return this.exclusive(async () => {
      if (!this.pkg || !source || source === this.pkg.id) return;
      const copies: { job: Job; blob: Blob }[] = [];
      for (const j of this.jobs) {
        if (j.group !== 'char' || this.ready[j.out]) continue;
        const key = source === 'legacy' ? j.out : `${source}:${j.out}`;
        const blob = await get<Blob>('media', key);
        if (blob) copies.push({ job: j, blob });
      }
      if (!copies.length) return reportIssue('Aucune planche manquante de même nom. Choisis un autre film.', this.pkg?.id);
      const taches = copies.map(({ job }) => job);
      if (taches.some((j) => this.retenuPar(j))) return;
      if (!accord && this.suites(taches)) {
        this.aRemplacer = { taches, lancer: () => this.copySheets(source, true) };
        return;
      }
      for (const { job, blob } of copies) await this.storeMedia(job, blob, true);
      toast(`Planches copiées : ${copies.length}. Vérifie les personnages avant de continuer.`);
    });
  }
  async replaceMedia(k: string, f: File | Blob | undefined) {
    return this.exclusive(async () => {
      if (!f) return;
      const j = this.producer(k);
      if (!j || this.retenuPar(j)) return;
      await this.storeMedia(j, f, true);
      toast('Fichier ajouté');
      this.logFilm(`Fichier ajouté à la main : ${j.label}`);
      return true;
    });
  }

  /** Fichier ou planches dont l’ajout retire d’autres médias du film : l’ajout attend l’accord du créateur. */
  aRemplacer = $state<{ taches: Job[]; lancer: () => unknown }>();
  /** Ce que remplacer ce média retire du film. Rien tant que rien n’en dépend. */
  suites = (taches: Job | Job[]) =>
    suites(
      [taches].flat().map((j) => j.out),
      this.jobs,
      this.ready,
      prixEnviron,
    );
  /** Ajouter un fichier à la main. Un remplacement qui retire d’autres médias se confirme d’abord. */
  proposerFichier(job: Job, fichier: File | Blob) {
    const lancer = () => this.replaceMedia(job.out, fichier);
    if (this.running || !this.retire(job) || !this.suites(job)) return lancer();
    if (!this.retenuPar(job)) this.aRemplacer = { taches: [job], lancer };
  }

  /* ---------- export montage ---------- */
  readonly dialogues = new Dialogues();
  async setTiming(n: number, choice: Timing[] | undefined | Listen) {
    return this.exclusive(() => this.timeScene(n, choice));
  }
  private calerSur(scene: Scene, ecoute: Recognition, accepte: boolean) {
    const phrases = splitCues(subtitleCues([{ ...scene, timing: undefined }])).map((c) => c.text);
    const plans = this.plansParles(scene.n);
    // Les repères de Whisper sont ronds : ils ne servent seuls que si le son ne sépare pas les voix.
    const cale = calerVoix(phrases, ecoute, scene.dur, plans);
    if (cale) return cale;
    const entendu = alignSpeech(phrases, ecoute, scene.dur);
    const pauses = acousticTiming(phrases, ecoute, scene.dur, accepte, plans);
    return entendu && !entendu.approximate && (phrases.length > 1 || !pauses)
      ? entendu
      : (pauses ?? alignSpeech(repliques(scene.vid), ecoute, scene.dur) ?? entendu);
  }
  /** Temps qu’un calage donnerait, d’après une voix déjà écoutée. N’enregistre rien, et laisse des temps déjà réglés. */
  calagePropose(n: number) {
    const scene = this.prises.find((s) => s.n === n);
    const ecoute = this.dialogues.results[this.urls[`video:${n}`]];
    if (!scene || scene.timing || !ecoute?.speech || ecoute.expected !== repliques(scene.vid).join(' ')) return;
    const temps = this.calerSur(scene, ecoute.speech, !!ecoute.accepted);
    return temps && { ...temps, ecart: ecartCalage(splitCues(subtitleCues([scene])), temps.times) };
  }
  private async timeScene(n: number, choice: Timing[] | undefined | Listen) {
    const scene = this.prises.find((s) => s.n === n);
    const key = `video:${n}`;
    if (!this.pkg || !scene || !this.ready[key]) return;
    const lines = repliques(scene.vid);
    let timing: Timing[] | undefined;
    let approximate = false;
    if (choice && !Array.isArray(choice)) {
      const cached = this.dialogues.results[this.urls[key]];
      const review = cached?.expected === lines.join(' ') ? cached : undefined;
      let result = review?.speech;
      if (!result) {
        const blob = await this.media(key);
        if (!blob) return;
        result = await recognize(blob, choice.progress, { signal: choice.signal, timestamps: true });
      }
      choice.signal.throwIfAborted();
      const match = this.calerSur(scene, result, !!review?.accepted);
      if (!match)
        return 'Repères de voix insuffisants. Même si les mots correspondent, il faut des pauses nettes. Temps conservés, ajuste-les ci-dessous.';
      timing = match.times;
      approximate = match.approximate;
    } else timing = choice;
    if (timing && !fits(timing, subtitleLines(scene.vid, timing.length).length, scene.dur))
      return 'Vérifie l’ordre des temps. Laisse au moins un dixième de seconde par réplique, sans chevauchement.';
    const next = $state.snapshot(this.state);
    next.timings ??= {};
    if (timing) next.timings[key] = timing;
    else delete next.timings[key];
    delete next.exported;
    delete next.exportFolder;
    delete next.script;
    await put('state', this.pkg.id, next);
    this.state = next;
    return approximate
      ? 'Calage approché. Réécoute la scène et ajuste les temps si besoin.'
      : 'Temps enregistrés. Vérifie le résultat dans l’aperçu.';
  }
  get mix(): Mix {
    const mix = { ...defaultMix, ...this.state.mix };
    return { ...mix, font: tailleRetenue(mix.font) };
  }
  /** Position des sous-titres d’une seule scène. Sans `marge`, elle suit de nouveau le film. */
  async setPosition(n: number, marge?: number) {
    const { [n]: _, ...autres } = this.mix.positions ?? {};
    // Placer le texte d’une scène ne fait pas de ce film le modèle de style des suivants.
    return this.setMix({ ...this.mix, positions: marge ? { ...autres, [n]: marge } : autres }, false);
  }
  async setMix(value: Mix, modele = true) {
    return this.exclusive(async () => {
      if (!this.pkg) return;
      const next = $state.snapshot(this.state);
      next.mix = checkedMix(value);
      if (modele) next.mixAt = Date.now();
      delete next.exported;
      delete next.exportFolder;
      delete next.script;
      await put('state', this.pkg.id, next);
      // Seuls ces champs changent : remplacer tout l’état effacerait les temps en cours de saisie dans la fiche de la scène.
      this.state.mix = next.mix;
      this.state.mixAt = next.mixAt;
      delete this.state.exported;
      delete this.state.exportFolder;
      delete this.state.script;
      toast('Réglages enregistrés. Ils seront appliqués au prochain MP4.');
      return true;
    });
  }
  /** Vidéo d’une scène et sa durée réelle, quand le fichier la donne. */
  private async mesurer(n: number) {
    const j = this.producer(`video:${n}`);
    const blob = j && (await this.media(j.out));
    if (!j || !blob) throw new Error(`Ajoute la vidéo de la scène ${n}`);
    return { j, blob, seconds: await validateMedia(blob, 'video') };
  }
  /** Anciens films : sans durée mesurée, une vidéo plus courte que prévu décale tous les sous-titres suivants. */
  private async mesurerManquantes() {
    const mesures: Record<string, number> = {};
    for (const { n } of this.pkg?.scenes ?? []) {
      const key = `video:${n}`;
      if (!this.ready[key] || this.state.clipSeconds?.[key]) continue;
      // Une vidéo illisible garde sa durée prévue : c’est le montage qui dira si elle bloque.
      const seconds = await this.mesurer(n).then(
        (m) => m.seconds,
        () => undefined,
      );
      if (seconds) mesures[key] = seconds;
    }
    if (!this.pkg || !Object.keys(mesures).length) return;
    const next = $state.snapshot(this.state);
    next.clipSeconds = { ...next.clipSeconds, ...mesures };
    await put('state', this.pkg.id, next);
    this.state = next;
  }
  async creerFilm() {
    return this.exclusive(async () => {
      if (!this.pkg) return;
      const { dir, folder, root } = this.destination();
      if (dir && !(await this.dirReady())) throw new Error('Choisis à nouveau le dossier de sortie dans Réglages.');
      // Avant le lancement : le montage refuse un film modifié pendant le rendu.
      await this.mesurerManquantes();
      await this.preparerSousTitres();
      const mix = checkedMix(this.mix);
      const timeline = this.timeline;
      try {
        await window.studio.montage.lancer({
          projet: this.pkg.id,
          scenes: this.pkg.scenes.map((s) => s.n),
          coupes: timeline.map((s) => s.coupe),
          srt: buildSrt(timeline),
          ass: this.fichierAss(timeline, mix),
          dossier: dir?.id,
          repertoire: dir ? folder : root + '/' + folder,
        });
      } catch (e) {
        throw cause(e);
      }
    });
  }

  async exportMontage() {
    return this.exclusive(async () => {
      if (!this.pkg) return;
      this.running = true;
      this.montageError = '';
      this.progress.montage = { id: 'montage', title: 'Préparation du montage', stage: 'Accès au dossier du film', since: Date.now() };
      const live = this.progress.montage;
      const show = (stage: string) => {
        live.stage = stage;
        this.logFilm(`Montage · ${stage}`);
      };
      try {
        const target = this.destination();
        if (target.dir && !(await this.dirReady())) throw new Error('Choisis à nouveau le dossier de sortie dans Réglages');
        const clips = [];
        const clipSeconds: Record<string, number> = {};
        for (const [index, scene] of this.pkg.scenes.entries()) {
          show(`Vérification de la vidéo ${index + 1} sur ${this.pkg.scenes.length} · Scène ${scene.n}`);
          const { j, blob, seconds } = await this.mesurer(scene.n);
          if (seconds) clipSeconds[j.out] = seconds;
          clips.push({ name: this.filename(j, blob), blob });
        }
        show('Préparation des sous-titres et des scripts Mac et Windows');
        await this.preparerSousTitres();
        const timeline = this.timedScenes(clipSeconds);
        const srt = buildSrt(timeline);
        const mix = checkedMix(this.mix);
        const ass = this.fichierAss(timeline, mix);
        show('Mesure du niveau des voix');
        // Les scripts servent aussi quand les outils du Studio manquent : sans mesure, le son des prises reste tel quel.
        const gains = await Promise.resolve(
          window.studio.montage?.gains(
            this.pkg.id,
            this.pkg.scenes.map((s) => s.n),
          ),
        ).catch(() => undefined);
        if (!gains) this.logFilm('Niveau des voix non mesuré · Les scripts gardent le son des prises tel quel.');
        const { SH, BAT } = montage(
          clips.map((c) => c.name),
          !!srt.trim(),
          mix,
          gains,
          timeline.map((s) => s.coupe),
        );
        let file = 0;
        const write = (name: string, blob: Blob) => {
          show(`Copie du fichier ${++file} sur ${clips.length + 3 + Number(!!ass) * 2} · ${name}`);
          return this.writeOut(name, blob, target);
        };
        for (const clip of clips) await write(clip.name, clip.blob);
        const dl = (text: string, name: string) => write(name, new Blob([text], { type: 'application/octet-stream' }));
        await dl(`\uFEFF${srt}`, 'sous-titres.srt');
        if (ass) {
          await dl(ass, 'sous-titres.ass');
          const police = await fetch(`/${POLICE.fichier}`);
          if (!police.ok) throw new Error('Police des sous-titres introuvable. Relance ClipClap.');
          await write(POLICE.fichier, await police.blob());
        }
        await dl(BAT, 'montage.bat');
        await dl(SH, 'montage.sh');
        show('Enregistrement du dossier de montage dans le projet');
        const next = $state.snapshot(this.state);
        next.clipSeconds = clipSeconds;
        // Ancien raccourci vers le script, lu par un écran retiré.
        delete next.script;
        next.exported = Date.now();
        next.exportFolder = `${target.dir?.name ?? `Téléchargements/${target.root}`}/${target.folder}`;
        await put('state', this.pkg.id, next);
        this.state = next;
        toast('Images, vidéos, sous-titres et script de montage copiés dans le dossier du film');
        this.logFilm('Montage préparé : sous-titres, montage.bat (Windows) et montage.sh (Mac)');
      } catch (error) {
        this.montageError = `${live.stage} · ${errText(error)}`;
        this.logFilm(`Préparation du montage interrompue · ${this.montageError}`, true);
        toast('Préparation interrompue. Consulte le détail dans le film ou dans Activité.');
      } finally {
        delete this.progress.montage;
        this.running = false;
      }
    });
  }
  async downloadImage(id: string) {
    return this.exclusive(async () => {
      const job = this.jobs.find((j) => j.id === id && j.kind === 'image');
      if (!job || !this.ready[job.out]) return;
      if (this.outDir && !(await this.dirReady())) throw new Error('Choisis à nouveau le dossier de sortie dans Réglages');
      const blob = await this.media(job.out);
      if (!blob) throw new Error('Image manquante. Ajoute-la ou génère-la de nouveau.');
      await this.saveFile(job, blob);
      toast(`Image téléchargée dans le dossier du film · ${this.filename(job, blob)}`);
    });
  }
  backingUp = $state(false);
  /** Rend le nom du fichier `.studio` écrit, rien si la sauvegarde n’a pas eu lieu. */
  async backup() {
    return this.exclusive(async () => {
      if (!this.pkg) return;
      this.backingUp = true;
      try {
        const target = this.destination();
        if (target.dir && !(await this.dirReady())) throw new Error('Choisis à nouveau le dossier de sortie dans Réglages');
        const stored = await get<StoredPkg>('pkgs', this.pkg.id);
        if (!stored) throw new Error('Film introuvable. Rouvre le projet.');
        const files: FilmFiles & { dates: Record<string, number> } = Object.assign(new Map<string, Blob>(), {
          ...etatGarde($state.snapshot(this.state)),
          ...filmGarde(stored),
          dates: {},
        });
        for (const job of this.jobs) {
          if (!this.ready[job.out]) continue;
          const file = await this.media(job.out);
          if (!file) throw new Error(`Fichier manquant : ${job.label}`);
          files.set(job.out, file);
          const { at } = this.st(job);
          if (at) files.dates[job.out] = at;
        }
        for (const key of this.state.takes ?? []) {
          const file = await this.takeFile(key);
          if (!file) throw new Error('Prise manquante. Vérifie l’historique du film.');
          files.set(key, file);
        }
        const affiche = this.state.affiche && (await this.media('affiche'));
        if (affiche) files.set('affiche', affiche);
        const now = new Date();
        const date =
          new Intl.DateTimeFormat('sv-SE', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          })
            .format(now)
            .replaceAll(':', '-') +
          ' - ' +
          crypto.randomUUID().slice(0, 8);
        const name = 'Film - ' + safe(this.pkg.title).slice(0, 40) + ' - ' + date + '.studio';
        await this.writeOut(name, packFilm({ html: stored.html, files }), target);
        toast(`Sauvegarde créée dans le dossier du film · ${name}`);
        return name;
      } finally {
        this.backingUp = false;
      }
    });
  }

  /** Une affiche neuve à l’épisode suivant garde la couleur choisie pour la série. Sans couleur, le scénario décide seul. */
  private miniatureDeSerie(pkg: Package, affiche: string, couleur?: string): Thumbnail | undefined {
    if (!couleur) return;
    const copy = new Production();
    copy.pkg = pkg;
    copy.state.affiche = affiche;
    copy.buildJobs();
    const reglages = $state.snapshot(copy.producer('mini')?.thumbnail);
    return reglages && { ...reglages, idee: poserCouleur(reglages.idee ?? '', couleur) };
  }
  private async restore(pkg: Package, stored: StoredPkg, files: FilmFiles) {
    const copy = new Production();
    copy.pkg = pkg;
    copy.state.thumbnail = files.thumbnail;
    copy.state.affiche = files.has('affiche') ? files.affiche : undefined;
    copy.state.miniature = files.miniature;
    copy.buildJobs();
    if (files.thumbnail?.refs.some((key) => !copy.producer(key))) throw new Error('Planche de miniature inconnue dans la sauvegarde.');
    const writes: Parameters<typeof commit>[0] = [['pkgs', pkg.id, { ...stored, ...filmGarde(files) }]];
    // Le calage et le service de chaque vidéo se remettent plus bas, une fois son fichier contrôlé.
    const state: PkgState = {
      ...etatGarde(files),
      timings: undefined,
      moteurs: undefined,
      jobs: {},
      clipSeconds: {},
      affiche: copy.state.affiche,
    };
    for (const [key, file] of files) {
      if (key === 'affiche' && copy.state.affiche) {
        await validateMedia(file, 'image');
        writes.push(['media', copy.full(key), file]);
        continue;
      }
      const source = takeSource(key);
      const job = copy.producer(source ?? key);
      if (!job) throw new Error('Fichier inconnu dans cette sauvegarde. Vérifie le film.');
      const duration = await validateMedia(file, job.kind);
      if (!source && duration && state.clipSeconds) state.clipSeconds[key] = duration;
      const timing = files.timings?.[key];
      const scene = pkg.scenes.find((s) => s.n === job.n);
      if (duration && scene && timing && fits(timing, subtitleLines(scene.vid, timing.length).length, duration)) {
        state.timings ??= {};
        state.timings[key] = timing;
      }
      // L'heure d'origine garde à jour un prompt qui l'était, et périmé un prompt qui ne l'était plus.
      const at = files.dates?.[key];
      const moteur = files.moteurs?.[key];
      if (moteur) {
        state.moteurs ??= {};
        state.moteurs[key] = moteur;
      }
      if (source) {
        state.takes ??= [];
        state.takes.push(key);
      } else state.jobs[job.id] = { st: 'done', manual: job.kind === 'video' && !moteur, ...(at && { at }) };
      writes.push(['media', copy.full(key), file]);
    }
    // Aucun identifiant de conversation, demande en attente ou droit de dossier importé.
    // Les images restaurées sont à revalider avant toute nouvelle génération.
    writes.push(['state', pkg.id, state]);
    await commit(writes);
  }

  async saveAll() {
    return this.exclusive(async () => {
      if (this.running) return;
      try {
        let copied = false;
        for (const j of this.jobs) {
          const b = await this.media(j.out);
          if (!b) continue;
          if (!copied) await this.dirReady();
          await this.saveFile(j, b);
          copied = true;
        }
        if (!copied) return toast('Aucun média à copier. Ajoute ou génère une image ou une vidéo.');
      } catch (e) {
        await this.markCopyMissing(true);
        throw e;
      }
      await this.markCopyMissing(false);
      toast('Médias enregistrés dans le dossier');
    });
  }

  /* ---------- projets ---------- */
  async renameProject(key: string, name: string) {
    const title = name.trim();
    if (!title) return false;
    return this.exclusive(async () => {
      const project = projects.list.find((p) => p.key === key);
      if (project?.publie) {
        reportIssue(NOM_FIXE.film);
        return false;
      }
      await put('state', projectNameKey(key), title);
      if (project) project.title = title;
      return true;
    }, horsFilm);
  }
  /** Change le nom de la série dans chacun de ses scénarios : les épisodes suivants le reprennent. */
  async renameSerie(keys: string[], name: string) {
    const nom = name.trim();
    if (!nom) return false;
    return this.exclusive(async () => {
      const episodes = projects.list.filter((p) => keys.includes(p.key));
      if (episodes.some((p) => p.publie)) {
        reportIssue(NOM_FIXE.serie);
        return false;
      }
      return this.placer(episodes.map((p) => [p, { nom, episode: p.serie?.episode ?? 1 }]));
    }, horsFilm);
  }
  /** Range ces films dans cet ordre sous un même nom de série. Le lien est écrit dans chaque scénario. */
  async relier(keys: string[], name: string) {
    const nom = name.trim();
    if (!nom || keys.length < 2) return false;
    return this.exclusive(async () => {
      const ordre = keys.flatMap((k) => projects.list.find((p) => p.key === k) ?? []);
      if (ordre.length !== keys.length) return false;
      const serie = seriesDuStudio(projects.list).find((s) => s.episodes.some((e) => keys.includes(e.key)));
      if (serie?.episodes.some((e) => e.publie) && cleSerie(nom) !== serie.cle) {
        reportIssue(NOM_FIXE.serie);
        return false;
      }
      const numeros = numeroter(ordre, serie?.episodes);
      return this.placer(ordre.map((p, i) => [p, { nom, episode: numeros[i] }]));
    }, horsFilm);
  }
  /** Sort un film de sa série. Les autres épisodes gardent leur numéro. */
  async separer(key: string) {
    return this.exclusive(async () => {
      const film = projects.list.find((p) => p.key === key);
      if (!film || !(await this.garderOrigine(key))) return false;
      return this.placer([[film, placeSeule(film, projects.list)]]);
    }, horsFilm);
  }
  /** Le film d’origine d’une série tient par le numéro du suivant : écrire son lien avant que celui-ci s’en aille. */
  private async garderOrigine(key: string) {
    const serie = seriesDuStudio(projects.list).find((s) => s.episodes.some((e) => e.key === key));
    const origine = serie?.episodes.find((e) => !e.serie?.nom && e.key !== key);
    return !serie || !origine || this.placer([[origine, { nom: serie.nom, episode: origine.serie?.episode ?? 1 }]]);
  }
  /** À appeler sous `exclusive`. Écrit la place de chaque projet dans son scénario ou sa bible, et dans l’adaptation dont il vient. */
  private async placer(places: [Project, Place][]) {
    if (places.some(([p]) => this.statutTravail(p.key))) {
      reportIssue('Attends la fin de la production en cours sur cette série, puis réessaie.');
      return false;
    }
    const lignes: Parameters<typeof commit>[0] = [];
    const noter = async (key: string, titre: string, { nom = titre, episode = 1 }: Place) => {
      const brouillon = await get<Draft>('state', key);
      if (!brouillon?.bible) return;
      const { bible } = brouillon;
      lignes.push(['state', key, { ...brouillon, bible: { ...bible, nom, episode } }]);
      if (projects.list.find((p) => p.key === key)?.title === `${bible.nom} · Épisode ${bible.episode}`)
        lignes.push(['state', projectNameKey(key), `${nom} · Épisode ${episode}`]);
    };
    for (const [p, place] of places) {
      if (!p.key.startsWith('pkg:')) {
        await noter(p.key, p.title, place);
        continue;
      }
      const film = await get<StoredPkg>('pkgs', p.key.slice(4));
      if (!film) continue;
      // Un ancien film retrouve son adaptation par le texte exact de son scénario : noter le lien avant de le changer.
      const draftId = film.draftId ?? (await brouillonDuFilm(film))?.id;
      lignes.push(['pkgs', film.id, { ...film, ...(draftId && { draftId }), html: placerFilm(film.html, place) }]);
      // Sans cela, rouvrir l’adaptation de ce film le remettrait dans son ancienne série.
      if (draftId) await noter('draft:' + draftId, film.title, place);
    }
    await commit(lignes);
    if (this.pkg && places.some(([p]) => p.key === `pkg:${this.pkg?.id}`)) await this.loadPackage(this.pkg.id);
    await loadProjects();
    return true;
  }
  /** Note que le créateur a publié ce film sur TikTok, ou revient en arrière. */
  async marquerPublie(key: string, publie: boolean) {
    const id = key.slice(4);
    if (!key.startsWith('pkg:')) return false;
    return this.exclusive(async () => {
      // Le moteur refuse un état qui change pendant qu’il produit ou qu’il monte ce film.
      if (this.statutTravail(key) || (await window.studio?.montage?.etat(id))?.etape) {
        reportIssue('Attends la fin de la tâche en cours sur ce film, puis réessaie.', id);
        return false;
      }
      const { publie: _, ...etat } = (await get<PkgState>('state', id)) ?? { jobs: {} };
      const date = publie ? Date.now() : undefined;
      await put('state', id, { ...etat, ...(date && { publie: date }) });
      if (this.pkg?.id === id) this.state.publie = date;
      const project = projects.list.find((p) => p.key === key);
      if (project) project.publie = date;
      return true;
    }, horsFilm);
  }
  /** Ouvre le dossier du film. La coquille le retrouve elle-même : la page ne lui donne aucun chemin. */
  async ouvrirDossier() {
    if (!this.pkg) return;
    try {
      if (!(await window.studio.dossier.montrer(this.pkg.id)))
        toast('Ce film n’a pas encore de dossier. Il se crée avec la première image ou vidéo enregistrée.');
    } catch (e) {
      reportIssue(cause(e).message, this.pkg?.id);
    }
  }
  async removeProject(key: string) {
    return this.exclusive(async () => {
      if (!(await this.garderOrigine(key))) return false;
      await deleteProject(key);
      if (key === `pkg:${this.pkg?.id}`) await this.loadPackage(null);
      projects.list = projects.list.filter((p) => p.key !== key);
      return true;
    }, horsFilm);
  }
  async open(id: string | null) {
    return this.exclusive(() => this.loadPackage(id), horsFilm);
  }
  private get planches() {
    return this.jobs.filter((j) => j.group === 'char' && this.ready[j.out]).map((j) => j.out);
  }
  /** Adresse de l'image qui représente le film ouvert */
  get vignette() {
    const out = imageDuFilm(this.ready.mini, this.planches);
    return (out && this.urls[out]) || null;
  }
  currentStatus() {
    if (this.progress.montage) return 'Préparation…';
    if (this.montageError) return 'À régler · Préparation du montage interrompue';
    return projectStatus({
      videos: this.pkg?.scenes.length ?? 0,
      ready: this.jobs.filter((j) => j.kind === 'video' && this.ready[j.out]).length,
      problems: this.jobs.filter((j) => {
        const state = this.st(j);
        return (state.st === 'err' && state.pendingResult) || (!this.ready[j.out] && (state.st === 'err' || state.st === 'blocked'));
      }).length,
      exported: !!this.state.exported,
      film: !!this.pkg?.id && projects.mp4.has(this.pkg.id),
    });
  }
  private async loadPackage(id: string | null) {
    const next = new Production();
    if (id) {
      const p = await get<StoredPkg>('pkgs', id);
      if (!p) throw new Error('Film introuvable. Redémarre ClipClap.');
      const pkg = parsePackage(p.html);
      pkg.id = id;
      const state = (await get<PkgState>('state', id)) ?? { jobs: {} };
      state.jobs ??= {};
      // HappyWan a été retiré : l'ancien choix de moteur ne doit ni bloquer les vidéos ni être réenregistré.
      delete (state as { videoProvider?: unknown }).videoProvider;
      // La musique s’ajoute dans TikTok. Le fichier d’un ancien film reste enregistré jusqu’à la suppression du film.
      delete (state as { musicTitle?: unknown }).musicTitle;
      next.musiqueRadar = p.musiqueRadar;
      next.pkg = pkg;
      next.state = state;
      next.buildJobs();
      // Les anciennes empreintes ne notaient pas les plans précédents. Les figer à l'ouverture,
      // sans remettre en commande un film existant ni réhabiliter un ancien raccord.
      for (const { n } of pkg.scenes) {
        const prompt = state.magi?.[n];
        if (!prompt) continue;
        const plans = plansPrecedents(next.precedentMagi(n));
        try {
          const valeurs = JSON.parse(prompt.source);
          if (Array.isArray(valeurs) && valeurs.length === 3) prompt.source = JSON.stringify([...valeurs, plans]);
        } catch {
          /* Une empreinte illisible reste périmée. */
        }
      }
      // Avant `moteurs`, l'origine tenait dans la tâche : une relance l'effaçait, une vidéo Grok n'était pas notée.
      for (const j of next.jobs) {
        const job = state.jobs[j.id];
        if (j.kind !== 'video' || job?.st !== 'done' || job.manual) continue;
        state.moteurs ??= {};
        state.moteurs[j.out] ??= estHiggsfield(job.moteur) ? job.moteur : 'grok';
        delete job.moteur;
      }
      // Une tâche restée « en cours » : le studio a été fermé pendant qu'elle tournait. Si la demande était partie,
      // le site l'a peut-être terminée : on le dit, au lieu de la remettre « à faire » et de la commander deux fois.
      if (!this.travaux[id])
        for (const k in state.jobs) {
          const job = state.jobs[k];
          if (job.st !== 'run' && !job.pendingResult) continue;
          const j = next.jobs.find((x) => x.id === k);
          // Fermer pendant un « Refaire » ne change pas non plus le fichier déjà reçu.
          const recu = { ...(job.at && { at: job.at }), ...(job.manual && { manual: true }) };
          if (!j || (!job.sent && !job.pendingResult)) {
            state.jobs[k] = recu;
            continue;
          }
          const request = job.request?.tab == null ? job.request : undefined;
          state.jobs[k] = {
            ...recu,
            st: 'err',
            sent: job.sent,
            request,
            pendingResult: true,
            code: request && job.st === 'err' ? job.code : 'panne',
            accountFailureAt: job.accountFailureAt,
            collectionFailed: job.collectionFailed,
            lastCollection: job.lastCollection,
            err: !request
              ? 'Interrompue. Impossible de récupérer cette ancienne demande. Ajoute le fichier à la main ou oublie cette demande.'
              : job.st === 'err'
                ? job.err
                : `Interrompue. Récupère le résultat avant de redemander une ${j.kind === 'image' ? 'image' : 'vidéo'}.`,
          };
        }
      try {
        await next.refresh();
      } catch (error) {
        for (const k of Object.keys(next.urls)) next.dropUrl(k);
        throw error;
      }
    }
    // La barre latérale suit le film actif en mémoire. Figer son dernier état en quittant ce film.
    const previous = projects.list.find((p) => p.key === `pkg:${this.pkg?.id}`);
    if (previous) {
      previous.status = this.currentStatus();
      previous.mini = !!this.ready.mini;
      previous.sheets = this.planches;
      previous.vignette = this.vignette?.match(/^\/media\/([a-f0-9]{64})$/)?.[1];
    }
    // Publier ensemble les tâches et leurs aperçus, une fois toutes les lectures réussies.
    for (const k of Object.keys(this.urls)) this.dropUrl(k);
    this.montageError = '';
    this.operationError = '';
    this.musiqueRadar = next.musiqueRadar;
    this.pkg = next.pkg;
    this.jobs = next.jobs;
    this.state = next.state;
    // Le moteur produit sans fenêtre. Ne pas réintroduire une ancienne erreur après vérification.
    for (const j of this.jobs) {
      const s = this.st(j);
      // Ce code vient toujours d’un compte relié, jamais d’Higgsfield : le moteur choisi depuis n’y est pour rien.
      const site = j.kind === 'image' ? 'gpt' : (s.accountFailureSite ?? (s.request?.moteur === 'seedance' ? 'seedance' : 'grok'));
      if (
        s.st === 'err' &&
        codeTache(s) === 'connexion' &&
        (this.conn[site] === 'unknown' || (s.accountFailureAt ?? 0) > (this.verifiedAt[site] ?? 0))
      )
        this.refuser(site, s.err ?? '');
    }
    this.urls = next.urls;
    this.ready = next.ready;
    this.perime = '';
    this.synchroniser();
    void this.releverCouts();
  }
  /** Réglages de départ d'un nouveau film. Un style illisible n'empêche jamais sa création. */
  private async styleDepart(): Promise<Pick<PkgState, 'mix' | 'mixAt'> | undefined> {
    try {
      let dernier: { mix: Mix; mixAt?: number; added: number } | undefined;
      const api = window.studio?.projets;
      if (typeof api?.catalogue === 'function') await attendreEcritures();
      const films = typeof api?.catalogue === 'function' ? (await api.catalogue()).films : undefined;
      const candidats = films ?? (await keys('pkgs'));
      for (const film of candidats) {
        const { mix, mixAt } = typeof film === 'string' ? ((await get<PkgState>('state', film)) ?? {}) : film;
        if (!mix) continue;
        const added = (typeof film === 'string' ? (await get<StoredPkg>('pkgs', film))?.added : film.added) ?? 0;
        // Les films réglés avant cette version n'ont pas d'heure de réglage : le plus récent fait foi.
        if (!dernier || ((mixAt ?? 0) - (dernier.mixAt ?? 0) || added - dernier.added) > 0) dernier = { mix, mixAt, added };
      }
      return dernier && { mix: styleRepris(dernier.mix), mixAt: dernier.mixAt };
    } catch {
      return;
    }
  }
  /** Importe un scénario (HTML ou Markdown). Renvoie son id, ou null s'il n'est pas lisible. */
  async importText(input: string, origin = 'fichier', draft?: Draft, files?: FilmFiles) {
    const save = async (activate: boolean) => {
      const pv = previewPackage(input);
      if (!pv.ok) {
        reportIssue(pv.error);
        return null;
      }
      const { src, pkg: p } = pv;
      // Le titre du lecteur reste un identifiant historique. Chaque import est une version indépendante.
      p.id = `f-${crypto.randomUUID()}`;
      const stored: StoredPkg = {
        id: p.id,
        title: p.title || 'Scénario sans titre',
        html: src,
        scenes: p.scenes.map((s) => s.n),
        added: Date.now(),
        ...(draft?.pistesRadar?.musique && { musiqueRadar: draft.pistesRadar.musique }),
        ...(draft && { draftId: draft.id }),
        origin,
      };
      // Une sauvegarde garde ses propres réglages.
      const style = files ? undefined : await this.styleDepart();
      const visuels = (draft?.bible && draft.useFrames && draft.visuels) || [];
      const affiche = visuels.find((v) => v.affiche !== undefined)?.affiche;
      const thumbnail = affiche && this.miniatureDeSerie(p, affiche, couleurSerie(visuels));
      const creation: Parameters<typeof commit>[0] = [
        ['pkgs', p.id, stored],
        ...(style || affiche
          ? [
              [
                'state',
                p.id,
                { jobs: {}, ...style, ...(affiche && { affiche }), ...(thumbnail && { thumbnail }) },
              ] as (typeof creation)[number],
            ]
          : []),
      ];
      // Ni doublon au prochain essai, ni brouillon terminé sans film.
      if (files) await this.restore(p, stored, files);
      else if (draft)
        await commit([...creation, ...reprendreVisuels(p, visuels), ['state', `draft:${draft.id}`, { ...draft, phase: 'done' }]]);
      else await commit(creation);
      if (!activate) {
        const message = `« ${p.title} » est disponible dans Projets. Ouvre-le après la production en cours.`;
        log(message, false, p.id);
        toast(message);
        return p.id;
      }
      try {
        await this.loadPackage(p.id);
      } catch (error) {
        // Le package est déjà enregistré. Le soumettre de nouveau créerait un deuxième film.
        log(`« ${p.title} » enregistré mais non ouvert (${errText(error)})`, true, p.id);
        toast('Scénario enregistré. Ouvre-le dans Projets pour continuer.');
        return p.id;
      }
      toast(`Importé : ${sceneCount(p.scenes.length)}, ${p.chars.length} personnage${p.chars.length > 1 ? 's' : ''}`);
      log(`Scénario importé : ${p.title}`, false, p.id);
      return p.id;
    };
    if ((origin === 'claude' || origin === 'chatgpt') && !(await this.libre())) return save(false);
    return (await this.exclusive(() => save(true), horsFilm)) ?? null;
  }
}

export const production = new Production();

/* ---------- liste des projets : packages + vidéos en cours de création ---------- */
export interface Project {
  key: string;
  title: string;
  mini?: boolean;
  vignette?: string;
  sheets?: string[];
  /** D'où vient le projet (« Fichier importé · 92c90ff0 ») : sert à distinguer deux films de même titre */
  origin: string;
  /** Où il en est (« Production · 1 vidéo sur 3 ») : la ligne lue dans la liste */
  status: string;
  /** Coût des images et des vidéos, vide avant la première demande suivie. */
  cout?: string;
  at: number;
  /** Identifiant de la vidéo TikTok adaptée, pour que le Radar la reconnaisse. */
  tiktok?: string;
  /** Clé du brouillon dont ce film est issu. */
  brouillon?: string;
  /** Titre écrit dans le scénario, que `title` peut remplacer à l'écran. */
  scenario?: string;
  serie?: { nom?: string; episode?: number };
  publie?: number;
  /** Description préparée pour TikTok, puis durée des scènes : de quoi reconnaître sa vidéo sur le compte. */
  texte?: string;
  duree?: number;
}
/** Pourquoi un nom ne change plus. */
export const NOM_FIXE = {
  film: 'Ce film est publié sur TikTok : son nom ne change plus.',
  serie: 'Un épisode est publié sur TikTok : le nom de la série ne change plus.',
};
const ORIGIN: Record<string, string> = {
  claude: 'Fait avec Claude',
  chatgpt: 'Fait avec ChatGPT',
  fichier: 'Fichier importé',
  lien: 'Lien',
  video: 'Vidéo',
};
export const projects = $state<{ list: Project[]; sharedSheets: string[]; mp4: SvelteSet<string> }>({
  list: [],
  sharedSheets: [],
  /** Films dont le moteur a créé et vérifié le MP4 */
  mp4: new SvelteSet(),
});
/** Le moteur garde le registre des MP4, hors du catalogue. Sans réponse, le film reste « Vidéos prêtes ». */
async function lireMp4(films: { id: string; videos: string[] }[]) {
  const montage = window.studio?.montage;
  if (!montage) return;
  await Promise.all(
    films.map(async ({ id, videos }) => {
      const etat = videos.length ? await montage.etat(id).catch(() => undefined) : undefined;
      if (etat?.film) projects.mp4.add(id);
      else projects.mp4.delete(id);
    }),
  );
}
/** Un MP4 terminé range aussitôt son film parmi les terminés, même depuis un autre écran. */
const suivreMp4 = () =>
  window.studio?.montage?.ecouter(({ projet, etape, film }) => {
    if (film && !etape && !projects.mp4.has(projet)) void loadProjects([projet]).catch((e) => production.report(e));
  });
export function draftStatus(phase?: string) {
  if (phase === 'concepts') return 'Concept à choisir';
  if (phase === 'import') return 'Package à importer';
  if (phase === 'done') return 'Package généré';
  return phase === 'chat' ? 'Adaptation · proposition à relire' : 'Source · adaptation à demander';
}
// L'aperçu garde IndexedDB et produit les mêmes fiches que le moteur.
async function catalogueWeb(): Promise<Catalogue> {
  const resultat: Catalogue = { films: [], brouillons: [], partagees: [] };
  const media = new Map<string, string[]>();
  for (const key of await keys('media')) {
    if (/^char:[^:]+$/.test(key)) resultat.partagees.push(key);
    const i = key.indexOf(':');
    if (i < 0) continue;
    const owner = key.slice(0, i);
    const liste = media.get(owner) ?? [];
    liste.push(key.slice(i + 1));
    media.set(owner, liste);
  }
  const states = new Set(await keys('state'));
  const nom = (key: string) => (states.has(projectNameKey(key)) ? get<string>('state', projectNameKey(key)) : undefined);
  for (const id of await keys('pkgs')) {
    const p = await get<StoredPkg>('pkgs', id);
    if (p) resultat.films.push(ficheFilm(p, await get<PkgState>('state', p.id), media.get(p.id) ?? [], await nom('pkg:' + p.id)));
  }
  for (const key of states) {
    if (!key.startsWith('draft:') || key.endsWith(':video')) continue;
    const d = await get<SourceCourte>('state', key);
    if (d?.id) resultat.brouillons.push(ficheBrouillon(key, d, await nom(key)));
  }
  return resultat;
}

let revision = 0;
let enLecture = 0;
export async function loadProjects(changements?: string[]) {
  const request = ++revision;
  const api = window.studio?.projets;
  // Deux relectures qui se croisent imposent une vue complète pour ne perdre aucun des films.
  const partiel =
    typeof api?.catalogue === 'function' && !enLecture && projects.list.length && changements?.length && changements.length <= 500
      ? changements
      : undefined;
  enLecture++;
  try {
    if (typeof api?.catalogue === 'function') await attendreEcritures();
    const catalogue = typeof api?.catalogue === 'function' ? await api.catalogue(partiel) : await catalogueWeb();
    await lireMp4(catalogue.films);
    if (request !== revision) return;
    const remplacer = new Set(partiel?.map((id) => 'pkg:' + id));
    const items: Project[] = partiel ? projects.list.filter((p) => !remplacer.has(p.key)) : [];
    const sources = new Map(items.filter((p) => p.key.startsWith('draft:')).map((p) => [p.key, p.tiktok]));
    for (const d of catalogue.brouillons) sources.set(d.key, idVideo(d.url || ''));
    for (const p of catalogue.films) {
      const scenes = p.scenes ?? parsePackage(p.html ?? '').scenes.map((s) => s.n);
      const videos = new Set(p.videos);
      items.push({
        key: `pkg:${p.id}`,
        title: p.title,
        sheets: p.sheets,
        mini: p.mini,
        vignette: p.vignette,
        origin: (ORIGIN[p.origin] || 'Fichier importé') + (p.id.startsWith('f-') ? ` · ${p.id.slice(2, 10)}` : ''),
        status: projectStatus({
          videos: scenes.length,
          ready: scenes.filter((n) => videos.has('video:' + n)).length,
          problems: p.problems,
          exported: p.exported,
          film: projects.mp4.has(p.id),
        }),
        cout: p.cout,
        at: p.added || 0,
        scenario: p.scenario,
        serie: p.serie,
        publie: p.publie,
        texte: p.texte,
        duree: p.duree,
        ...(p.draftId && { brouillon: 'draft:' + p.draftId, tiktok: sources.get('draft:' + p.draftId) }),
      });
    }
    for (const d of catalogue.brouillons) {
      items.push({
        key: d.key,
        title: d.nom || cleanTitle(d.idea || d.desc || '', d.url || '', d.author || '') || 'Vidéo importée',
        origin: d.idea != null ? 'Idée originale, en création' : d.url ? 'Lien TikTok, en création' : 'Vidéo, en création',
        status: draftStatus(d.phase),
        at: d.at || 0,
        serie: d.serie,
        tiktok: sources.get(d.key),
      });
    }
    projects.list = items.sort((a, b) => b.at - a.at);
    if (!partiel) projects.sharedSheets = catalogue.partagees;
  } finally {
    enLecture--;
  }
}
