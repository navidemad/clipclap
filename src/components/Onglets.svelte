<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import type { Onglet } from '@/lib/filmSteps';

// Parties de l’étape ouverte, troisième ligne du bandeau (DESIGN.md, « Onglets d’étape »).
// La ligne reste affichée même avec une seule partie : la page garde sa place d’une étape à l’autre.
let { etape, onglets, onaller }: { etape: string; onglets: Onglet[]; onaller: (cle: Onglet['cle']) => void } = $props();
const partie =
  'inline-flex h-11 items-center gap-1 border-y-2 border-transparent px-2 font-semibold whitespace-nowrap text-fg-muted hover:text-fg onglet-ouvert:border-b-accent onglet-ouvert:text-fg';
</script>

{#snippet contenu({ nom, fait, verifier, compte, ici }: Onglet)}
  <!-- Le repère a la même largeur dans tous les états : terminer ou ouvrir une partie ne décale pas les suivantes. -->
  <span class="grid size-3.5 shrink-0 place-items-center">
    {#if verifier}<CircleAlert size={14} class="text-warning" aria-hidden="true" />
    {:else if fait}<Check size={14} strokeWidth={3} class="text-success" aria-hidden="true" />
    {:else}<span class="size-1.5 rounded-full {ici ? 'bg-accent' : 'bg-border-field'}" aria-hidden="true"></span>{/if}
  </span>
  {#if verifier}<span class="sr-only">À vérifier</span>{:else if fait}<span class="sr-only">Terminé</span>{/if}
  {nom}{#if compte}<span class="font-normal tabular-nums text-fg-subtle">{compte}</span>{/if}
{/snippet}

<nav aria-label="Onglets : {etape}" class="-ml-2 flex flex-wrap items-center text-xs">
  {#each onglets as o (o.cle)}
    {#if o.separe}<span class="mx-2 h-4 w-px bg-border-strong" aria-hidden="true"></span>{/if}
    {#if o.ici || !o.ouvert}
      <span class="{partie} {o.ouvert ? '' : 'cursor-default text-fg-subtle'}" aria-current={o.ici ? 'step' : undefined} title={o.raison}>{@render contenu(o)}</span>
    {:else}
      <button type="button" class={partie} onclick={() => onaller(o.cle)}>{@render contenu(o)}</button>
    {/if}
  {/each}
</nav>
