<script lang="ts">
import FileVideo from '@lucide/svelte/icons/file-video';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import Play from '@lucide/svelte/icons/play';
import { onMount } from 'svelte';
import type { Depart } from '@/lib/creation';
import Vignette from './Vignette.svelte';

// Quatre façons de commencer, à égalité : chaque vignette montre ce qu’on apporte, pas une décoration.
let { busy, onchoisir, onvideo }: { busy?: string; onchoisir: (depart: Depart) => void; onvideo: (file: File) => void } = $props();
let rangee: HTMLDivElement;
onMount(() => rangee.querySelector('button')?.focus({ preventScroll: true }));
</script>

{#snippet cadre(contenu: import('svelte').Snippet)}
  <span class="grid h-80 place-items-center overflow-hidden border-b border-border-subtle bg-sunk p-4" aria-hidden="true">{@render contenu()}</span>
{/snippet}

<div bind:this={rangee} id="departs" class="grid grid-cols-4 gap-cartes">
  <Vignette titre="Adapter un lien TikTok" detail="Colle l’adresse d’une vidéo qui marche." {busy} onclick={() => onchoisir('lien')}>
    {#snippet visuel()}{@render cadre(lien)}{/snippet}
  </Vignette>
  <Vignette titre="Adapter une vidéo MP4" detail="Un fichier déjà sur ton ordinateur." {busy} onclick={() => onchoisir('video')} ondrop={onvideo}>
    {#snippet visuel()}{@render cadre(video)}{/snippet}
  </Vignette>
  <Vignette titre="Partir d’une idée" detail="Une phrase suffit, l’IA écrit l’histoire." {busy} onclick={() => onchoisir('idee')}>
    {#snippet visuel()}{@render cadre(idee)}{/snippet}
  </Vignette>
  <Vignette titre="Partir d’une transcription" detail="Colle les dialogues, sans la vidéo." {busy} onclick={() => onchoisir('texte')}>
    {#snippet visuel()}{@render cadre(texte)}{/snippet}
  </Vignette>
</div>

{#snippet lien()}
  <span class="grid w-full gap-3">
    <span class="truncate rounded-control border border-border-field bg-input px-3 py-2 text-xs text-fg-muted">tiktok.com/@drama/video/75…</span>
    <span class="flex w-full gap-2">
      {#each ['drama-classique', 'drama-tasse', 'drama-oiseaux'] as image (image)}
        <span class="relative aspect-[9/16] w-1/3 overflow-hidden rounded-sm"><img src="/personnages/{image}.jpg" alt="" class="size-full object-cover" /></span>
      {/each}
    </span>
  </span>
{/snippet}
{#snippet video()}
  <span class="grid justify-items-center gap-2">
    <span class="relative grid aspect-[9/16] h-60 place-items-center overflow-hidden rounded-md">
      <img src="/personnages/drama-expressif.jpg" alt="" class="absolute inset-0 size-full object-cover opacity-60" />
      <Play size={28} class="relative fill-current text-fg" />
    </span>
    <span class="flex items-center gap-1 text-xs text-fg-muted"><FileVideo size={14} />ma-video.mp4</span>
  </span>
{/snippet}
{#snippet idee()}
  <span class="grid justify-items-center gap-3 text-center">
    <Lightbulb size={28} class="text-warning" />
    <span class="text-lg">« Une patineuse cache à sa sœur qu’elle a vendu leurs patins. »</span>
  </span>
{/snippet}
{#snippet texte()}
  <span class="grid w-full gap-4 text-sm">
    {#each [['0:01', 'Ma robe ?! Qui a fait ça ?'], ['0:04', 'Demande à Inès…'], ['0:07', 'Moi ? Jamais de la vie !'], ['0:11', 'Alors ouvre ton sac.']] as [temps, replique] (temps)}
      <span class="flex gap-2"><span class="text-link tabular-nums">{temps}</span><span class="min-w-0 truncate">{replique}</span></span>
    {/each}
  </span>
{/snippet}
