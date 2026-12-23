import { type Archive, analyser, FILTRES, type Filtres, nouvelles as nouvellesDepuis, type Radar, type Series, type Tri } from './radar';
import { type Analyse, analyserVideo, lireLegendes } from './radarAnalyse';
import { aLire, conceptsConnus, type Lecture, PAR_DEMANDE } from './radarLecture';
import { pepites, reperes, themes } from './radarTendances';

/** Avancement de la lecture des légendes : vidéos lues dans cette série de demandes, sur le total à lire. */
export type EtatLecture = { lues: number; total: number } | { erreur: string; lues: number };
export type EtatAnalyse = { etape: 'lecture' | 'ecriture' } | { resultat: Analyse; date: number } | { erreur: string };

// Le pont borne chaque demande à 300 vidéos ; l'archive en compte davantage.
async function parLots<T>(ids: string[], lire: (lot: string[]) => Promise<Record<string, T>>) {
  const lots: Promise<Record<string, T>>[] = [];
  for (let i = 0; i < ids.length; i += 300) lots.push(lire(ids.slice(i, i + 300)));
  return Object.assign({}, ...(await Promise.all(lots))) as Record<string, T>;
}

// Le relevé et les choix d'affichage survivent à un aller-retour vers un projet.
class RadarEtat {
  data = $state<Radar | null>(null);
  attente = $state(false);
  erreur = $state('');
  filtres = $state<Filtres>({ ...FILTRES });
  tri = $state<Tri>('vitesse');
  /** Relevés précédents gardés sur cet ordinateur, par vidéo. */
  series = $state<Series>({});
  suivies = $state<ReadonlySet<string>>(new Set());
  /** Vidéo dont la fiche est ouverte. */
  fiche = $state<string | null>(null);
  /** Vidéos des 30 derniers jours, y compris celles sorties du relevé : le collecteur ne rend que les dernières de chaque chaîne. */
  archive = $state.raw<Archive>({ profiles: {}, rows: [] });
  /** Relevé d'abord, puis l'archive : une vidéo présente dans les deux garde sa mesure du relevé. */
  private rows = $derived.by(() => {
    const presentes = new Set(this.data?.rows.map((x) => x.video));
    return [...(this.data?.rows ?? []), ...this.archive.rows.filter((x) => !presentes.has(x.video))];
  });
  /** Langue de chaque chaîne, même retirée de la collecte depuis. */
  profiles = $derived({ ...this.archive.profiles, ...this.data?.profiles });
  reperes = $derived(reperes(this.rows, this.series));
  lignes = $derived(this.data ? analyser(this.data.rows, this.series, this.reperes) : []);
  /** Vidéos sorties du relevé : leur dernière mesure reste lisible, mais ne se classe plus avec celles d'aujourd'hui. */
  sorties = $derived(
    this.data
      ? analyser(this.rows.slice(this.data.rows.length), this.series, this.reperes).map((l) => ({ ...l, score: null, raisons: [] }))
      : [],
  );
  toutes = $derived([...this.lignes, ...this.sorties]);
  estSortie = $derived(new Set(this.sorties.map((l) => l.video)));
  /** Analyses ChatGPT par vidéo, gardées 30 jours dans radar.sqlite. Une seule à la fois. */
  analyses = $state<Record<string, EtatAnalyse>>({});
  private analyse: AbortController | null = null;
  /** Lectures des légendes par ChatGPT, gardées 30 jours dans radar.sqlite. */
  lectures = $state<Record<string, Lecture>>({});
  lecture = $state<EtatLecture | null>(null);
  themes = $derived(this.data ? themes(this.rows, this.lectures, this.reperes, Date.parse(this.data.date)) : []);
  pepites = $derived(this.data ? pepites(this.lignes, this.reperes, this.themes, this.sorties, Date.parse(this.data.date)) : []);
  private lecteur: AbortController | null = null;
  /** Visite précédente du Radar, lue une fois par session : elle ne bouge pas quand le relevé s'actualise. */
  visite = $state<number | null>(null);
  private visiteLue = false;
  /** Heure de première réception de chaque vidéo, gardée 30 jours dans radar.sqlite. */
  apparitions = $state<Record<string, number>>({});
  nouvelles = $derived(nouvellesDepuis(this.apparitions, this.visite));
  restantes = $derived(this.data ? aLire(this.lignes, this.lectures, this.data.profiles) : []);

  /**
   * Lit les légendes sans lecture, par demandes de 40 vidéos. Chaque demande réussie est gardée aussitôt :
   * un arrêt ou une erreur ne fait perdre que la demande en cours, et la reprise repart des vidéos restantes.
   */
  async lireLegendes() {
    if (this.lecteur || !this.restantes.length) return;
    const controle = new AbortController();
    this.lecteur = controle;
    const total = this.restantes.length;
    let lues = 0;
    // Une vidéo que ChatGPT a sautée reste à lire au prochain clic, sans relancer la même demande en boucle.
    const essayees = new Set<string>();
    this.lecture = { lues, total };
    try {
      for (;;) {
        const lot = this.restantes.filter((v) => !essayees.has(v.video)).slice(0, PAR_DEMANDE);
        if (!lot.length) break;
        const lu = await lireLegendes(lot, conceptsConnus(Object.values(this.lectures)), controle.signal);
        for (const v of lot) essayees.add(v.video);
        lues += lot.length;
        try {
          const gardees = await window.studio.radar.garderLectures($state.snapshot(lu));
          for (const [video, g] of Object.entries(gardees)) lu[video] = g.lecture;
        } catch {}
        this.lectures = { ...this.lectures, ...lu };
        this.lecture = { lues: Math.min(lues, total), total };
      }
      this.lecture = null;
    } catch (e) {
      this.lecture = controle.signal.aborted ? null : { erreur: e instanceof Error ? e.message : 'Lecture impossible. Réessaie.', lues };
    } finally {
      this.lecteur = null;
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
        const gardee = await window.studio.radar.garderAnalyse(video, $state.snapshot(resultat));
        this.analyses[video] = { resultat: gardee.analyse, date: gardee.date };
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
    await Promise.all([this.lireHistorique(), this.lireAnalyses(), this.lireLectures(), this.lireMemoire()]);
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
  private ids() {
    return this.rows.map((x) => x.video);
  }
  // L'historique enrichit le relevé : s'il manque, le classement reste lisible avec un seul intervalle.
  private async lireHistorique() {
    try {
      this.series = await parLots(this.ids(), (lot) => window.studio.radar.historique(lot));
      this.suivies = new Set(await window.studio.radar.suivies());
    } catch {
      this.series = {};
    }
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
      this.erreur =
        e instanceof Error && e.message.startsWith('Tu suis') ? e.message : 'Suivi impossible. Redémarre le Studio et réessaie.';
    }
  }
  // Les analyses gardées s'ajoutent sans masquer celle en cours ou plus récente de cette session.
  private async lireAnalyses() {
    try {
      const gardees = await parLots(this.ids(), (lot) => window.studio.radar.analyses(lot));
      const analyses: Record<string, EtatAnalyse> = {};
      for (const [video, g] of Object.entries(gardees)) analyses[video] = { resultat: g.analyse, date: g.date };
      this.analyses = { ...analyses, ...this.analyses };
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
    } catch {
      this.erreur = 'Impossible de retirer l’accès. Redémarre le Studio et réessaie.';
    }
  }
}
export const radar = new RadarEtat();
