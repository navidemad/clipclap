<script lang="ts">
import Film from '@lucide/svelte/icons/film';
import { onDestroy, untrack } from 'svelte';
import { get } from '@/lib/db';
import type { Project } from '@/lib/production.svelte';
import { imageDuFilm } from '@/lib/refs';

// La vignette 9:16 d’un projet : sa miniature, sinon sa première planche, sinon un pictogramme.
const tailles = { md: ['h-10', 14], lg: ['h-20', 20], xl: ['h-40', 28] } as const;
let {
  project,
  preview,
  size = 'md',
}: {
  project: Project;
  /** Adresse déjà chargée, pour le film ouvert. `null` : il n’a pas encore d’image. */
  preview?: string | null;
  size?: keyof typeof tailles;
} = $props();

let saved = $state('');
function montrer(url: string) {
  if (saved.startsWith('blob:')) URL.revokeObjectURL(saved);
  saved = url;
}
$effect(() => {
  // Le film chargé possède sa propre URL. Ne lire que les images des autres films.
  const image = preview === undefined ? imageDuFilm(project.mini, project.sheets) : undefined;
  if (image && project.vignette) {
    const url = '/media/' + project.vignette;
    return untrack(() => montrer(url));
  }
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

<span class="grid aspect-[9/16] shrink-0 grid-rows-1 place-items-center overflow-hidden rounded-xs border border-border-subtle bg-input text-fg-muted {tailles[size][0]}">
  {#if src}<img {src} alt="" class="h-full w-full object-cover" />{:else}<Film size={tailles[size][1]} aria-hidden="true" />{/if}
</span>
