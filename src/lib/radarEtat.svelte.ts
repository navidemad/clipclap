import { analyser, type Filtres, type Radar, type Series, type Tri } from './radar';
import { type Analyse, analyserVideo } from './radarAnalyse';

export type EtatAnalyse = { etape: 'lecture' | 'ecriture' } | { resultat: Analyse; date: number } | { erreur: string };

// Le relevé et les choix d'affichage survivent à un aller-retour vers un projet.
class RadarEtat {
  data = $state<Radar | null>(null);
  attente = $state(false);
  erreur = $state('');
  filtres = $state<Filtres>({ langue: '', recherche: '', periode: '3j', masquerAdaptees: true });
  tri = $state<Tri>('vitesse');
  /** Relevés précédents gardés sur cet ordinateur, par vidéo. */
  series = $state<Series>({});
  suivies = $state<ReadonlySet<string>>(new Set());
  /** Vidéo dont la fiche est ouverte. */
  fiche = $state<string | null>(null);
  lignes = $derived(this.data ? analyser(this.data.rows, this.series) : []);
  /** Analyses ChatGPT par vidéo, gardées 30 jours dans radar.sqlite. Une seule à la fois. */
  analyses = $state<Record<string, EtatAnalyse>>({});
  private analyse: AbortController | null = null;

  async analyser(video: string) {
    const l = this.lignes.find((x) => x.video === video);
    if (!l || this.analyse) return;
    const controle = new AbortController();
    this.analyse = controle;
    const lignes = this.lignes;
    const langue = this.data?.profiles[l.auteur] ?? '';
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
    await Promise.all([this.lireHistorique(), this.lireAnalyses()]);
  }
  // L'historique enrichit le relevé : s'il manque, le classement reste lisible avec un seul intervalle.
  private async lireHistorique() {
    try {
      const ids = this.data?.rows.map((x) => x.video) ?? [];
      this.series = ids.length ? await window.studio.radar.historique(ids) : {};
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
      const ids = this.data?.rows.map((x) => x.video) ?? [];
      const gardees = ids.length ? await window.studio.radar.analyses(ids) : {};
      const analyses: Record<string, EtatAnalyse> = {};
      for (const [video, g] of Object.entries(gardees)) analyses[video] = { resultat: g.analyse, date: g.date };
      this.analyses = { ...analyses, ...this.analyses };
    } catch {}
  }
  async oublier() {
    try {
      await window.studio.radar.oublier();
      this.data = null;
      this.erreur = '';
      this.filtres = { langue: '', recherche: '', periode: '3j', masquerAdaptees: true };
    } catch {
      this.erreur = 'Impossible de retirer l’accès. Redémarre le Studio et réessaie.';
    }
  }
}
export const radar = new RadarEtat();
