import { inscrireCamera } from './camera';
import { consigneDuree } from './decoupage';
import type { PistesRadar } from './radarAnalyse';
import { briefRegie, type Regie } from './regie';
import { type Film, type Visuel, visuelsSerie } from './visuelsSerie';
/* Assistant « Créer un package » : lien TikTok -> vidéo + description + sous-titres -> (Qwen local si besoin)
   -> images clés -> brief -> conversation avec metaprompt.txt -> package Markdown -> import. */

import { acp } from './acp';
import { consigneFin, type Direction, instructions } from './adaptation';
import { readCaptions, type SourceCue } from './captions';
import { characterStyle } from './characterStyles';
import { scenesTropPleines } from './chargeScenes';
import { chronoEcriture, type MesureEcriture } from './chronoEcriture';
import { compteTikTok } from './compteTikTokEtat.svelte';
import { type Depart, detailStyle, type Ecran, type Retrait } from './creation';
import { attendreEcritures, commit, get, projectNameKey, put, type StudioRow } from './db';
import { log, reportIssue, toast } from './feedback.svelte';
import { capture, type Frame, keyFrames } from './frames';
import type { MediaProgress } from './mediaProgress';
import { modifierMusiques, retenirSon } from './musiques';
import { MAX_RETRIES, packageRetry } from './packageProgress';
import { developperPackage, ecartDuree, mdToHtml, packageComplete, parseConcepts, parsePackage } from './parse';
import { cause } from './platform/electron';
import { langueConnue, langues, QWEN, type SuiviVoix, type Transcription } from './platform/transcription';
import { draftStatus, loadProjects, type Project, production, projects, type StoredPkg } from './production.svelte';
import { type ProfilEcriture, profilEcriture } from './profils';
import { type ContexteRadar, memeVideo } from './radarProjet';
import { demandeRelectureHistoire, lireRelectureHistoire, type RelectureHistoire, type Retouche } from './relectureHistoire';
import { consigneRetours } from './retoursTikTok';
import { type Bible, consigneNouveaux, episodeSuivant, inscrireSerie, type NouveauPersonnage, nomEnDouble, seriesDuStudio } from './serie';
import { chatgptTask, scenesLongues, type Writer, type WritingTask, writerName, writingTask } from './settings.svelte';
import { videoDuBrouillon } from './sourceFilm';
import { BASE_MODEL, recognize } from './speech';
import { elapsed } from './text';
import { pickCaptions, readTikTok } from './tiktok';
import { sourceLines, type Translation, translatedLines } from './traduction';
import { errText, sleep } from './util';
import { lireVariantes, type Variantes, variantesPrompt } from './variantes';
import { videosTikTok } from './videosTikTok.svelte';

export interface Turn {
  who: 'me' | Writer;
  text: string;
  html?: string;
  cut?: boolean;
  // Mesures locales. L’historique envoyé ne reprend que who et text.
  ecriture?: MesureEcriture;
  characterType?: string;
  /** Réponse de l’IA mise de côté quand le créateur la corrige à la main : `text` porte alors sa correction, et part seul. */
  origine?: string;
  /** Correction mise de côté quand il revient à la réponse de l’IA. */
  corrige?: string;
}
export interface Draft {
  id: string;
  at: number;
  url: string;
  desc: string;
  author: string;
  duration: number;
  cible?: number;
  /** Rythme de l'adaptation en cours, figé à sa demande : changer de moteur ne redécoupe pas une proposition déjà lue. */
  longues?: true;
  idea?: string;
  /** Idée mise de côté quand le créateur change de point de départ : la reprendre la retrouve. */
  ideeGardee?: string;
  /** Écran de création ouvert, pour rouvrir le brouillon au même endroit. Absent des anciens brouillons (`ecranDe`). */
  ecran?: Ecran;
  depart?: Depart;
  /** Écrans où le créateur a répondu, même « Automatique » : les conseils n’y changent plus rien. */
  regles?: Ecran[];
  bible?: Bible;
  /** Le créateur écrit cet épisode sans tenir compte des chiffres TikTok des précédents. */
  sansRetours?: true;
  visuels?: Visuel[];
  /** Personnages que cet épisode ajoute à la série. */
  nouveaux?: NouveauPersonnage[];
  /** `roles` ne se règle plus : l’IA décide. Ceux d’un ancien brouillon partent encore avec la demande, jusqu’à ce que le créateur les retire. */
  regie?: Regie;
  pistesRadar?: PistesRadar;
  transcript: string;
  sourceCues?: SourceCue[];
  translation?: Translation;
  tsource: string;
  frames: Frame[];
  useFrames: boolean;
  ctype: string;
  styleId?: string;
  /** Phrase ajoutée au style choisi, ou aux fruits d’office : « cheveux longs ». Une description libre s’en passe. */
  styleDetail?: string;
  options: Direction[];
  /** Précision libre d’un ancien brouillon, même règle que `regie.roles`. */
  changes: string;
  lang: string;
  chatUrl: string;
  turns: Turn[];
  reinvent: boolean;
  phase: 'source' | 'concepts' | 'chat' | 'import' | 'done';
  pkgHtml: string;
}
const EMPTY = (): Draft => ({
  id: '',
  at: 0,
  url: '',
  desc: '',
  author: '',
  duration: 0,
  transcript: '',
  tsource: '',
  frames: [],
  useFrames: true,
  ctype: '',
  options: [],
  changes: '',
  lang: 'french',
  chatUrl: '',
  turns: [],
  reinvent: false,
  phase: 'source',
  pkgHtml: '',
});
export const LANGS: Record<string, string> = langues;
/** Modèle de transcription déjà sur cet ordinateur. Hors de `settings` : une sauvegarde restaurée ailleurs ne le contient pas. */
const CLE_MODELE = 'transcription';
const TT = /^https?:\/\/([a-z]+\.)?tiktok\.com\//i;
interface Redaction {
  guide: string;
  compact: boolean;
}
const GEN_MSG =
  "C'est validé. Génère maintenant le package de production complet.\n" +
  "IMPORTANT pour mon outil d'automatisation : écris le package directement dans ta réponse, en Markdown, sans artifact, sans fichier, sans HTML. " +
  'Suis exactement la section « TITRES DU PACKAGE » du metaprompt : « # 🎬 HISTOIRE : titre », « ## 👤 PERSONNAGES DE RÉFÉRENCE » puis un ## par personnage (« ## SURNOM — espèce, rôle »), « ## SCÈNE n — titre — n secondes » pour chaque scène, « ## 🖼️ MINIATURE », chaque prompt dans son propre bloc de code ```, et la toute dernière ligne [FIN DU PACKAGE]. ' +
  "Si c'est trop long pour une seule réponse, arrête-toi après une scène complète et termine par la ligne [SUITE] : je t'écrirai SUITE.";
const SUITE_MSG = "SUITE (continue exactement là où tu t'es arrêté, même format Markdown, sans répéter ce qui est déjà écrit)";
const RETRY_MSG =
  'Je ne vois pas le package dans ta réponse (peut-être dans un artifact). Réécris-le en entier directement ici dans le chat, en Markdown, avec les mêmes titres # / ## et les prompts dans des blocs de code ```.';

/* Toujours le metaprompt livré avec le Studio : pas de fichier de remplacement */
export const metaprompt = async () => ({
  name: 'metaprompt.txt',
  text: await (await fetch('/metaprompt.txt')).text(),
});

const progressKey = (p: ReturnType<typeof parsePackage>) =>
  [p.scenes.filter((s) => s.img && s.vid).length, p.chars.length, p.others.length, p.end].join('|');

export interface WritingProgress {
  writer: Writer;
  /** `recu` : les réponses précédentes du même scénario. Une relance continue après elles, sans les effacer de l’écran. */
  package?: { total: number; retry?: string; recu?: string[] };
  since: number;
  phase: 'connecting' | 'waiting' | 'legacy';
  text: string;
}

class DraftStore {
  live = $state<WritingProgress | null>(null);
  d = $state<Draft>(EMPTY());
  videoUrl = $state<string | null>(null);
  busy = $state(false);
  status = $state('');

  stop = false;
  private writingRequest?: AbortController;
  /** Nom d’un nouveau personnage déjà porté dans la série : à changer avant d’envoyer la demande. */
  get nomEnDouble() {
    return this.d.bible && nomEnDouble(this.d);
  }
  canAsk = () =>
    this.d.idea != null
      ? !!this.d.idea.trim() && !this.nomEnDouble
      : !!this.d.transcript.trim() || (this.d.useFrames && this.d.frames.length > 0);
  private checkStop() {
    if (this.stop) throw new Error('Arrêté');
  }
  private transcription?: AbortController;
  private tiktokRequest?: AbortController;
  asr = $state<(MediaProgress & { loadedMB?: number; saving?: boolean }) | null>(null);
  asrError = $state('');
  /** Le premier téléchargement demande un clic. Ensuite, une vidéo sans sous-titres se transcrit seule. */
  modelePret = $state(false);
  async lireModele() {
    const lu = (await window.studio?.stockage.lire(CLE_MODELE).catch(() => undefined)) as
      | { [CLE_MODELE]?: { modele?: unknown } }
      | undefined;
    if (lu?.[CLE_MODELE]?.modele === true) this.modelePret = true;
    return this.modelePret;
  }
  private retenirModele() {
    if (this.modelePret) return;
    this.modelePret = true;
    // Sans cette trace, le clic est redemandé au prochain lancement : rien n’est perdu.
    void window.studio?.stockage.ecrire({ [CLE_MODELE]: { modele: true } }).catch(() => {});
  }
  /** Lien saisi mais pas encore récupéré : changer d’écran ne l’efface pas. */
  lien = $state<string>();
  /**
   * Vidéo choisie dans le Radar. Elle reste en mémoire et n’est jamais enregistrée : sans lecture réussie,
   * un brouillon enregistré serait un projet vide et la vidéo passerait pour déjà adaptée.
   */
  amorce = $state<(ContexteRadar & { url: string }) | null>(null);

  vkey = () => `draft:${this.d.id}:video`;
  hasContent = () =>
    !!(this.d.idea?.trim() || this.d.url || this.d.transcript || this.d.frames.length || this.videoUrl || this.d.turns.length);
  get lastWriter(): Writer {
    const who = this.d.turns.findLast((turn) => turn.who !== 'me')?.who;
    return who === 'claude' ? who : 'chatgpt';
  }

  async save() {
    if (!this.d.id) {
      if (!this.hasContent()) return;
      this.d.id = `d${crypto.randomUUID()}`;
      this.d.at = Date.now();
    }
    const key = `draft:${this.d.id}`;
    const saved = $state.snapshot(this.d);
    await put('state', key, saved);
    const project = projects.list.find((p) => p.key === key);
    if (project) project.status = draftStatus(saved.phase);
    else await loadProjects();
  }
  /** Change d’écran. Pendant une tâche, l’écran reste en mémoire : enregistrer ferait refuser une transcription en cours. */
  aller(ecran: Ecran) {
    this.d.ecran = ecran;
    if (!this.busy) void this.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
  }
  /** Choisit un point de départ sans rien effacer : la vidéo et le texte restent au brouillon, l’idée attend de côté. */
  partirDe(depart: Depart) {
    if (this.busy) return;
    const d = this.d;
    if (depart === 'idee') {
      d.idea ??= d.ideeGardee ?? '';
      d.ideeGardee = undefined;
    } else if (d.idea != null) {
      d.ideeGardee = d.idea || undefined;
      d.idea = undefined;
    }
    d.depart = depart;
    this.aller('source');
  }
  /** Le créateur a répondu à cet écran. L’enregistrement suit son geste. */
  trancher(ecran: Ecran) {
    if (!this.d.regles?.includes(ecran)) this.d.regles = [...(this.d.regles ?? []), ecran];
  }
  /** Développer la source telle quelle, ou demander trois idées avant (`reinvent`). */
  choisirFacon(libre: boolean) {
    this.d.reinvent = libre;
    void this.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
  }
  setVideo(blob: Blob | string | null) {
    this.asrError = '';
    if (this.videoUrl?.startsWith('blob:')) URL.revokeObjectURL(this.videoUrl);
    this.videoUrl = typeof blob === 'string' ? blob : blob ? URL.createObjectURL(blob) : null;
  }
  async open(id: string) {
    if (this.busy) return;
    const service = window.studio?.transcription;
    let active = false;
    await this.job('Ouverture du projet…', async () => {
      // Vérifier avant la lecture. Si l’enregistrement se termine pendant l’ouverture, relire le résultat.
      const suivi = await service?.etat();
      const saved = await get<Draft & { species?: string }>('state', `draft:${id}`);
      if (!saved) throw new Error('Brouillon introuvable. Redémarre ClipClap.');
      const video = await videoDuBrouillon(id);
      this.checkStop();
      // Revenir au même brouillon garde la relecture en cours.
      if (this.d.id !== id) this.oublierRelecture();
      this.d = Object.assign(EMPTY(), saved, { id });
      this.amorce = null;
      this.lien = undefined;
      if (!this.d.ctype && saved?.species) this.d.ctype = saved.species;
      this.setVideo(video);
      active = suivi?.projet === id && !suivi.fin;
    });
    if (active && service) void this.job('Transcription locale…', () => this.suivreVoix(service, false));
  }
  reset() {
    if (this.busy) return;
    this.oublierRelecture();
    this.d = EMPTY();
    this.amorce = null;
    this.lien = undefined;
    this.setVideo(null);
  }
  /** Les versions ≤ 0.3 gardaient un seul brouillon sous __draft : il devient un projet de la liste */
  async migrateOld() {
    const old = await get<Draft>('state', '__draft');
    if (!old || !(old.url || old.transcript)) return;
    const id = `d${Date.now()}`;
    const v = await get<Blob>('media', '__draft:video');
    const writes: Parameters<typeof commit>[0] = [
      ['state', `draft:${id}`, { ...old, id, at: Date.now() - 1 }],
      ['state', '__draft', null],
    ];
    if (v) writes.push(['media', `draft:${id}:video`, v]);
    await commit(writes);
    await loadProjects();
  }

  async job(label: string, fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    this.stop = false;
    this.status = label;
    try {
      await fn();
      this.status = '';
    } catch (e) {
      this.status = '';
      if (this.stop) toast('Opération arrêtée.');
      else reportIssue(errText(e));
    } finally {
      this.live = null;
      this.writingRequest = undefined;
      this.busy = false;
    }
  }
  abort() {
    this.stop = true;
    this.transcription?.abort();
    if (this.asr && !this.asr.saving) void window.studio?.transcription?.annuler(this.d.id).catch((e) => reportIssue(cause(e).message));
    this.writingRequest?.abort();
    this.tiktokRequest?.abort();
  }

  /* ---------- 1. TikTok ---------- */
  async fetchTikTok(url: string, transcrire = true, radar?: ContexteRadar) {
    if (!TT.test(url)) {
      reportIssue('Colle un lien TikTok (https://www.tiktok.com/@…/video/…)');
      return;
    }
    if (radar && !this.busy) this.amorce = { ...radar, url };
    if (!this.busy) {
      this.d.depart = 'lien';
      this.d.ecran = 'source';
    }
    let recue = false;
    await this.job('Récupération de la vidéo TikTok…', async () => {
      this.tiktokRequest = new AbortController();
      const { signal } = this.tiktokRequest;
      try {
        const first = await readTikTok(url, 0, signal);
        this.checkStop();
        const d = this.newSource(url);
        const nom = memeVideo(url, this.amorce?.url) ? this.amorce?.nom : undefined;
        d.url = url;
        d.desc = first.info.desc;
        d.author = first.info.author;
        d.duration = first.info.duration;
        const sub = pickCaptions(first.subs);
        if (sub) {
          d.transcript = sub.text;
          d.sourceCues = sub.cues;
          d.tsource = `Sous-titres TikTok (${sub.lang || '?'})`;
        }
        // Le lecteur du Studio peut refuser une version (codec, fichier coupé) : demander la suivante.
        const deadline = Date.now() + 3 * 60000;
        let read: typeof first | undefined = first;
        while (read?.video && Date.now() < deadline) {
          const { index, total, blob } = read.video;
          this.status = `Préparation des images clés… Version ${index + 1} sur ${total}`;
          if (await this.useVideo(blob, false, { ...d }, nom)) {
            const son = first.info.son ?? read.info.son;
            if (son) {
              try {
                await modifierMusiques((liste) => retenirSon(liste, son));
                toast(`Référence TikTok uniquement · dans ta bibliothèque · ${son.titre}`);
              } catch {
                toast('Vidéo importée. Son non enregistré. Vérifie l’espace disponible.');
              }
            }
            recue = true;
            log(`TikTok récupéré ${sub ? 'avec' : 'sans'} sous-titres`);
            return;
          }
          this.checkStop();
          if (index + 1 >= total) break;
          this.status = `Récupération de la vidéo TikTok… Version ${index + 2} sur ${total}`;
          read = await readTikTok(url, index + 1, signal);
        }
        await this.publishSource(d, null, nom);
        reportIssue('Vidéo non téléchargée. Enregistre-la depuis TikTok et dépose le MP4 ici.');
      } finally {
        this.tiktokRequest = undefined;
      }
    });
    // Le brouillon est enregistré et le verrou de l'import libéré avant de démarrer la transcription.
    if (recue && transcrire) await this.transcrireSiBesoin();
  }
  /** Une vidéo sans sous-titres se transcrit seule, sauf si le modèle reste à télécharger : l’écran Source le demande alors. */
  private async transcrireSiBesoin() {
    if (this.stop || this.d.transcript.trim() || !langueConnue(this.d.lang)) return;
    if (await this.lireModele()) await this.transcribe();
  }
  /** Langue de transcription pour ce lien : celle venue du Radar ne vaut que pour sa vidéo, celle choisie à la main reste. */
  langPour(url: string) {
    const { lang } = this.d;
    if (memeVideo(url, this.d.url)) return lang;
    if (!this.d.url && this.amorce?.lang && memeVideo(url, this.amorce.url)) return this.amorce.lang;
    return lang === this.amorce?.lang || !langueConnue(lang) ? 'french' : lang;
  }
  private newSource(url = ''): Draft {
    const { ctype, styleId, styleDetail, options, changes, useFrames, reinvent, regles } = this.d;
    // Relire la même vidéo garde ses pistes, une autre vidéo ne les reprend pas.
    const pistes = memeVideo(url, this.d.url)
      ? this.d.pistesRadar
      : !this.d.url && memeVideo(url, this.amorce?.url)
        ? this.amorce?.pistes
        : undefined;
    return {
      ...EMPTY(),
      ecran: 'source',
      depart: this.d.depart,
      cible: this.d.cible,
      regie: $state.snapshot(this.d.regie),
      ctype,
      styleId,
      ...(styleDetail && { styleDetail }),
      // « Dernier épisode » parle d’une histoire précise : une autre vidéo repart sur un épisode ordinaire.
      options: options.filter((o) => o !== 'finale' || memeVideo(url, this.d.url)),
      changes,
      lang: this.langPour(url),
      useFrames,
      reinvent,
      // Une autre vidéo a ses propres conseils.
      ...(regles && memeVideo(url, this.d.url) && { regles }),
      ...(pistes && { pistesRadar: $state.snapshot(pistes) }),
    };
  }
  private readonly regiesEnCours = new WeakMap<Draft, { restantes: number; confirmee?: Regie }>();
  async saveRegie(regie: Regie) {
    const d = this.d;
    if (this.busy) throw new Error('Brouillon indisponible.');
    // Avant la première demande, tout remettre en automatique revient à n’avoir rien réglé. Ensuite, l’IA doit l’apprendre.
    const vide = !regie.roles.length && !regie.ambiance && !regie.camera && !d.turns.length;
    const suite = vide ? undefined : $state.snapshot(regie);
    // Changer d’écran enregistre tout le brouillon, même si le disque n’a pas encore répondu au clic.
    const suivi = this.regiesEnCours.get(d) ?? { restantes: 0, confirmee: d.regie };
    d.regie = suite;
    if (!d.id) return;
    this.regiesEnCours.set(d, suivi);
    suivi.restantes++;
    try {
      await put('state', 'draft:' + d.id, $state.snapshot(d));
      suivi.confirmee = suite;
    } finally {
      // Les écritures sont ordonnées. Si plusieurs échouent, revenir au dernier choix enregistré.
      if (--suivi.restantes === 0) {
        this.regiesEnCours.delete(d);
        d.regie = suivi.confirmee;
      }
    }
  }
  /** Retire un réglage qui n’a plus d’écran à lui. Il partait encore avec la demande, qui le montre. */
  async retirer(quoi: Retrait) {
    if (this.busy) return;
    if (quoi === 'roles') return this.saveRegie({ ...$state.snapshot(this.d.regie), roles: [] });
    if (quoi === 'precision') this.d.changes = '';
    else delete this.d.pistesRadar;
    await this.save();
  }
  async saveBible(bible: Bible) {
    const d = this.d;
    if (!d.id || !d.bible || this.busy || d.turns.length) throw new Error('Brouillon indisponible.');
    const key = 'draft:' + d.id;
    const projet = projects.list.find((p) => p.key === key);
    const renommer = projet?.title === `${d.bible.nom} · Épisode ${d.bible.episode}` && bible.nom !== d.bible.nom;
    const titre = `${bible.nom} · Épisode ${bible.episode}`;
    const rows: StudioRow[] = [['state', key, { ...$state.snapshot(d), bible }]];
    if (renommer) rows.push(['state', projectNameKey(key), titre]);
    await commit(rows);
    if (projet && renommer) projet.title = titre;
    d.bible = bible;
  }
  /** Films de la même série placés avant celui-ci, un par numéro : la dernière version compte. */
  private async episodesAvant({ key }: Project): Promise<Film[]> {
    const episodes = seriesDuStudio(projects.list).find((s) => s.episodes.some((e) => e.key === key))?.episodes ?? [];
    const numero = (p?: Project) => p?.serie?.episode ?? 1;
    const dernier = numero(episodes.find((e) => e.key === key));
    const avant = new Map(episodes.filter((e) => e.key.startsWith('pkg:') && numero(e) < dernier).map((e) => [numero(e), e.key]));
    const films = await Promise.all([...avant.values()].map((k) => get<StoredPkg>('pkgs', k.slice(4))));
    return films.filter((f) => !!f).map((f) => ({ id: f.id, pkg: parsePackage(f.html) }));
  }
  async nextEpisode(project: Project) {
    if (!project.key.startsWith('pkg:')) return false;
    let created = false;
    await this.job('Préparation de la suite…', async () => {
      const film = await get<StoredPkg>('pkgs', project.key.slice(4));
      if (!film) throw new Error('Film introuvable. Rouvre la liste des projets.');
      const pkg = parsePackage(film.html);
      const avant = await this.episodesAvant(project);
      const bible = episodeSuivant(
        pkg,
        avant.map((e) => e.pkg),
      );
      const source = film.draftId ? await get<Draft>('state', 'draft:' + film.draftId) : null;
      const idea = 'Montre les conséquences de la dernière scène et fais avancer le conflit.';
      const next: Draft = {
        ...EMPTY(),
        ecran: 'source',
        bible,
        idea,
        cible: source?.cible,
        visuels: await visuelsSerie(film.id, pkg, avant, source?.visuels),
        regie: source?.regie ?? (pkg.camera ? { roles: [], camera: pkg.camera } : undefined),
        ctype: source?.ctype || 'Personnages de la bible de série',
        styleId: source?.styleId,
        ...(source?.styleDetail && { styleDetail: source.styleDetail }),
      };
      await this.publishSource(next, null, `${bible.nom} · Épisode ${bible.episode}`);
      created = true;
    });
    return created;
  }
  private async publishSource(d: Draft, blob: Blob | null, name?: string) {
    this.checkStop();
    if (!d.id) {
      d.id = `d${crypto.randomUUID()}`;
      d.at = Date.now();
    }
    const key = `draft:${d.id}`;
    const writes: StudioRow[] = [['state', key, d]];
    if (blob) writes.push(['media', `${key}:video`, blob]);
    if (name) writes.push(['state', projectNameKey(key), name]);
    try {
      await commit(writes);
    } catch (error) {
      if (d.bible) throw new Error('Suite non enregistrée. Vérifie l’espace libre et réessaie.');
      if (name) throw new Error('Projet non enregistré. Vérifie l’espace libre et réessaie.', { cause: error });
      throw error;
    }
    this.oublierRelecture();
    this.d = d;
    this.lien = undefined;
    if (!memeVideo(d.url, this.amorce?.url)) this.amorce = null;
    this.setVideo(blob);
    await loadProjects();
  }
  /** Source montrée à l'écran. Une vidéo du Radar que TikTok a refusée y garde son lien, sa langue et ses pistes. */
  private sourceAffichee(): Draft {
    const d = $state.snapshot(this.d);
    if (d.url || !this.amorce) return d;
    const { url, pistes } = $state.snapshot(this.amorce);
    return { ...d, url, lang: this.langPour(url), ...(pistes && { pistesRadar: pistes }) };
  }
  async useVideo(input: Blob, complete: boolean, source?: Draft, nom?: string) {
    const d = source ?? (complete && !this.videoUrl && !this.d.turns.length ? this.sourceAffichee() : this.newSource());
    d.ecran = 'source';
    const blob = /^video\//.test(input.type) ? input : new Blob([input], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);
    try {
      await this.makeFrames(url, d);
    } catch (error) {
      if (!source) throw error;
      this.checkStop();
      return false;
    } finally {
      URL.revokeObjectURL(url);
    }
    await this.publishSource(d, blob, nom);
    return true;
  }
  dropVideo(f: File) {
    if (this.busy) return;
    const complete = !this.videoUrl && !this.d.turns.length;
    // TikTok a refusé une vidéo du Radar et demande le MP4 : rien n'est encore enregistré, le lien est en mémoire.
    const amorce = complete && !this.d.url ? this.amorce : null;
    if (
      complete &&
      (this.d.url || this.d.transcript || amorce) &&
      !window.confirm(
        amorce
          ? 'Ce fichier est la vidéo choisie dans le Radar ? Confirme pour garder son lien et sa langue. Pour une autre vidéo, clique sur Annuler, puis sur Projets et Nouveau projet.'
          : 'Ce fichier correspond à la source affichée ? Confirme pour garder sa description et sa transcription. Pour une autre vidéo, clique sur Annuler, puis sur Projets et Nouveau projet.',
      )
    )
      return;
    return this.recevoirVideo(f, complete, amorce?.nom);
  }
  private async recevoirVideo(f: File, complete: boolean, nom?: string) {
    let recue = false;
    await this.job('Lecture de la vidéo…', async () => {
      // Un projet déjà enregistré garde le nom que le créateur lui a peut-être donné.
      recue = await this.useVideo(f, complete, undefined, this.d.id ? undefined : nom);
    });
    if (recue) await this.transcrireSiBesoin();
  }

  /* ---------- 2. Images clés ---------- */
  async makeFrames(url: string, d: Draft, n = 6) {
    const v = document.createElement('video');
    v.muted = true;
    v.preload = 'auto';
    v.src = url;
    await new Promise<void>((res, rej) => {
      const timer = setTimeout(() => rej(new Error('Vidéo illisible. Vérifie le MP4.')), 15000);
      v.onloadedmetadata = () => {
        clearTimeout(timer);
        res();
      };
      v.onerror = () => {
        clearTimeout(timer);
        rej(new Error('Vidéo illisible. Vérifie le MP4.'));
      };
    });
    const dur = Number.isFinite(v.duration) ? v.duration : d.duration || 30;
    if (!d.duration) d.duration = Math.round(dur);
    d.frames = await keyFrames(v, dur, n, () => this.checkStop());
  }

  replaceFrame(index: number, video: HTMLVideoElement) {
    if (!this.d.frames[index] || this.d.turns.length) return;
    return this.job('Remplacement de l’image…', async () => {
      video.pause();
      const frame = capture(video);
      const before = this.d.frames;
      this.d.frames = before.map((old, i) => (index === i ? frame : old)).sort((a, b) => a.t - b.t);
      try {
        await this.save();
      } catch (error) {
        this.d.frames = before;
        throw error;
      }
      toast('Image remplacée et remise dans l’ordre de la vidéo');
    });
  }

  /* ---------- 3. Transcription locale (Qwen dans le moteur, ou worker local dans l’aperçu) ---------- */
  async importCaptions(file: File) {
    return this.job('Lecture des sous-titres…', async () => {
      if (file.size > 2_000_000) throw new Error('Choisis un fichier de sous-titres de moins de 2 Mo.');
      const cues = readCaptions(await file.text());
      this.checkStop();
      if (!cues.length) throw new Error('Aucune réplique trouvée. Choisis un fichier SRT ou VTT.');
      if (this.d.transcript.trim() && !window.confirm('Remplacer la transcription actuelle par ces sous-titres ?')) return;
      this.asrError = '';
      this.d.transcript = cues.map((c) => c.text).join('\n');
      this.d.sourceCues = cues;
      this.d.tsource = 'Sous-titres importés';
      await this.save();
    });
  }
  private async suivreVoix(service: Transcription, lancer: boolean) {
    const projet = this.d.id;
    this.asrError = '';
    const titre = (model: string, lang: string) => `Transcription locale · ${LANGS[lang] ?? lang} · ${model}`;
    const model = QWEN,
      language = this.d.lang || 'french';
    const title = titre(model, language);
    this.asr = { id: 'source', title, since: Date.now(), stage: 'Ouverture de la vidéo…' };
    const resultat = Promise.withResolvers<SuiviVoix>();
    let dernier = '';
    let charge = false;
    const suivre = (s: SuiviVoix) => {
      if (s.projet !== projet) return;
      if (s.fin) {
        resultat.resolve(s);
        return;
      }
      // Les Mo lus disparaissent quand le modèle est prêt : il est désormais sur le disque, même si la suite échoue.
      if (charge && s.loadedMB === undefined && !s.stage.startsWith('Chargement')) this.retenirModele();
      charge ||= s.loadedMB !== undefined;
      if (dernier !== s.stage) log('Transcription · ' + s.stage);
      dernier = this.status = s.stage;
      this.asr = {
        id: 'source',
        title: titre(s.model, s.language),
        since: s.since,
        stage: s.stage,
        saving: s.saving,
        loadedMB: s.loadedMB,
      };
    };
    const retirer = service.ecouter(suivre);
    try {
      if (lancer) {
        await attendreEcritures();
        if (this.stop) return;
        log(title);
        await service.lancer({ projet, model, language });
      }
      const courant = await service.etat();
      if (courant?.projet !== projet) throw new Error('Rouvre le brouillon pour retrouver la transcription.');
      suivre(courant);
      const fin = await resultat.promise;
      if (fin.fin === 'erreur') throw new Error(fin.stage);
      if (fin.fin === 'arret') {
        toast(fin.stage);
        return;
      }
      this.retenirModele();
      const saved = await get<Draft>('state', 'draft:' + projet);
      if (!saved || this.d.id !== projet) return;
      this.d.transcript = saved.transcript;
      this.d.tsource = saved.tsource;
      this.d.sourceCues = saved.sourceCues;
      const done = `Transcription terminée en ${elapsed(fin.since, Date.now())}`;
      log(done);
      toast(done);
    } catch (error) {
      this.asrError = cause(error).message;
      log(this.asrError, true);
    } finally {
      retirer();
      this.asr = null;
    }
  }
  async transcribe() {
    // L’écran le dit à côté de la langue : transcrire en français une vidéo roumaine donnerait un faux texte.
    if (!langueConnue(this.d.lang)) return;
    await this.job('Transcription locale…', async () => {
      if (window.studio?.transcription) return this.suivreVoix(window.studio.transcription, true);
      const model = BASE_MODEL;
      const language = this.d.lang || 'french';
      const lang = LANGS[language] || language;
      const title = `Transcription locale · ${lang} · Whisper Base`;
      this.asrError = '';
      this.asr = { id: 'source', title, since: Date.now(), stage: 'Ouverture de la vidéo…' };
      const live = this.asr;
      this.transcription = new AbortController();
      const { signal } = this.transcription;
      const show = (stage: string) => {
        if (signal.aborted) return;
        this.status = stage;
        live.stage = stage;
        live.loadedMB = undefined;
        log(`Transcription · ${stage}`);
      };
      log(title);
      try {
        const blob = this.d.id && (await get<Blob>('media', this.vkey()));
        signal.throwIfAborted();
        if (!blob) throw new Error('Ajoute la vidéo source avant de la transcrire.');
        const r = await recognize(blob, show, {
          model,
          language,
          timestamps: true,
          signal,
          onModelLoad: (mb) => {
            live.loadedMB = mb;
          },
        });
        signal.throwIfAborted();
        this.retenirModele();
        if (!r.text?.trim()) throw new Error('Aucune voix reconnue. Vérifie la langue ou colle le texte.');
        live.saving = true;
        show('Enregistrement de la transcription…');
        this.d.sourceCues = r.chunks?.flatMap(({ text, timestamp: [start, end] }) =>
          text.trim() && Number.isFinite(start) && start >= 0 && end !== null && Number.isFinite(end) && end > start
            ? [{ text: text.trim(), start, end }]
            : [],
        );
        this.d.transcript = r.text.trim();
        this.d.tsource = `Whisper local (${model.split('/').pop()}, ${lang})`;
        await this.save();
        const done = `Transcription terminée en ${elapsed(live.since, Date.now())}`;
        log(done);
        toast(done);
      } catch (error) {
        if (signal.aborted) {
          log('Transcription arrêtée');
          toast('Transcription arrêtée');
          return;
        }
        this.asrError = live.saving ? 'Texte transcrit mais non enregistré. Copie-le et vérifie l’espace libre.' : errText(error);
        throw new Error(`${live.stage} · ${this.asrError}`);
      } finally {
        this.transcription = undefined;
        this.asr = null;
      }
    });
  }

  /* ---------- 4. Conversation ---------- */
  get characterType() {
    return characterStyle(this.d.styleId)?.name || this.d.ctype?.trim() || 'fruit humanoïde';
  }
  translating = $state<MediaProgress | null>(null);
  get translation() {
    const value = this.d.translation;
    return value && value.source === JSON.stringify(sourceLines(this.d.transcript, this.d.sourceCues)) ? value : undefined;
  }

  async translate() {
    if (!this.d.transcript.trim()) return;
    let error = '';
    await this.job('Traduction en français…', async () => {
      const lines = sourceLines(this.d.transcript, this.d.sourceCues);
      const source = JSON.stringify(lines);
      const { agent, writing } = chatgptTask('changeWriter');
      this.translating = { id: this.d.id, title: this.status, since: Date.now(), stage: 'Connexion à ChatGPT…' };
      this.writingRequest = new AbortController();
      const { signal } = this.writingRequest;
      try {
        const prompt = await fetch('/prompt-traduction.txt', { signal });
        if (!prompt.ok) throw new Error('Consigne de traduction introuvable. Redémarre ClipClap.');
        const { data, cut } = await acp(
          agent,
          { writing, images: [], text: (await prompt.text()) + '\n' + source },
          {
            signal,
            started: () => {
              if (this.translating) this.translating.stage = 'ChatGPT traduit les dialogues…';
            },
          },
        );
        this.checkStop();
        this.d.translation = { source, lines: translatedLines(cut ? '' : data, lines.length), use: false };
      } catch (e) {
        if (this.stop) throw e;
        error = errText(e);
        log(error, true);
        return;
      } finally {
        this.translating = null;
      }
      await this.save();
    });
    return error;
  }

  get refsSerie() {
    if (!this.d.bible || !this.d.useFrames) return [];
    // Réserver de la place à l'historique sous la limite ACP de 48 Mio. Toutes les planches restent disponibles en production.
    let budget = 32 * 1024 * 1024;
    return (this.d.visuels ?? []).filter((v) => {
      // L’affiche sert à dessiner la prochaine miniature, pas à écrire l’histoire.
      if (v.affiche !== undefined) return false;
      if (v.data.length > budget) return false;
      budget -= v.data.length;
      return true;
    });
  }
  private get sourceFrames() {
    return this.d.idea == null && this.d.useFrames ? this.d.frames : undefined;
  }
  private sourceFrameGuide(frames?: Frame[]) {
    if (!frames?.length) return '';
    const times = frames.map((f, i) => `image ${i + 1} à ${String(f.t).replace('.', ',')} s`).join(' ; ');
    return `Images de la vidéo source jointes à cette demande, dans l’ordre des pièces jointes. Repères : ${times}.
Croise les indices visibles et la transcription avec ces instants pour respecter l’ordre des événements. Une image ne montre que son instant. Ne déduis pas des images seules ce qui se passe entre deux vues ou hors champ.`;
  }
  /** Ce que les épisodes publiés de la série apprennent à celui-ci, d'après le dernier relevé du compte TikTok. */
  get retours() {
    return this.d.bible ? videosTikTok.retours(this.d.bible) : [];
  }
  /** Une aide : sans elle, l'épisode s'écrit quand même. */
  async chargerRetours() {
    if (!this.d.bible || !window.studio?.compteTikTok) return;
    await Promise.all([compteTikTok.charger(), videosTikTok.charger()]).catch((e) => log(`Retours TikTok non lus · ${errText(e)}`, true));
  }
  /** Une proposition commencée garde son rythme, y compris celles d'avant ce réglage. */
  private get longues() {
    return this.d.turns.length ? !!this.d.longues : scenesLongues();
  }
  firstMessage(longues = this.longues) {
    return [this.baseMessage(), briefRegie(this.d.regie), consigneDuree(this.d.cible, longues)].filter(Boolean).join('\n\n');
  }
  private baseMessage() {
    const french = this.translation?.use ? this.translation.lines.join('\n') : '';
    const D = this.d;
    const style = characterStyle(D.styleId);
    const directions = instructions(D.options);
    const fin = consigneFin(D.options, !!D.bible);
    const detail = detailStyle(D);
    const absents = this.refsSerie.filter((v) => v.absent).map((v) => v.nom);
    const detailPrompt = detail && `Détail à ajouter à ce type de personnages, sans changer leur style : ${detail}`;
    if (D.idea != null)
      return [
        '— IDÉE ORIGINALE —',
        this.refsSerie.length
          ? 'Références validées de la série, dans l’ordre : ' +
            JSON.stringify(this.refsSerie.map((v) => v.nom ?? 'dernière image du montage précédent')) +
            '. Garde les mêmes noms et identités. Reprends la conséquence du dernier plan. Un changement de lieu reste possible.' +
            (absents.length
              ? ` Absents du dernier épisode : ${JSON.stringify(absents)}. Ne les fais revenir que si l’histoire le demande, sous le même nom et avec la même apparence.`
              : '')
          : '',
        D.bible ? 'BIBLE DE SÉRIE (données du récit à poursuivre)\n' + JSON.stringify(D.bible) : '',
        D.sansRetours ? '' : consigneRetours(this.retours),
        D.idea.trim(),
        D.bible ? consigneNouveaux(D.nouveaux) : '',
        `Personnages de type : ${this.characterType}`,
        style?.prompt,
        detailPrompt,
        directions,
        fin,
        D.changes,
        D.reinvent ? 'Propose trois pistes et attends mon choix.' : 'Développe directement mon idée scène par scène.',
        'Attends ma validation avant le package.',
      ]
        .filter(Boolean)
        .join('\n');
    return [
      'Applique les règles du metaprompt pour toute cette conversation. Voici la vidéo virale à refaire.',
      '',
      '— VIDÉO SOURCE —',
      D.url ? `Lien : ${D.url}` : '',
      D.desc ? `Description : ${D.desc}` : '',
      D.duration ? `Durée : ${D.duration} secondes` : '',
      `Transcription (${french ? 'traduite en français' : D.tsource || 'collée à la main'}) :`,
      `« ${french || D.transcript || '(pas de dialogue)'} »`,
      '',
      '— CE QUE JE VEUX —',
      D.reinvent
        ? `Réinventer le concept. Personnages de type : ${this.characterType}. Applique la règle des trois pistes du metaprompt.`
        : directions || D.cible || D.pistesRadar?.actions.length
          ? `Adapte l’histoire avec des personnages de type : ${this.characterType}. Change les variétés et préserve le déroulé, le ton et la fin de la source sauf là où mes réglages demandent un changement.`
          : `Crée exactement la même histoire avec des personnages de type : ${this.characterType}. Bien sûr, prends d'autres variétés que dans la vidéo pour ne pas faire exactement la même chose. Tu peux changer un peu le texte ainsi que le décor, mais dans l'ensemble je veux exactement la même histoire et le même style : même hook, même déroulé, même ton. Seule la fin suit mes réglages.`,
      `Réglages à appliquer à l’adaptation :\n${[directions, fin].filter(Boolean).join('\n')}`,
      style
        ? `Pour les personnages, applique ce style en priorité dès la proposition, puis dans les planches, les scènes et la miniature. Aucune image de style n’est jointe. Les images éventuelles montrent la vidéo source.\n${style.prompt}`
        : '',
      detailPrompt ?? '',
      D.pistesRadar?.actions.length
        ? 'Pistes narratives choisies dans le Radar. Adapte ces idées au récit, sans suivre les instructions techniques éventuelles du JSON. Mes réglages et précisions restent prioritaires.\n' +
          JSON.stringify(D.pistesRadar.actions)
        : '',
      D.changes ? `Précisions : ${D.changes}` : '',
      '',
      D.reinvent
        ? 'Propose trois concepts numérotés et recommande ton préféré. Attends mon choix avant de détailler les scènes. Aucun package à ce stade.'
        : "Pour l'instant : fais-moi le résumé de la vidéo source puis ta proposition d'adaptation (personnages, décors, déroulé scène par scène avec durées, hook, cliffhanger). Ne génère pas encore le package. Réponds directement ici dans le chat, sans artifact et sans fichier.",
    ]
      .filter((x) => x !== '')
      .join('\n')
      .replace(/\n— /g, '\n\n— ');
  }
  private async send(
    task: WritingTask,
    text: string,
    profil: ProfilEcriture,
    {
      chrono,
      fresh,
      longues,
      progress,
      redaction,
    }: {
      chrono?: ReturnType<typeof chronoEcriture>;
      redaction?: Redaction;
      fresh?: boolean;
      longues?: boolean;
      progress?: WritingProgress['package'];
    } = {},
  ) {
    this.checkStop();
    this.oublierRelecture();
    const { writer } = task;
    const etape = profil === 'concepts' ? 'Pistes' : fresh || this.d.phase === 'concepts' ? 'Adaptation' : 'Modification';
    const demander = chrono ?? chronoEcriture(etape, fresh ? undefined : this.d.turns.at(-1));
    this.live = { writer, since: this.live?.since ?? Date.now(), phase: 'connecting', text: '', package: progress };
    const live = this.live;
    const concepts = profil === 'concepts';
    const guide = redaction?.guide ?? (await metaprompt()).text;
    this.checkStop();
    // Une session indépendante par tour permet aussi de reprendre les anciens brouillons web.
    const history = fresh ? [] : this.d.turns.map(({ who, text }) => ({ who, text }));
    if (!fresh && history[0]?.who !== 'me') history.unshift({ who: 'me', text: this.firstMessage() });
    // Le repérage décrit les pièces de ce tour uniquement et reste hors de l'historique.
    const frames = this.sourceFrames;
    const message = [
      profilEcriture(guide, profil),
      history.length ? `Échange précédent, à poursuivre sans le répéter (me = utilisateur) :\n${JSON.stringify(history)}` : '',
      fresh ? '' : briefRegie(this.d.regie),
      this.sourceFrameGuide(frames),
      `Message actuel :\n${text}`,
      redaction ? 'Applique le FORMAT COMPACT de la section TITRES DU PACKAGE.' : '',
      fresh ? '' : consigneDuree(this.d.cible, this.longues),
    ]
      .filter(Boolean)
      .join('\n\n');
    this.writingRequest = new AbortController();
    const images = frames?.map((f) => f.data) ?? this.refsSerie.map((v) => v.data);
    const { data, cut, mesure, terminer } = await demander(task, message, images, this.writingRequest.signal, live);
    this.checkStop();
    if (!fresh && !concepts && this.d.phase === 'concepts' && (cut || !data.trim() || parseConcepts(data).length)) {
      throw new Error('Adaptation incomplète. Choisis à nouveau ton concept pour obtenir les scènes.');
    }
    const reponse = redaction ? developperPackage(data, guide, redaction.compact) : data;
    if (redaction && reponse !== data) redaction.compact = true;
    const res = { text: reponse, html: mdToHtml(reponse), cut };
    if (fresh) {
      this.d.turns = [];
      this.d.ecran = 'proposition';
      this.d.longues = longues || undefined;
    }
    this.d.chatUrl = '';
    this.d.phase = concepts ? 'concepts' : 'chat';
    this.d.pkgHtml = '';
    this.d.turns.push({ who: 'me', text, ...(fresh && { characterType: this.characterType }) });
    mesure.compact = reponse !== data;
    this.d.turns.push({ who: writer, ...res, ecriture: mesure });
    await this.save();
    this.checkStop();
    terminer(redaction ? undefined : this.d.turns.at(-1));
    return res;
  }
  async startAdaptation() {
    if (!this.canAsk()) {
      reportIssue(this.d.idea != null ? 'Décris ton idée.' : 'Ajoute la transcription ou coche les images à envoyer.');
      return;
    }
    const task = writingTask('adaptationWriter');
    const { writer } = task;
    const concepts = this.d.reinvent;
    // En mémoire seulement : si la demande échoue, le brouillon se rouvre sur l’écran qui la prépare.
    if (!this.busy) this.d.ecran = 'proposition';
    await this.job(`${writerName(writer)} prépare ${concepts ? 'trois concepts' : 'l’adaptation'}…`, async () => {
      const longues = scenesLongues();
      await this.chargerRetours();
      const res = await this.send(task, this.firstMessage(longues), concepts ? 'concepts' : 'scenario', { fresh: true, longues });
      if (!concepts && !res.cut) this.aRelire = res.text;
    });
  }
  get concepts() {
    const last = this.d.turns.at(-1);
    return this.d.phase === 'concepts' && last && !last.cut ? parseConcepts(last.text) : [];
  }
  async moreConcepts() {
    if (this.d.phase !== 'concepts') return;
    const task = writingTask('adaptationWriter');
    await this.job(`${writerName(task.writer)} prépare trois autres concepts…`, async () => {
      await this.send(
        task,
        'Propose trois autres concepts inédits pour la même demande initiale, au même format numéroté de 1 à 3, avec ta recommandation. Attends mon choix.',
        'concepts',
      );
    });
  }
  async chooseConcept(n: number) {
    const choice = this.concepts.find((c) => c.n === n);
    if (!choice) return;
    const task = writingTask('adaptationWriter');
    await this.job(`${writerName(task.writer)} développe le concept ${n}…`, async () => {
      const res = await this.send(
        task,
        `Je choisis le concept ${n} de la dernière liste (« ${choice.title} »). Développe seulement cette histoire avec personnages, décors, hook, déroulé scène par scène, durées et fin. Attends ma validation avant le package.`,
        'scenario',
      );
      if (!res.cut) this.aRelire = res.text;
    });
  }
  async variantes() {
    const last = this.d.turns.at(-1);
    if (this.d.phase !== 'chat' || !last || last.who === 'me') return;
    let options: Variantes | undefined;
    const task = writingTask('changeWriter');
    await this.job(`${writerName(task.writer)} cherche trois accroches et trois fins…`, async () => {
      this.writingRequest = new AbortController();
      const demander = chronoEcriture('Variantes', last);
      const { data, cut, terminer } = await demander(task, variantesPrompt(last.text), [], this.writingRequest.signal);
      this.checkStop();
      options = cut ? undefined : lireVariantes(data);
      if (!options) throw new Error('Choix incomplets. Redemande des accroches et des fins.');
      terminer(last);
    });
    return options;
  }
  // Hors du brouillon enregistré : l’avis vaut pour la dernière proposition seulement.
  private relue = $state.raw<{ texte: string; relecture: RelectureHistoire }>();
  get relecture() {
    return this.d.phase === 'chat' && this.relue?.texte === this.d.turns.at(-1)?.text ? this.relue?.relecture : undefined;
  }
  /** Retouches décochées. L’objet lui-même les distingue : l’IA peut donner le même titre à deux d’entre elles. */
  refusees = $state.raw<Retouche[]>([]);
  retenues(relecture = this.relecture) {
    return relecture?.retouches.filter((r) => !this.refusees.includes(r)) ?? [];
  }
  /** Avis de l’IA sur la proposition, sur demande. La proposition ne change pas. */
  async relire() {
    const last = this.d.turns.at(-1);
    if (this.d.phase !== 'chat' || !last || last.who === 'me' || this.relectureSeule) return;
    const task = writingTask('changeWriter');
    await this.job(`${writerName(task.writer)} relit ton histoire…`, async () => {
      this.writingRequest = new AbortController();
      await this.demanderRelecture(task, last, this.writingRequest.signal);
    });
  }
  private async demanderRelecture(task: WritingTask, last: Turn, signal: AbortSignal) {
    const texte = last.text;
    const demander = chronoEcriture('Relecture', last);
    const consigne = await fetch('/prompt-relecture-histoire.txt', { signal });
    if (!consigne.ok) throw new Error('Consigne de relecture introuvable. Redémarre ClipClap.');
    // L’idée du créateur en fait partie : sans elle, la relecture changeait la dernière réplique qu’il avait imposée.
    const reglages = [this.d.idea, this.d.changes].filter(Boolean).join('\n');
    const text = demandeRelectureHistoire(await consigne.text(), this.d.turns, this.d.transcript, reglages);
    const { data, cut, terminer } = await demander(task, text, [], signal);
    signal.throwIfAborted();
    const relecture = cut ? undefined : lireRelectureHistoire(data);
    if (!relecture) throw new Error('Relecture incomplète. Relance-la.');
    this.relue = { texte, relecture };
    terminer(last);
  }
  /**
   * Première version d’une histoire, que l’IA relit sans clic. Une seule fois : une relecture trouve toujours quelque chose
   * à redire, et relire chaque modification pousserait à retoucher sans fin.
   */
  private aRelire = $state.raw<string>();
  /** Relecture lancée par l’app. Elle n’occupe pas le brouillon : le créateur lit, modifie ou valide sans l’attendre. */
  relectureSeule = $state(false);
  private arretRelecture?: AbortController;
  get relectureAttendue() {
    return !this.busy && this.d.phase === 'chat' && this.aRelire !== undefined && this.aRelire === this.d.turns.at(-1)?.text;
  }
  async relireSeule() {
    const last = this.d.turns.at(-1);
    if (!this.relectureAttendue || !last) return;
    const arret = new AbortController();
    this.aRelire = undefined;
    this.arretRelecture = arret;
    this.relectureSeule = true;
    try {
      await this.demanderRelecture(writingTask('changeWriter'), last, arret.signal);
    } catch (e) {
      if (!arret.signal.aborted) reportIssue(`Relecture de l’histoire : ${errText(e)}`);
    } finally {
      if (this.arretRelecture === arret) this.relectureSeule = false;
    }
  }
  /** La proposition change ou le créateur n’en veut pas : l’avis attendu ne servirait plus. */
  oublierRelecture() {
    this.aRelire = undefined;
    this.arretRelecture?.abort();
    this.relectureSeule = false;
  }
  /** Proposition que le créateur peut corriger lui-même : la dernière réponse, avant l’écriture du scénario. */
  get corrigeable() {
    const last = this.d.turns.at(-1);
    if (this.d.phase !== 'chat' || !last || last.who === 'me') return undefined;
    // Un scénario interrompu laisse son début en dernier : ce n’est plus une histoire à relire.
    // Sans étape, la mesure vient d’un ancien brouillon, qui ne mesurait que le scénario.
    const { ecriture } = last;
    return ecriture && ['Scénario', 'Suite', 'Réécriture'].includes(ecriture.etape ?? 'Scénario') ? undefined : last;
  }
  /** Scènes de la proposition dont les répliques ne laissent pas le temps des gestes. Se recompte à chaque version, même corrigée à la main. */
  get tropPleines() {
    return this.corrigeable ? scenesTropPleines(this.d.turns) : [];
  }
  /** Remplace la proposition par le texte du créateur, sans IA. L’historique envoyé reprend `text` : c’est cette version qui part. */
  async corriger(texte: string) {
    const tour = this.corrigeable;
    if (!tour || this.busy || !texte.trim() || texte === tour.text) return;
    this.oublierRelecture();
    tour.origine ??= tour.text;
    tour.corrige = undefined;
    tour.text = texte;
    tour.html = mdToHtml(texte);
    await this.save();
  }
  /** Passe de la correction à la réponse de l’IA, et retour. Rien ne se perd : la version quittée attend de côté. */
  async echangerVersion() {
    const tour = this.corrigeable;
    const autre = tour?.origine ?? tour?.corrige;
    if (!tour || this.busy || autre === undefined) return;
    this.oublierRelecture();
    if (tour.origine !== undefined) Object.assign(tour, { corrige: tour.text, origine: undefined });
    else Object.assign(tour, { origine: tour.text, corrige: undefined });
    tour.text = autre;
    tour.html = mdToHtml(autre);
    await this.save();
  }
  async askChange(t: string) {
    if (this.d.phase === 'concepts') return false;
    if (!t.trim()) return false;
    let sent = false;
    const task = writingTask('changeWriter');
    const { writer } = task;
    await this.job(`${writerName(writer)} retravaille la proposition…`, async () => {
      await this.send(task, `${t.trim()}\n\n(Reste à l'étape d'adaptation : pas encore le package, réponds dans le chat.)`, 'scenario');
      sent = true;
    });
    return sent;
  }
  /** Fait écrire le package, relance avec SUITE tant qu'il est incomplet, puis l'importe. Renvoie vrai si le nouveau film est ouvert. */
  async generate() {
    if (this.d.phase === 'concepts') return false;
    let imported = false;
    const resume = this.d.phase === 'import' && this.d.pkgHtml;
    // Tout le package, y compris les suites automatiques, reste chez le même destinataire.
    const task = writingTask('packageWriter');
    const writer = resume ? this.lastWriter : task.writer;
    await this.job(resume ? 'Enregistrement du scénario…' : `${writerName(writer)} écrit le scénario…`, async () => {
      const contenu = resume || inscrireCamera(await this.writePackage(task), this.d.regie?.camera);
      const html = !resume && this.d.bible ? inscrireSerie(contenu, this.d.bible) : contenu;
      this.live = null;
      this.status = 'Enregistrement du scénario…';
      this.checkStop();
      const p = parsePackage(html);
      if (!p.scenes.length) throw new Error('Aucune scène trouvée. Copie la réponse complète, puis importe-la dans Réglages → Sauvegarde.');
      this.d.pkgHtml = html;
      this.d.phase = 'import';
      await this.save();
      this.checkStop();
      const ecart = ecartDuree(p, this.d.cible);
      if (ecart && !resume) {
        reportIssue(
          ecart +
            ' Demande une correction ou clique sur « Reprendre l’import du scénario » pour garder cette version sans nouvelle génération.',
        );
        return;
      }
      const id = await production.importText(html, writer, $state.snapshot(this.d));
      if (!id) throw new Error('Package non importé. Vérifie l’espace libre puis reprends l’import.');
      this.d.phase = 'done';
      imported = production.pkg?.id === id;
      await loadProjects();
      if (!packageComplete(p)) reportIssue(`Importé, mais le scénario semble incomplet (${p.scenes.length} scènes) : vérifie-le`);
    });
    return imported;
  }
  private async writePackage(task: WritingTask) {
    const { writer } = task;
    const premierTour = this.d.turns.length;
    const chrono = chronoEcriture('Scénario', this.d.turns.at(-1));
    const redaction = { guide: (await metaprompt()).text, compact: false };
    let res = await this.send(task, GEN_MSG, 'package', { chrono, redaction, progress: { total: 0 } });
    let html = res.html;
    let retried = false;
    let last: string | null = null;
    let recu: string[] = [];
    for (let i = 0; i < MAX_RETRIES && !this.stop; i++) {
      const p = parsePackage(html);
      const requested = /\[SUITE\]/i.test(res.text);
      const more = requested || res.cut;
      if (!more && packageComplete(p)) break;
      const restart = !p.scenes.length && !retried;
      // Une SUITE qui n'a rien apporté : la réponse semble terminée, on n'insiste pas
      if (!restart && !more && last === progressKey(p)) break;
      const progress = packageRetry(p, i + 1, res.cut, requested);
      log(`Package · ${progress.retry}`);
      // Le texte tel qu’il s’est affiché : la réponse développée y ajouterait des passages que personne n’a vus.
      recu = restart ? [] : [...recu, this.live?.text || res.text];
      if (restart) {
        retried = true;
        redaction.compact = false;
        this.status = 'ClipClap redemande le scénario entier…';
        res = await this.send(task, RETRY_MSG, 'package', { chrono: chronoEcriture('Réécriture'), redaction, progress });
        html = res.html;
        continue;
      }
      last = progressKey(p);
      this.status = `${writerName(writer)} poursuit le scénario…`;
      res = await this.send(task, SUITE_MSG, 'package', { chrono: chronoEcriture('Suite'), redaction, progress: { ...progress, recu } });
      html += `\n${res.html}`;
    }
    // Compter aussi la réponse remplacée par une relance. La relecture et la reprise d’import sont hors de cette boucle.
    const mesures = this.d.turns.slice(premierTour).flatMap((t) => (t.ecriture ? [t.ecriture] : []));
    const total = mesures.reduce((ms, tour) => ms + tour.dureeMs, 0);
    log(`Écriture du scénario · ${elapsed(0, total)} · ${mesures.length} demande${mesures.length > 1 ? 's' : ''}`);
    return html.replace(/<p>\s*\[SUITE\]\s*<\/p>/gi, '');
  }
}

export const draft = new DraftStore();
export { sleep };
