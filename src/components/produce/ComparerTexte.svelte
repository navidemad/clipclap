<script lang="ts">
import { abreger, type Morceau, passagesChanges } from '@/lib/differences';

// Ce que l’IA propose de changer dans un texte : son résumé en français, puis les seuls passages différents, avant et après.
// Rien n’est enregistré ici, la fenêtre qui l’affiche porte les deux réponses.
let { avant, apres, changements = '', auteur }: { avant: string; apres: string; changements?: string; auteur: string } = $props();
const passages = $derived(passagesChanges(avant, apres));
</script>

{#snippet texte(morceaux: Morceau[], ajout: boolean)}
  <p class="rounded-md bg-sunk p-3 font-mono text-xs whitespace-pre-wrap text-fg-muted wrap-anywhere">{#each morceaux as m, i (i)}{#if !m.change}{m.texte}{:else if ajout}<ins class="rounded-xs bg-success-soft text-xs text-success no-underline">{m.texte}</ins>{:else}<del class="text-danger">{m.texte}</del>{/if}{:else}{ajout ? 'Passage retiré.' : 'Nouveau passage.'}{/each}</p>
{/snippet}

<div class="grid gap-bloc">
  {#if changements}
    <div class="grid gap-1 rounded-control bg-input p-3">
      <h3 class="text-sm font-semibold">Ce que {auteur} propose</h3>
      <p class="text-sm">{changements}</p>
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="grid max-h-[46vh] content-start gap-2 overflow-y-auto" role="group" tabindex="0" aria-label="Passages changés">
    <div class="grid grid-cols-2 gap-bloc text-xs font-semibold"><h4>Texte actuel</h4><h4>Proposition</h4></div>
    {#each passages as p, i (i)}
      <div class="grid grid-cols-2 gap-bloc">{@render texte(abreger(p.avant), false)}{@render texte(abreger(p.apres), true)}</div>
    {/each}
    <details class="text-xs">
      <summary class="w-fit cursor-pointer text-link">Lire la proposition en entier</summary>
      <p class="mt-2 rounded-md bg-sunk p-3 font-mono whitespace-pre-wrap wrap-anywhere">{apres}</p>
    </details>
  </div>
</div>
