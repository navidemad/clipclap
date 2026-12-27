<script lang="ts">
import type { Snippet } from 'svelte';
import type { HTMLDialogAttributes } from 'svelte/elements';
import { dialogFocus } from '../dialogFocus';
import Button from './Button.svelte';

const widths = {
  compact: 'max-w-[440px]',
  short: 'max-w-[500px]',
  edit: 'max-w-[560px]',
  review: 'max-w-[640px]',
  archive: 'max-w-[680px]',
  media: 'max-w-[520px]',
  wide: 'max-w-[840px]',
  comparison: 'max-w-[1040px]',
  gallery: 'max-w-[880px]',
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

<dialog {@attach dialogFocus} bind:this={element} aria-modal="true" {...attrs}
  class="m-auto w-full {widths[width]} rounded-card border border-border-strong bg-raised p-6 text-fg backdrop:bg-black/60">
  <div class="mb-4 flex items-center justify-between gap-3">
    <h2 id={attrs['aria-labelledby']} class="font-display text-lg font-bold">{heading}</h2>
    <Button size="sm" disabled={!!locked} title={locked} onclick={()=>element?.close()}>Fermer</Button>
  </div>
  {@render children()}
</dialog>
