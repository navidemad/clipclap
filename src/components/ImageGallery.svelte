<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import type { Snippet } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import AvisImage from './AvisImage.svelte';
import BandeImages from './BandeImages.svelte';
import JobActions from './JobActions.svelte';
import Relecture from './produce/Relecture.svelte';
import Storyboard from './StoryboardDialog.svelte';
import Button from './ui/Button.svelte';

// Les images à valider, en grand et sur une seule ligne. `compact` : la même revue dans une fenêtre, en grille.
let {
  onview,
  compact = false,
  children,
}: { onview: (src: string, video: boolean, imageKey?: string) => void; compact?: boolean; children?: Snippet } = $props();
const images = $derived(production.jobs.filter((j) => j.kind === 'image' && j.group !== 'char' && production.ready[j.out]));
const titres = $derived(new Map(production.pkg?.scenes.map((s) => [s.n, s.title])));
const nom = (j: Job) => (j.group === 'mini' ? 'Miniature' : `Scène ${j.n}`);
</script>

{#snippet vue(j: Job, taille: string)}
  <button type="button" class="block" aria-label="Agrandir : {j.label}" onclick={() => onview(production.urls[j.out], false, j.out)}>
    <img class="{taille} rounded-md bg-sunk object-contain" src={production.urls[j.out]} alt="" />
  </button>
{/snippet}
{#snippet legende(j: Job)}
  <p class="min-w-0 flex-1 truncate text-sm" title={titres.get(j.n ?? 0)}><b class="font-semibold">{nom(j)}</b>{#if j.group === 'scene'}<span class="text-fg-muted">{` · ${titres.get(j.n ?? 0) ?? ''}`}</span>{/if}</p>
{/snippet}

{#if compact}
  <div class="mb-3"><Relecture /></div>
  <!-- Le clavier peut faire défiler la galerie avant de choisir une image. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="grid max-h-[58vh] grid-cols-4 gap-3 overflow-y-auto p-1" role="group" tabindex="0" aria-label="Images du film">
    {#each images as j (j.id)}
      <div class="grid min-w-0 content-start gap-1">{@render vue(j, 'aspect-[9/16] w-full')}{@render legende(j)}<AvisImage job={j} /></div>
    {:else}<p>Ce film ne contient pas d’image de départ.</p>{/each}
  </div>
{:else}
  <Relecture />
  <BandeImages label="Images du film" precision={images.some((j) => j.group === 'mini') ? 'miniature comprise' : ''}>
    {#snippet entete()}
      {@render children?.()}
      <span class="grow"></span>
      <Storyboard />
      <Button size="sm" disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={() => production.saveAll()}><Copy size={16} aria-hidden="true" />{production.jobs.some((j) => j.kind === 'video' && production.ready[j.out]) ? 'Copier les images et vidéos' : 'Copier les images'}</Button>
    {/snippet}
    {#each images as j (j.id)}
      <article class="grid w-min content-start gap-2" aria-label={j.label}>
        {@render vue(j, 'aspect-[9/16] h-[51dvh] max-w-none')}
        <JobActions job={j} awaitingResult={false} forme="menu">{@render legende(j)}</JobActions>
        <AvisImage job={j} />
      </article>
    {:else}<p>Ce film ne contient pas d’image de départ.</p>{/each}
  </BandeImages>
{/if}
