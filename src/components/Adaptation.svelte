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
import { field, hint, label } from './ui';
import Button from './ui/Button.svelte';

// Écran Personnages : le style choisi en haut, deux façons d’en changer, et la bibliothèque dessous.
let {
  styleId = $bindable(),
  ctype = $bindable(''),
  detail = $bindable(),
  conseil,
  busy,
  onchange,
}: {
  styleId?: string;
  ctype?: string;
  /** Ce qui rend le style unique : « cheveux longs ». */
  detail?: string;
  conseil?: Conseil['personnage'];
  busy?: string;
  onchange?: () => void;
} = $props();

/** Montré comme choisi tant que rien ne l’est, sans s’enregistrer : la demande sans choix ne change pas. */
const DEFAUT = 'fruits-humanoides';
const choisi = $derived(characterStyle(styleId));
const libre = $derived(!choisi && !!ctype.trim());
const image = $derived(choisi?.image ?? (libre ? undefined : characterStyle(DEFAUT)?.image));
let library: CharacterLibrary;
let description = $state<DecrirePersonnage>();
/** Façon de choisir ouverte. La bibliothèque ne se montre que pour elle. */
let voie = $state<'bibliotheque' | 'description'>(untrack(() => (libre ? 'description' : 'bibliotheque')));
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
      {#if !choisi && !libre}<p class="text-sm text-fg-muted">L’IA varie les fruits selon l’histoire.</p>{/if}
    </div>
    {#if !libre}
      <div class="{label} w-96 shrink-0">
        <label for="detailStyle">Ajoute un détail</label>
        <input id="detailStyle" type="text" maxlength="200" class="{field} font-normal" placeholder="Ex. cheveux longs et lunettes rondes" aria-describedby="detailAide" disabled={!!busy} title={busy}
          bind:value={detail} onchange={() => onchange?.()} />
        <span id="detailAide" class={hint}>Facultatif. Tous tes personnages l’auront, en plus du style.</span>
      </div>
    {/if}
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

  <div class="grid max-w-[960px] grid-cols-2 gap-bloc" role="group" aria-label="Comment choisir">
    <Vignette enLigne titre="Choisir dans la bibliothèque" detail="{styles.length} styles prêts, du fruit au robot." choisi={voie === 'bibliotheque'} {busy} onclick={() => (voie = 'bibliotheque')}>
      {#snippet visuel()}<span class="relative min-h-22 w-36 shrink-0 bg-sunk"><img src={characterStyle('animaux')?.image} alt="" class="absolute inset-0 size-full object-cover object-[50%_20%]" /></span>{/snippet}
    </Vignette>
    <Vignette enLigne titre="Décrire mon personnage" detail="Avec tes mots. Des exemples t’aident à commencer." choisi={voie === 'description'} {busy} onclick={() => description?.ouvrir(ctype)}>
      {#snippet visuel()}<span class="grid min-h-22 w-36 shrink-0 place-items-center bg-sunk text-link" aria-hidden="true"><PencilLine size={32} /></span>{/snippet}
    </Vignette>
  </div>

  <CharacterLibrary bind:this={library} ouverte={voie === 'bibliotheque'} value={choisi?.id ?? (libre ? undefined : DEFAUT)} {conseil} {busy} onpick={pick} />
</div>

<DecrirePersonnage bind:this={description} remplace={choisi?.label} {conseil} {busy} onutiliser={(texte) => { voie = 'description'; pick(undefined, texte); }} />
