<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import { FILTRES } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import type { Serie } from '@/lib/radarSeries';
import { hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import type { ActionsRadar } from './actions';
import CarteSerie from './CarteSerie.svelte';

// Le premier écran du Radar : des histoires qui tiennent sur plusieurs parties, prêtes à être reprises.
let { liste, actions }: { liste: Serie[]; actions: ActionsRadar } = $props();
const PAGE = 9;
let limite = $state(PAGE);
const DEBUTS = 6;
let tousDebuts = $state(false);
const suivies = $derived(liste.filter((s) => !s.debut));
const debuts = $derived(liste.filter((s) => s.debut));
const cherche = $derived(!!radar.lecture && 'total' in radar.lecture);
</script>

<section aria-labelledby="radarSeries" class="grid gap-bloc">
  <div class={sectionHead}>
    <h2 id="radarSeries" class="flex items-center gap-2 text-lg font-semibold"><Clapperboard size={20} aria-hidden="true" class="text-link" />Séries à reprendre</h2>
    <p class={hint}>Histoires en plusieurs parties, les plus vues par partie d’abord. ChatGPT les réunit d’après les textes : vérifie sur TikTok avant de te lancer.</p>
  </div>
  {#if suivies.length}
    <div class="grid grid-cols-3 gap-cartes">
      {#each suivies.slice(0, limite) as s (s.cle)}<CarteSerie serie={s} {actions} />{/each}
    </div>
    {#if suivies.length > limite}<Button size="sm" class="justify-self-start" onclick={() => (limite += PAGE)}>Voir plus de séries ({suivies.length - limite} {suivies.length - limite > 1 ? 'restantes' : 'restante'})</Button>{/if}
  {:else if radar.seriesReperees.length}
    <div class="flex flex-wrap items-center gap-3">
      <p>Aucune série à plusieurs parties ne correspond à tes filtres.</p>
      <Button size="sm" onclick={() => (radar.filtres = { ...FILTRES })}>Effacer les filtres</Button>
    </div>
  {:else if !cherche}
    <p>{Object.keys(radar.lectures).length ? 'Aucune série repérée parmi les vidéos lues. Lis-en d’autres pour élargir la recherche.' : 'Lance la recherche : le relevé ne contient que des chiffres, il faut lire les vidéos pour savoir lesquelles se suivent.'}</p>
  {/if}
</section>

{#if debuts.length}
  <section aria-labelledby="radarDebuts" class="grid gap-bloc">
    <div class={sectionHead}>
      <h2 id="radarDebuts" class="text-lg font-semibold">Une seule partie pour l’instant</h2>
      <p class={hint}>Une partie 1 dont le Radar n’a pas encore vu la suite. Pour prendre de l’avance, sans preuve que le public revient.</p>
    </div>
    <div class="grid grid-cols-3 gap-cartes">
      {#each tousDebuts ? debuts : debuts.slice(0, DEBUTS) as s (s.cle)}<CarteSerie serie={s} {actions} />{/each}
    </div>
    {#if debuts.length > DEBUTS}<Button size="sm" class="justify-self-start" onclick={() => (tousDebuts = !tousDebuts)}>{tousDebuts ? 'Montrer les six premières' : `Voir les ${debuts.length} parties 1`}</Button>{/if}
  </section>
{/if}
