<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Clock from '@lucide/svelte/icons/clock';
import Gauge from '@lucide/svelte/icons/gauge';
import Gem from '@lucide/svelte/icons/gem';
import ThumbsUp from '@lucide/svelte/icons/thumbs-up';
import UserRound from '@lucide/svelte/icons/user-round';
import Wallet from '@lucide/svelte/icons/wallet';
import type { Snippet } from 'svelte';
import { pastille } from './ui';

// Un même sujet garde son pictogramme d’un groupe de cartes à l’autre.
const pictos: Record<string, typeof Check> = {
  'Compte nécessaire': UserRound,
  'Comptes nécessaires': UserRound,
  Coût: Wallet,
  Qualité: Gem,
  Attente: Clock,
  Quota: Gauge,
};
// Un choix qui montre ce qu’il change : les cartes d’un même groupe ont les mêmes lignes, dans le même ordre.
let {
  titre,
  resume,
  lignes,
  conseil,
  recommande = false,
  choisi,
  onclick,
  marque,
}: {
  titre: string;
  resume: string;
  lignes: readonly (readonly [nom: string, valeur: string])[];
  /** Quand prendre ce choix, en quelques mots. */
  conseil?: string;
  /** Le choix que ClipClap conseille dans ce groupe : un seul au plus. */
  recommande?: boolean;
  choisi: boolean;
  onclick: () => void;
  marque?: Snippet;
} = $props();
const id = $props.id();
// Chaque ligne de texte occupe la même rangée sur toutes les cartes du groupe : elles se comparent d’un regard.
const rangees = $derived((conseil || recommande ? 2 : 1) + lignes.length);
</script>

<button type="button" aria-pressed={choisi} aria-labelledby="{id}-titre" aria-describedby="{id}-detail" {onclick} style:grid-row="span {rangees + 1}"
  class="grid max-w-xs grid-rows-subgrid gap-3 rounded-card border border-border-strong bg-raised p-bloc text-left hover:border-accent aria-pressed:border-accent aria-pressed:ring-1 aria-pressed:ring-accent">
  <span class="flex min-h-10 items-center gap-3">
    {@render marque?.()}
    <span id="{id}-titre" class="grow font-semibold">{titre}</span>
    {#if choisi}<span class="{pastille} bg-accent text-on-accent"><Check size={14} aria-hidden="true" />Choisi</span>{/if}
  </span>
  <span id="{id}-detail" class="grid grid-rows-subgrid gap-3" style:grid-row="span {rangees}">
    {#if conseil || recommande}
      <span class="flex flex-wrap gap-controle">
        {#if recommande}<span class="{pastille} bg-success-soft text-success"><ThumbsUp size={14} aria-hidden="true" />Recommandé</span>{/if}
        {#if conseil}<span class="{pastille} bg-info-soft text-info">{conseil}</span>{/if}
      </span>
    {/if}
    <span class="text-sm">{resume}</span>
    {#each lignes as [nom, valeur] (nom)}
      {const Picto = $derived(pictos[nom])}
      <span class="grid content-start gap-1 border-t border-border-subtle pt-2 text-xs">
        <span class="flex items-center gap-1 font-semibold text-fg-muted">{#if Picto}<Picto size={14} class="shrink-0" aria-hidden="true" />{/if}{nom} </span>
        <span>{valeur}</span>
      </span>
    {/each}
  </span>
</button>
