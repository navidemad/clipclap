<script lang="ts">
import type { Snippet } from 'svelte';
import { nombre } from '@/lib/radar';
import { card, hint, pastille } from '../ui';

// Un seuil du programme : la valeur, ce qu'il reste, et si elle n'est qu'un minimum.
let {
  titre,
  valeur,
  seuil,
  minimum = false,
  children,
}: { titre: string; valeur: number; seuil: number; minimum?: boolean; children?: Snippet } = $props();
const atteint = $derived(valeur >= seuil);
</script>

<section class="{card} grid content-start gap-bloc" aria-label={titre}>
  <div class="flex min-h-6 items-center justify-between gap-2">
    <h3 class="font-semibold">{titre}</h3>
    {#if atteint}<span class="{pastille} bg-success-soft text-success">✓ Atteint</span>{/if}
  </div>
  <p class="text-2xl font-semibold tabular-nums">{minimum ? 'Au moins ' : ''}{nombre(valeur)} <span class="text-sm font-normal text-fg-muted">sur {nombre(seuil)}</span></p>
  <!-- La balise progress garde les couleurs du système : verte et grise sur Mac, quel que soit le thème. -->
  <div role="progressbar" aria-label="{titre}, avancement" aria-valuenow={Math.min(valeur, seuil)} aria-valuemin="0" aria-valuemax={seuil} class="h-2 overflow-hidden rounded-full bg-sunk">
    <div class="h-full {atteint ? 'bg-success' : 'bg-info'}" style:width="{Math.min(100, (valeur / seuil) * 100)}%"></div>
  </div>
  {#if !atteint}<p class="text-sm tabular-nums">Il en manque {minimum ? 'au plus ' : ''}{nombre(seuil - valeur)}.</p>{/if}
  <p class="{hint} empty:hidden">{@render children?.()}</p>
</section>
