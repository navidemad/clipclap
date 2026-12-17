<script lang="ts">
import { production } from '@/lib/production.svelte';

let { onview, compact = false }: { onview: (src: string, video: boolean) => void; compact?: boolean } = $props();
</script>
    <p class="mb-3 text-sm text-fg-muted">Compare les personnages, les accessoires et le cadrage d’une scène à l’autre. Clique pour agrandir.</p>
    <!-- Le clavier peut faire défiler la galerie avant de choisir une image. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="grid max-h-[58vh] {compact?'grid-cols-4':'grid-cols-[repeat(auto-fit,minmax(168px,1fr))]'} gap-3 overflow-y-auto p-1" role="group" tabindex="0" aria-label="Images du film">
      {#each production.jobs.filter(j=>j.kind==='image' && j.group!=='char' && production.ready[j.out]) as j (j.id)}
        <button type="button" class="grid content-start gap-1 text-left text-xs hover:text-link" onclick={()=>onview(production.urls[j.out],false)}>
          <img class="aspect-[9/16] w-full max-h-[50vh] rounded-md bg-sunk object-contain" src={production.urls[j.out]} alt="" />
          {j.label}
        </button>
      {:else}
        <p>Ce film ne contient pas d’image de départ.</p>
      {/each}
    </div>
