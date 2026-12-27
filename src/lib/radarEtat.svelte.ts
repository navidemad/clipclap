import { type Archive, analyser, FILTRES, type Filtres, nouvelles as nouvellesDepuis, type Radar, type Series, type Tri } from './radar';
import { type Analyse, analyserVideo, lireLegendes, lireTextes } from './radarAnalyse';
import {
  aChercher,
  aLire,
  completer,
  conceptsConnus,
  type Lecture,
  PAR_CLIC,
  PAR_DEMANDE,
  sansTexte,
  seriesConnues,
  type Texte,
} from './radarLecture';
import { series as seriesDe } from './radarSeries';
import { pepites, reperes, themes } from './radarTendances';

/** Avancement d'une recherche de séries : textes ouverts sur TikTok, puis vidéos lues par ChatGPT, sur le total du clic. */
export type EtatLecture = { etape: 'textes' | 'chatgpt'; lues: number; total: number } | { erreur: string; lues: number };
export type EtatAnalyse = { etape: 'lecture' | 'ecriture' } | { resultat: Analyse; date: number } | { erreur: string };

// Le pont borne chaque demande à 300 vidéos ; l'archive en compte davantage.
async function parLots<T>(ids: string[], lire: (lot: string[]) => Promise<Record<string, T>>) {
  const lots: Promise<Record<string, T>>[] = [];
  for (let i = 0; i < ids.length; i += 300) lots.push(lire(ids.slice(i, i + 300)));
  return Object.assign({}, ...(await Promise.all(lots))) as Record<string, T>;
}

export type OngletRadar = 'series' | 'videos' | 'pepites' | 'concepts' | 'suivies' | 'chaines';
/** Le collecteur passe toutes les 4 h. C'est aussi l'absence à partir de laquelle revenir compte pour une nouvelle visite. */
export const PASSAGE = 4 * 3600000;

// Le relevé et les choix d'affichage survivent à un aller-retour vers un projet.
class RadarEtat {
  data = $state.raw<Radar | null>(null);
  attente = $state(false);
  erreur = $state('');
  filtres = $state<Filtres>({ ...FILTRES });
  tri = $state<Tri>('vitesse');
  onglet = $state<OngletRadar>('series');
  // Comme le relevé, l’historique est remplacé en bloc. Suivre chaque compteur ralentit les comparaisons entre vidéos.
  series = $state.raw<Series>({});
  suivies = $state<ReadonlySet<string>>(new Set());
  /** Vidéo dont la fiche est ouverte. */
  fiche = $state<string | null>(null);
  /** Vidéos des 30 derniers jours, y compris celles sorties du relevé : le collecteur ne rend que les dernières de chaque chaîne. */
  archive = $state.raw<Archive>({ profiles: {}, rows: [] });
  /** Relevé d'abord, puis l'archive : une vidéo présente dans les deux garde sa mesure du relevé. */
  private rows = $derived.by(() => {
    const presentes = new Set(this.data?.rows.map((x) => x.video));
    return [...(this.data?.rows ?? []), ...this.archive.rows.filter((x) => !presentes.has(x.video))].map((x) =>
      completer(x, this.textes[x.video]),
    );
  });
  /** Langue de chaque chaîne, même retirée de la collecte depuis. */
  profiles = $derived({ ...this.archive.profiles, ...this.data?.profiles });
  reperes = $derived(reperes(this.rows, this.series));
  lignes = $derived(this.data ? analyser(this.rows.slice(0, this.data.rows.length), this.series, this.reperes) : []);
  /** Vidéos sorties du relevé : leur dernière mesure reste lisible, mais ne se classe plus avec celles d'aujourd'hui. */
  sorties = $derived(this.data ? analyser(this.rows.slice(this.data.rows.length), this.series, this.reperes, 'archive') : []);
  toutes = $derived([...this.lignes, ...this.sorties]);
  sansFiche = $derived.by(() => {
    const visibles = new Set(this.toutes.map((l) => l.video));
    return [...this.suivies].filter((video) => !visibles.has(video));
  });
  estSortie = $derived(new Set(this.sorties.map((l) => l.video)));
  /** Analyses ChatGPT par vidéo, gardées 30 jours dans radar.sqlite. Une seule à la fois. */
  analyses = $state<Record<string, EtatAnalyse>>({});
  private analyse: AbortController | null = null;
  /** Textes lus sur TikTok à la demande, gardés 30 jours dans radar.sqlite : le relevé n'a que des compteurs. */
  textes = $state.raw<Record<string, Texte>>({});
  /** Vidéos que TikTok a refusées depuis l'ouverture de l'app : les redemander à chaque clic bloquerait les suivantes. */
  private refusees = $state.raw<ReadonlySet<string>>(new Set());
  /** Lectures des légendes par ChatGPT, gardées 30 jours dans radar.sqlite. */
  lectures = $state<Record<string, Lecture>>({});
  lecture = $state<EtatLecture | null>(null);
  themes = $derived(this.data ? themes(this.rows, this.lectures, this.reperes, Date.parse(this.data.date)) : []);
  pepites = $derived(this.data ? pepites(this.lignes, this.reperes, this.themes, this.sorties, Date.parse(this.data.date)) : []);
  private lecteur: AbortController | null = null;
  /** Visite précédente du Radar. Elle ne bouge pas sous les yeux : seule une vraie absence en ouvre une nouvelle. */
  visite = $state<number | null>(null);
  private visiteLue = false;
  /** Dernier moment où l'écran était visible. */
  private vu = 0;
  /** Heure de première réception de chaque vidéo, gardée 30 jours dans radar.sqlite. */
  apparitions = $state<Record<string, number>>({});
  nouvelles = $derived(nouvellesDepuis(this.apparitions, this.visite));
  restantes = $derived(this.data ? aChercher(this.toutes, this.lectures, this.textes).filter((l) => !this.refusees.has(l.video)) : []);
  seriesReperees = $derived(this.data ? seriesDe(this.toutes, this.lectures, this.series, Date.parse(this.data.date)) : []);

  /**
   * Cherche des séries parmi les prochaines vidéos : leur texte sur TikTok, puis leur lecture par ChatGPT, 40 à la fois.
   * Chaque texte et chaque demande réussie sont gardés aussitôt : un arrêt ne fait perdre que ce qui est en cours.
   */
  async lireLegendes() {
    if (this.lecteur || !this.restantes.length) return;
    const controle = new AbortController();
    this.lecteur = controle;
    // La liste se fige au clic : une vidéo sautée par ChatGPT, ou la suite de l'archive, attend le clic suivant.
    const choisies = new Set(this.restantes.slice(0, PAR_CLIC).map((l) => l.video));
    let lues = 0;
    try {
      const joignable = await this.lireTextesManquants(choisies, controle.signal);
      const liste = aLire(
        this.toutes.filter((l) => choisies.has(l.video)),
        this.lectures,
        this.profiles,
        this.textes,
      );
      if (!joignable && !liste.length) throw new Error('TikTok ne donne plus les textes des vidéos. Réessaie dans quelques heures.');
      const total = liste.length;
      while (lues < total) {
        this.lecture = { etape: 'chatgpt', lues, total };
        const lot = liste.slice(lues, lues + PAR_DEMANDE);
        const lu = await lireLegendes(
          lot,
          conceptsConnus(Object.values(this.lectures)),
          controle.signal,
          seriesConnues(lot, this.toutes, this.lectures),
        );
        lues += lot.length;
        try {
          const gardees = await window.studio.radar.garderLectures($state.snapshot(lu));
          for (const [video, g] of Object.entries(gardees)) lu[video] = g.lecture;
        } catch {}
        this.lectures = { ...this.lectures, ...lu };
      }
      this.lecture = null;
    } catch (e) {
      this.lecture = controle.signal.aborted ? null : { erreur: e instanceof Error ? e.message : 'Lecture impossible. Réessaie.', lues };
    } finally {
      this.lecteur = null;
    }
  }
  /** Rend faux si TikTok a cessé de répondre. Les textes déjà reçus servent quand même. */
  private async lireTextesManquants(choisies: ReadonlySet<string>, signal: AbortSignal) {
    const manquantes = this.toutes.filter((l) => choisies.has(l.video) && sansTexte(l, this.textes[l.video]));
    if (!manquantes.length) return true;
    const recus: Record<string, Texte> = {};
    const refus = new Set<string>();
    const total = manquantes.length;
    let lues = 0;
    this.lecture = { etape: 'textes', lues, total };
    try {
      const joignable = await lireTextes(manquantes, this.profiles, signal, (video, texte) => {
        this.lecture = { etape: 'textes', lues: ++lues, total };
        if (!texte) return void refus.add(video);
        recus[video] = texte;
        void window.studio.radar.garderTextes({ [video]: texte }).catch(() => {});
      });
      // Un blocage de TikTok ne dit rien de ces vidéos : elles restent à lire. Seul un refus isolé les écarte.
      if (joignable) this.refusees = new Set([...this.refusees, ...refus]);
      return joignable;
    } finally {
      // Une seule mise à jour : chaque texte ferait recalculer tout le Radar.
      this.textes = { ...this.textes, ...recus };
    }
  }
  arreterLecture() {
    this.lecteur?.abort();
  }

  async analyser(video: string) {
    const l = this.toutes.find((x) => x.video === video);
    if (!l || this.analyse) return;
    const controle = new AbortController();
    this.analyse = controle;
    const lignes = this.lignes;
    const langue = this.profiles[l.auteur] ?? '';
    try {
      const resultat = await analyserVideo(l, lignes, langue, controle.signal, (etape) => (this.analyses[video] = { etape }));
      this.analyses[video] = { resultat, date: Date.now() };
      // L'analyse reste affichée même si l'historique est indisponible : elle sera seulement perdue à la fermeture.
      try {
        // Ne pas remplacer l'analyse affichée : la fiche se recréerait et perdrait les pistes cochées entre-temps.
        await window.studio.radar.garderAnalyse(video, $state.snapshot(resultat));
      } catch {}
    } catch (e) {
      if (controle.signal.aborted) delete this.analyses[video];
      else this.analyses[video] = { erreur: e instanceof Error ? e.message : 'Analyse impossible. Réessaie.' };
    } finally {
      this.analyse = null;
    }
  }
  arreterAnalyse() {
    this.analyse?.abort();
  }

  /** L'écran s'ouvre ou revient au premier plan : on ne choisit pas sur les chiffres de la veille. */
  revenir() {
    const maintenant = Date.now();
    const absence = this.vu > 0 && maintenant - this.vu >= PASSAGE;
    this.vu = maintenant;
    if (absence) this.visiteLue = false;
    if (absence || !this.data || maintenant - Date.parse(this.data.date) >= PASSAGE) return this.lire();
  }
  /** L'écran est encore visible, ou vient de cesser de l'être. */
  voir() {
    this.vu = Date.now();
  }

  async lire(file?: File) {
    if (this.attente) return;
    this.attente = true;
    this.erreur = '';
    try {
      if (file && file.size > 512) throw Error();
      this.data = await window.studio.radar.lire(file ? (await file.text()).trim() : undefined);
    } catch {
      this.erreur = 'Vérifie ta connexion et ton fichier .radar, puis réessaie.';
      return;
    } finally {
      this.attente = false;
    }
    await this.lireArchive();
    await this.lireTextesGardes();
    await Promise.all([this.lireHistorique(), this.lireLectures(), this.lireMemoire()]);
  }
  // Sans archive, le Radar se limite au relevé du moment : ni pépites ni tendances, mais le classement reste là.
  private async lireArchive() {
    if (!this.data) return;
    try {
      this.archive = await window.studio.radar.archive();
    } catch {
      this.archive = { profiles: {}, rows: [] };
    }
  }
  // Sans ces textes, le Radar garde ses chiffres : la recherche de séries les relira.
  private async lireTextesGardes() {
    try {
      this.textes = {
        ...(await parLots(
          this.ids().filter((id) => !this.textes[id]),
          (lot) => window.studio.radar.textes(lot),
        )),
        ...this.textes,
      };
    } catch {}
  }
  private ids() {
    return this.rows.map((x) => x.video);
  }
  // L'historique enrichit le relevé : s'il manque, le classement reste lisible avec un seul intervalle.
  private async lireHistorique() {
    try {
      this.series = await parLots(this.ids(), (lot) => window.studio.radar.historique(lot));
    } catch {
      this.series = {};
    }
    try {
      this.suivies = new Set(await window.studio.radar.suivies());
    } catch {}
  }
  async suivre(video: string) {
    const oui = !this.suivies.has(video);
    try {
      await window.studio.radar.suivre(video, oui);
      const suite = new Set(this.suivies);
      if (oui) suite.add(video);
      else suite.delete(video);
      this.suivies = suite;
    } catch (e) {
      this.erreur = e instanceof Error && e.message.startsWith('Tu suis') ? e.message : 'Suivi impossible. Redémarre ClipClap et réessaie.';
    }
  }
  // Les analyses gardées s'ajoutent sans masquer celle en cours ou plus récente de cette session.
  async lireAnalyse(video: string) {
    if (this.analyses[video]) return;
    try {
      const g = (await window.studio.radar.analyses([video]))[video];
      if (g && !this.analyses[video]) this.analyses[video] = { resultat: g.analyse, date: g.date };
    } catch {}
  }
  // Sans mémoire, le Radar reste consultable : il ne signale simplement aucune nouveauté.
  private async lireMemoire() {
    // Une visite ne compte qu'avec un relevé lu : sinon, ouvrir l'écran avant de choisir son accès ferait passer
    // pour nouvelle chaque vidéo du premier relevé.
    if (!this.data) return;
    try {
      if (!this.visiteLue) {
        this.visiteLue = true;
        this.visite = await window.studio.radar.visiter();
      }
      const ids = this.data?.rows.map((x) => x.video) ?? [];
      this.apparitions = ids.length ? await window.studio.radar.apparitions(ids) : {};
    } catch {
      this.apparitions = {};
    }
  }
  private async lireLectures() {
    try {
      const gardees = await parLots(this.ids(), (lot) => window.studio.radar.lectures(lot));
      const lectures: Record<string, Lecture> = {};
      for (const [video, g] of Object.entries(gardees)) lectures[video] = g.lecture;
      this.lectures = { ...lectures, ...this.lectures };
    } catch {}
  }
  async oublier() {
    try {
      await window.studio.radar.oublier();
      this.data = null;
      this.erreur = '';
      this.filtres = { ...FILTRES };
      this.lectures = {};
      this.textes = {};
    } catch {
      this.erreur = 'Impossible de retirer l’accès. Redémarre ClipClap et réessaie.';
    }
  }
}
export const radar = new RadarEtat();
