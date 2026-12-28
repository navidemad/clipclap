<script lang="ts">
import { onDestroy, type Snippet } from 'svelte';

// La décision qui fait quitter l’étape, collée au-dessus de la file de production : on regarde, puis on avance sans remonter.
let { nom, texte, children }: { nom: string; texte: string; children: Snippet } = $props();
let hauteur = $state(0);
// Un bouton au focus s’arrête au-dessus de cette barre, comme au-dessus de la frise du montage (`FriseTemps`).
$effect(() => document.documentElement.style.setProperty('--frise', `${hauteur}px`));
onDestroy(() => document.documentElement.style.removeProperty('--frise'));
</script>

<!-- Sous un contenu court, l’espace libre passe avant la barre : elle reste en bas de la fenêtre. -->
<div class="grow"></div>
<section aria-label={nom} bind:offsetHeight={hauteur}
  class="sticky bottom-(--file) z-10 -mx-page -mb-cartes flex items-center justify-end gap-cartes border-t border-border-strong bg-app px-page py-3">
  <p class="text-sm text-fg-muted">{texte}</p>
  {@render children()}
</section>
