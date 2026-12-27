<script lang="ts">
import { segment, segmentGroup } from '../ui';
import { VUES, type Vue } from './versions';

// Quatre façons de juger la même miniature, à un clic (DESIGN.md, « Studio de miniatures »).
let { vue = $bindable(), comparer = true }: { vue: Vue; comparer?: boolean } = $props();
</script>

<div class={segmentGroup} role="group" aria-label="Affichage de la miniature">
  {#each VUES.filter(([cle]) => comparer || cle !== 'comparer') as [cle, nom] (cle)}
    <button type="button" class={segment} aria-pressed={vue === cle} onclick={() => (vue = cle)}>{nom}</button>
  {/each}
</div>
