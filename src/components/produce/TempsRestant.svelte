<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import { estimerLot } from '@/lib/mediaProgress';
import { elapsed } from '@/lib/text';

// Combien de temps encore pour ce lot. Toujours « environ » : la barre avance sans afficher de pourcentage.
let {
  recus,
  departs,
  aVenir,
  mesure,
  video,
  depuis,
}: Omit<Parameters<typeof estimerLot>[0], 'ecoules'> & {
  departs: number[] /** Départ du lot : le temps écoulé se lit au bout de la barre. */;
  depuis?: number;
} = $props();
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
const estimation = $derived(estimerLot({ recus, aVenir, mesure, video, ecoules: departs.map((d) => Math.max(0, now - d)) }));
const total = $derived(recus + departs.length + aVenir);
</script>

{#if estimation}
  <div class="flex min-w-fit flex-1 items-center gap-3 text-sm" role="group" aria-label="Temps restant">
    <Loader2 size={16} class="shrink-0 animate-spin text-info" aria-hidden="true" />
    {#if estimation.texte}<span class="shrink-0 font-semibold tabular-nums">{estimation.texte}</span>{/if}
    <span class="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-sunk" role="progressbar" aria-label="Fichiers reçus" aria-valuemin={0} aria-valuemax={total} aria-valuenow={recus}
      aria-valuetext="{recus} sur {total}{estimation.texte ? `. ${estimation.texte}` : ''}">
      <span class="block h-full rounded-full bg-info" style:width="{estimation.part * 100}%"></span>
    </span>
    {#if depuis}<span class="shrink-0 tabular-nums">Lot commencé il y a {elapsed(depuis, now)}</span>{/if}
  </div>
{/if}
