<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import PencilLine from '@lucide/svelte/icons/pencil-line';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import ZoomIn from '@lucide/svelte/icons/zoom-in';
import { untrack } from 'svelte';
import { characterStyle, styles } from '@/lib/characterStyles';
import type { Conseil } from '@/lib/recommandation';
import CharacterLibrary from './CharacterLibrary.svelte';
import DecrirePersonnage from './create/DecrirePersonnage.svelte';
import Vignette from './create/Vignette.svelte';
import Button from './ui/Button.svelte';

// Écran Personnages : le style choisi en haut, trois façons d’en choisir un, et la bibliothèque dessous.
let {
  styleId = $bindable(),
  ctype = $bindable(''),
  conseil,
  busy,
  onchange,
}: {
  styleId?: string;
  ctype?: string;
  conseil?: Conseil['personnage'];
  busy?: string;
  onchange?: () => void;
} = $props();

const DEFAUT = 'fruits-humanoides';
const choisi = $derived(characterStyle(styleId));
const libre = $derived(!choisi && !!ctype.trim());
const conseille = $derived(characterStyle(conseil?.styleId));
const image = $derived(choisi?.image ?? (libre ? undefined : characterStyle(DEFAUT)?.image));
let library: CharacterLibrary;
let description = $state<DecrirePersonnage>();
/** Façon de choisir ouverte. La bibliothèque ne se montre que pour elle. */
let voie = $state<'bibliotheque' | 'description' | 'direct'>(untrack(() => (libre ? 'description' : 'bibliotheque')));
function pick(id?: string, type = ctype) {
  styleId = id;
  ctype = type;
  onchange?.();
}
/** Un style quitté rend la description écrite avant lui, s’il y en a une. */
function retablir() {
  pick(undefined, choisi ? ctype : '');
  voie = ctype.trim() ? 'description' : 'bibliotheque';
}
function direct() {
  voie = 'direct';
  if (conseille) pick(conseille.id);
  else pick(undefined, '');
}
</script>

<div id="styleChoices" class="grid min-w-0 gap-cartes">
  <section class="flex w-fit max-w-full items-center gap-4 rounded-card border border-accent/40 bg-accent-soft/50 p-bloc" aria-label="Personnage choisi" aria-live="polite">
    {#if image}<img src={image} class="h-20 max-w-60 rounded-sm object-contain" alt="" />{/if}
    <div class="grid min-w-0 flex-1 gap-1">
      <p class="flex items-center gap-1 text-xs text-accent-hover">
        {#if choisi || libre}<Check size={15} aria-hidden="true" />{/if}
        {choisi ? 'Style choisi' : libre ? 'Description libre' : 'Personnage par défaut'}
      </p>
      <p class="line-clamp-3 text-lg font-semibold wrap-anywhere">{choisi?.label || ctype.trim() || 'Fruits humanoïdes'}</p>
    </div>
    <div class="flex shrink-0 flex-wrap justify-end gap-2">
      {#if choisi}
        {const current = $derived(choisi)}
        <Button aria-haspopup="dialog" onclick={() => library.show(current)}><ZoomIn size={16} aria-hidden="true" />Voir le détail</Button>
      {:else if libre}
        <Button aria-haspopup="dialog" disabled={!!busy} title={busy} onclick={() => description?.ouvrir(ctype)}><PencilLine size={16} aria-hidden="true" />Modifier ma description</Button>
      {/if}
      {#if choisi || libre}
        <Button variant="ghost" disabled={!!busy} title={busy} onclick={retablir}>
          <RotateCcw size={16} aria-hidden="true" />{choisi && ctype.trim() ? 'Revenir à ma description' : 'Rétablir le personnage par défaut'}
        </Button>
      {/if}
    </div>
  </section>

  <div class="grid grid-cols-3 gap-bloc" role="group" aria-label="Comment choisir">
    {#snippet planche(src?: string)}<span class="relative min-h-22 w-36 shrink-0 bg-sunk"><img {src} alt="" class="absolute inset-0 size-full object-cover object-[50%_20%]" /></span>{/snippet}
    <Vignette enLigne titre="Choisir dans la bibliothèque" detail="{styles.length} styles prêts, du fruit au robot." choisi={voie === 'bibliotheque'} {busy} onclick={() => (voie = 'bibliotheque')}>
      {#snippet visuel()}{@render planche(characterStyle('animaux')?.image)}{/snippet}
    </Vignette>
    <Vignette enLigne titre="Décrire mon personnage" detail="Avec tes mots. Des exemples t’aident à commencer." choisi={voie === 'description'} {busy} onclick={() => description?.ouvrir(ctype)}>
      {#snippet visuel()}<span class="grid min-h-22 w-36 shrink-0 place-items-center bg-sunk text-link" aria-hidden="true"><PencilLine size={32} /></span>{/snippet}
    </Vignette>
    {#if conseille}
      {const style = $derived(conseille)}
      <Vignette enLigne titre="Prendre « {style.label} »" choisi={voie === 'direct'} conseil={conseil?.pourquoi} {busy} onclick={direct}>
        {#snippet visuel()}{@render planche(style.image)}{/snippet}
      </Vignette>
    {:else}
      <Vignette enLigne titre="Garder les fruits humanoïdes" detail="Le choix par défaut. L’IA varie les fruits selon l’histoire." choisi={voie === 'direct'} {busy} onclick={direct}>
        {#snippet visuel()}{@render planche(characterStyle(DEFAUT)?.image)}{/snippet}
      </Vignette>
    {/if}
  </div>

  <CharacterLibrary bind:this={library} ouverte={voie === 'bibliotheque'} value={styleId} conseille={conseille?.id} {busy} onpick={pick} />
</div>

<DecrirePersonnage bind:this={description} remplace={choisi?.label} {conseil} {busy} onutiliser={(texte) => { voie = 'description'; pick(undefined, texte); }} />
