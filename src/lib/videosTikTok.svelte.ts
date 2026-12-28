import { compteTikTok } from './compteTikTokEtat.svelte';
import { type ChoixTikTok, relierVideos } from './liensTikTok';
import { projects } from './production.svelte';
import { type RetourTikTok, retoursSerie } from './retoursTikTok';
import type { Bible } from './serie';

/** Clé des réponses du créateur, sur ce poste seulement : comme le compte TikTok, elles ne suivent aucune sauvegarde. */
const CLE = 'videosTikTok';

/** Les vidéos du compte et les films de ClipClap qui sont derrière. Tout se recalcule : seules les réponses du créateur s'enregistrent. */
class VideosTikTok {
  choix = $state.raw<ChoixTikTok>({});
  films = $derived(projects.list.filter((p) => p.key.startsWith('pkg:')));
  analyses = $derived(compteTikTok.etat?.bilan?.analyses ?? {});
  liens = $derived(
    relierVideos(
      (compteTikTok.etat?.releve?.videos ?? []).filter((v) => this.analyses[v.id]),
      this.films,
      this.choix,
    ),
  );

  async charger() {
    const { [CLE]: choix } = await window.studio.stockage.lire(CLE);
    this.choix = (choix as ChoixTikTok) ?? {};
  }
  /** `film` vide : cette vidéo ne vient pas de ClipClap. */
  async choisir(video: string, film: string) {
    const choix = { ...this.choix, [video]: film };
    await window.studio.stockage.ecrire({ [CLE]: choix });
    this.choix = choix;
  }
  async oublier() {
    this.choix = {};
    await window.studio.stockage.retirer(CLE);
  }
  retours(bible: Pick<Bible, 'nom' | 'episode'>): RetourTikTok[] {
    return retoursSerie(bible, projects.list, this.liens, this.analyses);
  }
}
export const videosTikTok = new VideosTikTok();
