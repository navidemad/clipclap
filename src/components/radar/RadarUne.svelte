<script lang="ts">
import { FILTRES, type Ligne, RECENTE } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import type { ActionsRadar } from './actions';
import CarteVideo from './CarteVideo.svelte';

// Trois choix argumentés : le créateur doit pouvoir décider en moins d'une minute (docs/architecture/radar/06-consultation.md).
let { choix, visibles, pepites, actions }: { choix: Ligne[]; visibles: Ligne[]; pepites: number; actions: ActionsRadar } = $props();
// « Rien » a trois causes, et une seule se règle en élargissant les filtres (R06).
const comparables = $derived(radar.lignes.some((l) => l.score !== null));
const recentes = $derived(visibles.some((l) => l.heures <= RECENTE));
</script>

<section aria-labelledby="radarUne" class="grid gap-bloc">
  <div class={sectionHead}>
    <h2 id="radarUne" class="text-lg font-semibold">À adapter maintenant</h2>
    <p class="{hint} mr-auto">Une vidéo par chaîne, publiée depuis moins de trois jours : les pépites d’abord, puis les mieux placées du relevé</p>
    {#if pepites}<Button size="sm" variant="ghost" onclick={() => (radar.onglet = 'pepites')}>{pepites > 1 ? `Voir les ${pepites} pépites` : 'Voir la pépite'}</Button>{/if}
  </div>
  {#if choix.length}
    <div class="grid grid-cols-3 gap-cartes">
      {#each choix as l (l.video)}<CarteVideo ligne={l} {actions} />{/each}
    </div>
  {:else if !comparables}
    <p class={hint}>Aucune vidéo ne se détache encore. Il faut au moins 30 vidéos de 5 chaînes, dont la vitesse est connue, pour les comparer.</p>
  {:else if recentes}
    <p class={hint}>Aucune des vidéos affichées ne prend de l’avance en ce moment. Regarde le classement, ou reviens au prochain relevé.</p>
  {:else}
    <div class="flex flex-wrap items-center gap-3">
      <p class={hint}>Aucune vidéo de moins de trois jours ne correspond à tes filtres.</p>
      <Button size="sm" onclick={() => (radar.filtres = { ...FILTRES })}>Effacer les filtres</Button>
    </div>
  {/if}
</section>
