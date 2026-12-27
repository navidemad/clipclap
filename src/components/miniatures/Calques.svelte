<script lang="ts">
import type { Atelier } from '@/lib/atelier.svelte';
import { validCover } from '@/lib/thumbnail';
import MediaProgress from '../MediaProgress.svelte';
import { field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';

// Trois lettrages dessinés par ChatGPT pour ce titre. Ils arrivent parmi les versions, sans remplacer celle qui est choisie.
let { atelier }: { atelier: Atelier } = $props();
const bloque = $derived(validCover(atelier.cover) ? undefined : atelier.invalide);
</script>

<section class="grid gap-2" aria-label="Lettrages ChatGPT">
  {#if atelier.live}
    <MediaProgress live={atelier.live} />
    <Button size="sm" onclick={() => atelier.arreter()}>Arrêter la création</Button>
  {:else}
    <label class={label}>Ambiance du lettrage
      <input class="{field} text-sm" bind:value={atelier.ambiance} placeholder="Ex. Thriller, métal et éclairs" maxlength="400" oninput={(e) => { e.stopPropagation(); atelier.noter(); }} />
    </label>
    <Button disabled={!!bloque} title={bloque} onclick={() => atelier.creerCalques()}>Créer 3 calques avec ChatGPT</Button>
    <p class={hint}>3 demandes, comptées dans ton abonnement, avec le titre{atelier.image ? ', l’ambiance et une copie réduite de l’image' : ' et l’ambiance'}.</p>
    {#if atelier.calques.length && atelier.manquants.length}
      <Button size="sm" disabled={!!bloque} title={bloque ?? 'Une demande ChatGPT par calque manquant'} onclick={() => atelier.creerCalques(true)}>Relancer {atelier.manquants.join(' et ')} · {atelier.manquants.length} demande{atelier.manquants.length > 1 ? 's' : ''}</Button>
    {/if}
  {/if}
</section>
