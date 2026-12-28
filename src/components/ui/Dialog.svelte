<script lang="ts">
import type { Snippet } from 'svelte';
import type { HTMLDialogAttributes } from 'svelte/elements';
import { dialogFocus } from '../dialogFocus';
import Button from './Button.svelte';

// Six largeurs pour dix usages : le nom dit l’usage, la valeur vient de la même liste (DESIGN.md, section 5).
const widths = {
  compact: 'max-w-[440px]',
  short: 'max-w-[560px]',
  edit: 'max-w-[560px]',
  media: 'max-w-[560px]',
  review: 'max-w-[680px]',
  archive: 'max-w-[680px]',
  wide: 'max-w-[880px]',
  gallery: 'max-w-[880px]',
  comparison: 'max-w-[1040px]',
  // Cinq vignettes côte à côte, ou deux textes à comparer.
  atelier: 'max-w-[min(1400px,94vw)]',
  // La fenêtre épouse son image : pas de bandes vides autour d’une planche étroite.
  image: 'max-w-[90vw] min-w-[420px] w-min',
};
let {
  element = $bindable(),
  heading,
  locked,
  width,
  children,
  ...attrs
}: Omit<HTMLDialogAttributes, 'class' | 'children' | 'open'> & {
  element?: HTMLDialogElement;
  heading: string;
  locked?: string;
  width: keyof typeof widths;
  children: Snippet;
} = $props();
</script>

<dialog {@attach dialogFocus} bind:this={element} aria-modal="true" closedby={locked ? 'closerequest' : 'any'} {...attrs}
  class="m-auto {width === 'image' ? '' : 'w-full'} {widths[width]} rounded-card border border-border-strong bg-raised p-sections text-fg backdrop:bg-black/60">
  <div class="mb-4 flex items-center justify-between gap-bloc">
    <h2 id={attrs['aria-labelledby']} class="font-display text-lg font-bold">{heading}</h2>
    <Button size="sm" disabled={!!locked} title={locked} onclick={()=>element?.close()}>Fermer</Button>
  </div>
  {@render children()}
</dialog>
