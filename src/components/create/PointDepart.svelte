<script lang="ts">
import FileVideo from '@lucide/svelte/icons/file-video';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import Link from '@lucide/svelte/icons/link';
import MessageSquareText from '@lucide/svelte/icons/message-square-text';
import { onMount } from 'svelte';
import type { Depart } from '@/lib/creation';
import Vignette from './Vignette.svelte';

// Quatre façons de commencer, à égalité.
let { busy, onchoisir, onvideo }: { busy?: string; onchoisir: (depart: Depart) => void; onvideo: (file: File) => void } = $props();
let grille: HTMLDivElement;
onMount(() => grille.querySelector('button')?.focus({ preventScroll: true }));
const choix: { depart: Depart; titre: string; detail: string; Icone: typeof Link }[] = [
  { depart: 'lien', titre: 'Adapter un lien TikTok', detail: 'Colle l’adresse d’une vidéo qui marche.', Icone: Link },
  { depart: 'video', titre: 'Adapter une vidéo MP4', detail: 'Clique ici, ou dépose le fichier sur cette carte.', Icone: FileVideo },
  { depart: 'idee', titre: 'Partir d’une idée', detail: 'Une phrase suffit, l’IA écrit l’histoire.', Icone: Lightbulb },
  { depart: 'texte', titre: 'Partir d’une transcription', detail: 'Colle les dialogues, sans la vidéo.', Icone: MessageSquareText },
];
</script>

<div bind:this={grille} id="departs" class="grid max-w-[960px] grid-cols-2 gap-cartes">
  {#each choix as { depart, titre, detail, Icone } (depart)}
    <Vignette enLigne {titre} {detail} {busy} onclick={() => onchoisir(depart)} ondrop={depart === 'video' ? onvideo : undefined}>
      {#snippet visuel()}<span class="grid min-h-28 w-28 shrink-0 place-items-center bg-sunk text-link" aria-hidden="true"><Icone size={36} strokeWidth={1.75} /></span>{/snippet}
    </Vignette>
  {/each}
</div>
