import { analyser, type Filtres, type Radar, type Tri } from './radar';

// Le relevé et les choix d'affichage survivent à un aller-retour vers un projet.
class RadarEtat {
  data = $state<Radar | null>(null);
  attente = $state(false);
  erreur = $state('');
  filtres = $state<Filtres>({ langue: '', recherche: '', periode: '3j', masquerAdaptees: true });
  tri = $state<Tri>('vitesse');
  lignes = $derived(this.data ? analyser(this.data.rows) : []);

  async lire(file?: File) {
    if (this.attente) return;
    this.attente = true;
    this.erreur = '';
    try {
      if (file && file.size > 512) throw Error();
      this.data = await window.studio.radar.lire(file ? (await file.text()).trim() : undefined);
    } catch {
      this.erreur = 'Vérifie ta connexion et ton fichier .radar, puis réessaie.';
    } finally {
      this.attente = false;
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
