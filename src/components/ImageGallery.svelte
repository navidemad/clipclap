<script lang="ts">
import { production } from '@/lib/production.svelte';
import AvisImage from './AvisImage.svelte';
import JobActions from './JobActions.svelte';
import Relecture from './produce/Relecture.svelte';
import Storyboard from './StoryboardDialog.svelte';
import Button from './ui/Button.svelte';

let { onview, compact = false }: { onview: (src: string, video: boolean, imageKey?: string) => void; compact?: boolean } = $props();
</script>
    <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-sm text-fg-muted">Compare les personnages, les accessoires et le cadrage d’une scène à l’autre. Clique pour agrandir.</p>
    {#if !compact}<div class="flex gap-2"><Storyboard/><Button size="sm" disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={()=>production.saveAll()}>{production.jobs.some(j=>j.kind==='video'&&production.ready[j.out])?'Copier les images et vidéos':'Copier les images'}</Button></div>{/if}</div>
    <div class={compact ? 'mb-3' : ''}><Relecture /></div>
    <!-- Le clavier peut faire défiler la galerie avant de choisir une image. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="grid {compact?'max-h-[58vh] grid-cols-4 overflow-y-auto':'grid-cols-[repeat(auto-fill,minmax(168px,1fr))]'} gap-3 p-1 {compact ? '' : '-mx-1'}" role="group" tabindex="0" aria-label="Images du film">
      {#each production.jobs.filter(j=>j.kind==='image' && j.group!=='char' && production.ready[j.out]) as j (j.id)}
        <div class="grid min-w-0 content-start gap-1"><button type="button" class="grid content-start gap-1 text-left text-xs hover:text-link" onclick={()=>onview(production.urls[j.out],false,j.out)}>
          <img class="aspect-[9/16] w-full max-h-[50vh] rounded-md bg-sunk object-contain" src={production.urls[j.out]} alt="" />
          {j.label}
        </button>
        <AvisImage job={j} />
        {#if !compact}<details><summary class="cursor-pointer text-sm text-link">Modifier<span class="sr-only">{` · ${j.label}`}</span></summary>
          <JobActions job={j} awaitingResult={false}/>
        </details>{/if}</div>
      {:else}
        <p>Ce film ne contient pas d’image de départ.</p>
      {/each}
    </div>
