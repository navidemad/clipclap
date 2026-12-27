<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import PencilLine from '@lucide/svelte/icons/pencil-line';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import Sparkles from '@lucide/svelte/icons/sparkles';
import type { Snippet } from 'svelte';
import { characterStyle } from '@/lib/characterStyles';
import type { Conseil } from '@/lib/recommandation';
import CharacterLibrary from './CharacterLibrary.svelte';
import DecrirePersonnage from './create/DecrirePersonnage.svelte';
import { card, lienIcone } from './ui';
import Button from './ui/Button.svelte';

// Écran Personnages : la bibliothèque, et à côté ce qui est choisi, ce qui est conseillé et la description libre.
let {
  styleId = $bindable(),
  ctype = $bindable(''),
  conseil,
  busy,
  onchange,
  roles,
}: {
  styleId?: string;
  ctype?: string;
  conseil?: Conseil['personnage'];
  busy?: string;
  onchange?: () => void;
  /** Les personnages qui sortent du style du film */
  roles?: Snippet;
} = $props();

const choisi = $derived(characterStyle(styleId));
const conseille = $derived(characterStyle(conseil?.styleId));
let library: CharacterLibrary;
let panneau: HTMLDivElement;
let description = $state<DecrirePersonnage>();
function pick(id?: string, type = ctype) {
  styleId = id;
  ctype = type;
  onchange?.();
}
</script>

<div id="styleChoices" class="min-w-0">
  <button type="button" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-raised focus:p-3 focus:text-link" onclick={() => panneau.querySelector<HTMLElement>('button:enabled')?.focus()}>Passer la bibliothèque de personnages</button>
  <div class="grid grid-cols-[minmax(0,1fr)_var(--panneau-large)] items-start gap-cartes">
    <CharacterLibrary bind:this={library} value={styleId} conseille={conseille?.id} {busy} onpick={pick} />
    <div bind:this={panneau} class="sticky top-sous-bandeau grid min-w-0 grid-cols-1 gap-cartes">
      <section class="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4 rounded-card border border-accent/40 bg-accent-soft/50 p-cartes" aria-label="Personnage choisi" aria-live="polite">
        {#if choisi}<img src={choisi.image} class="max-h-50 max-w-50 rounded-md object-contain" alt="" />{/if}
        <div class="grid min-w-0 justify-items-start gap-2 {choisi ? '' : 'col-span-2'}">
          <p class="flex items-center gap-1 text-xs text-accent-hover">
            {#if choisi || ctype.trim()}<Check size={15} aria-hidden="true" />{/if}
            {choisi ? 'Style choisi' : ctype.trim() ? 'Description libre' : 'Personnage par défaut'}
          </p>
          <p class="line-clamp-4 text-lg font-semibold wrap-anywhere">{choisi?.label || ctype.trim() || 'Fruit humanoïde'}</p>
          {#if choisi}
            {const current = $derived(choisi)}
            <button type="button" class="{lienIcone} text-sm text-link" aria-haspopup="dialog" onclick={() => library.show(current)}>Voir le détail</button>
          {/if}
          {#if choisi || ctype.trim()}
            <button type="button" class="{lienIcone} text-sm text-link disabled:text-fg-muted" disabled={!!busy} title={busy} onclick={() => pick(undefined, choisi ? ctype : '')}>
              <RotateCcw size={14} aria-hidden="true" />{choisi && ctype.trim() ? 'Revenir à ma description' : 'Rétablir le personnage par défaut'}
            </button>
          {/if}
        </div>
      </section>

      {#if conseil && conseille && styleId !== conseille.id}
        {const style = $derived(conseille)}
        <section class="{card} grid gap-bloc" aria-label="Personnage conseillé">
          <h3 class="flex items-center gap-2 font-semibold"><Sparkles size={18} class="text-link" aria-hidden="true" />Conseillé · {style.label}</h3>
          <img src={style.image} alt="" class="max-h-40 w-full rounded-md object-contain" />
          <p class="text-sm text-fg-muted">{conseil.pourquoi}</p>
          <Button class="justify-self-start" disabled={!!busy} title={busy} onclick={() => pick(style.id)}>Prendre ce style</Button>
        </section>
      {/if}

      <section class="{card} grid gap-bloc" aria-label="Personnage sur mesure">
        <h3 class="font-semibold">Tu as un personnage en tête ?</h3>
        <p class="text-sm text-fg-muted">Décris-le avec tes mots, des exemples t’aident à commencer.</p>
        <Button class="justify-self-start" aria-haspopup="dialog" disabled={!!busy} title={busy} onclick={() => description?.ouvrir(ctype)}>
          <PencilLine size={16} aria-hidden="true" />{ctype.trim() ? 'Modifier ma description' : 'Décrire mon personnage'}
        </Button>
      </section>
      {@render roles?.()}
    </div>
  </div>
</div>

<DecrirePersonnage bind:this={description} remplace={choisi?.label} {conseil} {busy} onutiliser={(texte) => pick(undefined, texte)} />
