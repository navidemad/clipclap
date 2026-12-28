<script lang="ts">
import type { Snippet } from 'svelte';
import Affiche from './Affiche.svelte';
import type { Version } from './versions';

// La miniature entière et en grand, sans téléphone ni habillage TikTok (réservés aux lecteurs du film), puis ce qu’on peut en faire.
let {
  version,
  onfichier,
  onerreur,
  children,
}: {
  version: Version;
  /** Image déposée sur l’affiche. */
  onfichier?: (fichier: File) => void;
  onerreur?: (texte: string) => void;
  children: Snippet;
} = $props();
let survol = $state(false);
function deposer(e: DragEvent) {
  survol = false;
  const fichier = e.dataTransfer?.files[0];
  if (!onfichier || !fichier?.type.startsWith('image/')) return;
  e.preventDefault();
  e.stopPropagation();
  onfichier(fichier);
}
</script>

<div class="flex h-full min-h-0 min-w-0 gap-cartes">
  <div class="aspect-[9/16] h-full min-h-0 shrink-0 overflow-hidden rounded-card {survol ? 'ring-2 ring-link' : ''}" role="group" aria-label="Miniature en grand"
    ondragover={(e) => { if (!onfichier) return; e.preventDefault(); survol = true; }} ondragleave={() => (survol = false)} ondrop={deposer}>
    <Affiche fond={version.fond} titre={version.titre} alt={version.nom} grand {onerreur} />
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="grid min-w-0 flex-1 content-start gap-bloc overflow-y-auto [overflow-wrap:anywhere]" role="region" aria-label="Version affichée" tabindex="0">
    <div class="grid gap-1">
      <h3 class="text-lg font-semibold">{version.nom}</h3>
      {#if version.etat}<p class="text-sm text-fg-muted">{version.etat}</p>{/if}
    </div>
    {@render children()}
  </div>
</div>
