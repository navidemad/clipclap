<script lang="ts">
import ImageIcon from '@lucide/svelte/icons/image';
import type { Snippet } from 'svelte';
import PhonePreview from '../PhonePreview.svelte';
import Affiche from './Affiche.svelte';
import type { Version, Vue } from './versions';

// La miniature en grand, au centre : dans l’habillage de TikTok, seule, ou dans la grille du profil, puis ce qu’on peut en faire.
let {
  version,
  vue,
  legende = '',
  voisins = [],
  onfichier,
  onerreur,
  children,
}: {
  version: Version;
  vue: Vue;
  legende?: string;
  /** Miniatures des autres films, pour juger l’affiche au milieu d’elles. */
  voisins?: string[];
  /** Image déposée sur l’affiche. */
  onfichier?: (fichier: File) => void;
  onerreur?: (texte: string) => void;
  children: Snippet;
} = $props();
let zones = $state(false);
let survol = $state(false);
// La nôtre en deuxième place : ni le coin ni le bord, là où l’œil la compare à ses voisines.
const cases = $derived([voisins[0], undefined, ...voisins.slice(1, 8), ...Array(8).fill(undefined)].slice(0, 9));
function deposer(e: DragEvent) {
  survol = false;
  const fichier = e.dataTransfer?.files[0];
  if (!onfichier || !fichier?.type.startsWith('image/')) return;
  e.preventDefault();
  e.stopPropagation();
  onfichier(fichier);
}
</script>

<!-- `cqh` et `cqw` : la grille du profil garde ses proportions et laisse 260 px aux commandes. -->
<div class="flex h-full min-h-0 min-w-0 justify-center gap-cartes [container-type:size]">
  {#if vue === 'profil'}
    <div class="grid aspect-[3/4] w-[min(75cqh,100cqw-260px)] shrink-0 self-start grid-cols-3 grid-rows-3 gap-1 overflow-hidden rounded-card" role="group" aria-label="Grille du profil">
      {#each cases as voisin, i (i)}
        <!-- TikTok recadre en 3:4 : le titre doit rester entier dans cette case. -->
        <div class="relative min-h-0 overflow-hidden bg-card">
          {#if i === 1}
            <Affiche fond={version.fond} titre={version.titre} grand alt="Miniature recadrée comme dans la grille du profil" />
            <span class="absolute bottom-2 left-2 rounded-sm bg-sunk/85 px-2 text-xs font-semibold text-fg">▷ 0</span>
          {:else if voisin}<img src={voisin} alt="" class="size-full object-cover opacity-60" />
          {:else}<span class="grid size-full place-items-center border border-dashed border-border-strong" aria-hidden="true"><ImageIcon size={24} class="text-disabled-fg" /></span>{/if}
        </div>
      {/each}
    </div>
  {:else}
    <div class="aspect-[9/16] h-full min-h-0 shrink-0 {survol ? 'rounded-card ring-2 ring-link' : ''}" role="group" aria-label="Miniature en grand"
      ondragover={(e) => { if (!onfichier) return; e.preventDefault(); survol = true; }} ondragleave={() => (survol = false)} ondrop={deposer}>
      {#if vue === 'tiktok'}
        <PhonePreview width="100%" barre={false} caption={legende} safe={zones}><Affiche fond={version.fond} titre={version.titre} alt={version.nom} grand {onerreur} /></PhonePreview>
      {:else}
        <span class="block size-full overflow-hidden rounded-card"><Affiche fond={version.fond} titre={version.titre} alt={version.nom} grand {onerreur} /></span>
      {/if}
    </div>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
  <div class="grid min-w-0 flex-1 content-start gap-bloc overflow-y-auto [overflow-wrap:anywhere]" role="region" aria-label="Version affichée" tabindex="0">
    <div class="grid gap-1">
      <h3 class="text-lg font-semibold">{version.nom}</h3>
      {#if version.etat}<p class="text-sm text-fg-muted">{version.etat}</p>{/if}
    </div>
    {#if vue === 'profil'}<p class="text-sm text-fg-muted">TikTok coupe le haut et le bas : le titre et le numéro doivent se lire en entier, en petit.</p>
    {:else if vue === 'tiktok'}
      <label class="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={zones} />Montrer les zones couvertes par TikTok</label>
    {/if}
    {@render children()}
  </div>
</div>
