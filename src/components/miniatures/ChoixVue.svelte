<script lang="ts">
import { segment, segmentGroup } from '../ui';
import { VUES, type Vue } from './versions';

// Une version en grand, comme dans TikTok, ou toutes côte à côte (DESIGN.md, « Studio de miniatures »).
let { vue = $bindable() }: { vue: Vue } = $props();
</script>

<div class={segmentGroup} role="group" aria-label="Affichage de la miniature">
  {#each VUES as [cle, nom] (cle)}
    <button type="button" class={segment} aria-pressed={vue === cle} onclick={() => (vue = cle)}>{nom}</button>
  {/each}
</div>
