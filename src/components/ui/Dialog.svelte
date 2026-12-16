<script lang="ts">
import type { Snippet } from 'svelte';
import type { HTMLDialogAttributes } from 'svelte/elements';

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
  width,
  children,
  ...attrs
}: Omit<HTMLDialogAttributes, 'class' | 'children' | 'open'> & {
  element?: HTMLDialogElement;
  width: keyof typeof widths;
  children: Snippet;
} = $props();
</script>

<dialog bind:this={element} {...attrs}
  class="m-auto w-full {widths[width]} rounded-card border border-border-strong bg-raised p-6 text-fg backdrop:bg-black/60">
  {@render children()}
</dialog>
