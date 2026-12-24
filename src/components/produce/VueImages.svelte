<script lang="ts">
import { segment, segmentGroup } from '../ui';

// La validation n’est plus une étape : c’est l’affichage en galerie de l’étape Images (DESIGN.md, « Vue des images »).
// Tant que les images attendent leur validation, la galerie s’ouvre d’elle-même et le dit.
let { galerie = $bindable(), attente }: { galerie: boolean; attente: boolean } = $props();
</script>

<div class="{segmentGroup} self-start justify-self-start" role="group" aria-label="Affichage des images">
  <button type="button" class={segment} aria-pressed={!galerie} onclick={() => (galerie = false)}>Par scène</button>
  <button type="button" class={segment} aria-pressed={galerie} onclick={() => (galerie = true)}>{attente ? 'Galerie à valider' : 'Galerie'}</button>
</div>
