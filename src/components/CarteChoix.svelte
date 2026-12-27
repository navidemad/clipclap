<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import type { Snippet } from 'svelte';
import { pastille } from './ui';

// Un choix qui montre ce qu’il change : les cartes d’un même groupe ont les mêmes lignes, dans le même ordre.
let {
  titre,
  resume,
  lignes,
  conseil,
  choisi,
  onclick,
  marque,
}: {
  titre: string;
  resume: string;
  lignes: readonly (readonly [nom: string, valeur: string])[];
  /** Quand prendre ce choix, en quelques mots. */
  conseil?: string;
  choisi: boolean;
  onclick: () => void;
  marque?: Snippet;
} = $props();
const id = $props.id();
</script>

<button type="button" aria-pressed={choisi} aria-labelledby="{id}-titre" aria-describedby="{id}-detail" {onclick}
  class="grid h-full content-start gap-3 rounded-card border border-border-strong bg-raised p-bloc text-left hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft">
  <span class="flex min-h-10 items-center gap-3">
    {@render marque?.()}
    <span id="{id}-titre" class="grow font-semibold">{titre}</span>
    {#if choisi}<span class="inline-flex items-center gap-1 text-xs font-semibold text-success"><CircleCheck size={16} aria-hidden="true" />Choisi</span>{/if}
  </span>
  <span id="{id}-detail" class="grid gap-3">
    {#if conseil}<span class="{pastille} bg-info-soft text-info">{conseil}</span>{/if}
    <span class="text-sm">{resume}</span>
    {#each lignes as [nom, valeur] (nom)}
      <span class="grid gap-1 border-t border-border-subtle pt-2 text-xs"><span class="font-semibold text-fg-muted">{nom} </span><span>{valeur}</span></span>
    {/each}
  </span>
</button>
