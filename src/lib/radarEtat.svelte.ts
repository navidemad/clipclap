import { analyser, type Filtres, type Radar, type Series, type Tri } from './radar';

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
    await this.lireHistorique();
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
