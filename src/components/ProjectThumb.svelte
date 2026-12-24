<script lang="ts">
import Film from '@lucide/svelte/icons/film';
import { onDestroy, untrack } from 'svelte';
import { get } from '@/lib/db';
import type { Project } from '@/lib/production.svelte';
import { imageDuFilm } from '@/lib/refs';

// La vignette 9:16 d’un projet : sa miniature, sinon sa première planche, sinon un pictogramme.
let {
  project,
  preview,
  large = false,
}: {
  project: Project;
  /** Adresse déjà chargée, pour le film ouvert. `null` : il n’a pas encore d’image. */
  preview?: string | null;
  large?: boolean;
} = $props();

let saved = $state('');
function montrer(url: string) {
  if (saved) URL.revokeObjectURL(saved);
  saved = url;
}
$effect(() => {
  // Le film chargé possède sa propre URL. Ne lire que les images des autres films.
  const image = preview === undefined ? imageDuFilm(project.mini, project.sheets) : undefined;
  if (!image) return untrack(() => montrer(''));
  let closed = false;
  // La liste est relue à chaque fichier reçu : garder l’ancienne image jusqu’à la nouvelle évite un clignotement.
  get<Blob>('media', `${project.key.slice(4)}:${image}`)
    .then((blob) => {
      if (!closed) montrer(blob ? URL.createObjectURL(blob) : '');
    })
    .catch(() => {
      /* Le pictogramme reste visible si l’image ne se charge pas. */
    });
  return () => {
    closed = true;
  };
});
onDestroy(() => montrer(''));
const src = $derived(preview === undefined ? saved : preview);
</script>

<span class="grid aspect-[9/16] shrink-0 grid-rows-1 place-items-center overflow-hidden rounded-xs border border-border-subtle bg-input text-fg-muted {large ? 'h-20' : 'h-10'}">
  {#if src}<img {src} alt="" class="h-full w-full object-cover" />{:else}<Film size={large ? 20 : 14} aria-hidden="true" />{/if}
</span>
