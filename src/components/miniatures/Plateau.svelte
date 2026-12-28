<script lang="ts">
import type { Snippet } from 'svelte';
import PhonePreview from '../PhonePreview.svelte';
import Affiche from './Affiche.svelte';
import type { Version } from './versions';

// La miniature en grand, dans l’habillage de TikTok, puis ce qu’on peut en faire.
let {
  version,
  legende = '',
  onfichier,
  onerreur,
  children,
}: {
  version: Version;
  legende?: string;
  /** Image déposée sur l’affiche. */
  onfichier?: (fichier: File) => void;
  onerreur?: (texte: string) => void;
  children: Snippet;
} = $props();
let zones = $state(false);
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
  <div class="aspect-[9/16] h-full min-h-0 shrink-0 {survol ? 'rounded-card ring-2 ring-link' : ''}" role="group" aria-label="Miniature en grand"
    ondragover={(e) => { if (!onfichier) return; e.preventDefault(); survol = true; }} ondragleave={() => (survol = false)} ondrop={deposer}>
    <PhonePreview width="100%" barre={false} caption={legende} safe={zones}><Affiche fond={version.fond} titre={version.titre} alt={version.nom} grand {onerreur} /></PhonePreview>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="grid min-w-0 flex-1 content-start gap-bloc overflow-y-auto [overflow-wrap:anywhere]" role="region" aria-label="Version affichée" tabindex="0">
    <div class="grid gap-1">
      <h3 class="text-lg font-semibold">{version.nom}</h3>
      {#if version.etat}<p class="text-sm text-fg-muted">{version.etat}</p>{/if}
    </div>
    <label class="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={zones} />Montrer les zones couvertes par TikTok</label>
    {@render children()}
  </div>
</div>
