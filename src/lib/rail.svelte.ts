/* La barre latérale : large par défaut, réduite à la demande. Le choix tient à l'écran de ce poste, pas au travail :
   il reste hors de `settings`, donc des sauvegardes, et ne bloque pas une restauration sur un profil neuf. */
import { innerWidth } from 'svelte/reactivity/window';

const CLE = 'rail';
/** Sous cette largeur, la barre large prendrait sa place aux images : réduite tant que rien n'est choisi. */
const LARGEUR = 1440;

export const reduitParDefaut = (choix: unknown, largeur: number) => (typeof choix === 'boolean' ? choix : largeur < LARGEUR);

/** Hauteur d'un film et d'un intitulé de section, écarts compris : `RailFilm` et `RailFilms` les dessinent. */
const PLACES = { large: { film: 64, intitule: 44, max: 8 }, reduit: { film: 132, intitule: 28, max: 5 } };
/** Autant de films entiers que la hauteur libre en contient : les commandes du bas ne défilent jamais. */
export function placesDuRail(hauteur: number, reduit: boolean, sections = 1) {
  const { film, intitule, max } = PLACES[reduit ? 'reduit' : 'large'];
  return Math.max(0, Math.min(max, Math.floor((hauteur - sections * intitule) / film)));
}

class Rail {
  private choix = $state<boolean>();
  reduit = $derived(reduitParDefaut(this.choix, innerWidth.current ?? LARGEUR));

  async charger() {
    const { rail } = (await window.studio.stockage.lire(CLE)) as { rail?: { reduit?: unknown } };
    this.choix = typeof rail?.reduit === 'boolean' ? rail.reduit : undefined;
  }
  basculer() {
    this.choix = !this.reduit;
    // Sans cette trace, la barre reprend simplement sa largeur par défaut au prochain lancement.
    void window.studio.stockage.ecrire({ [CLE]: { reduit: this.choix } }).catch(() => {});
  }
}
export const rail = new Rail();
