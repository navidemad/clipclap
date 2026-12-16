<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import Button from './Button.svelte';

// Un seul bouton pour choisir un fichier : le champ natif reste caché, le bouton garde le focus et le clavier.
let {
  accept,
  onpick,
  children,
  ...button
}: Omit<ComponentProps<typeof Button>, 'onclick' | 'type' | 'children'> & {
  accept: string;
  onpick: (file: File) => void;
  children: Snippet;
} = $props();
let input: HTMLInputElement;
</script>

<input
  bind:this={input}
  hidden
  type="file"
  {accept}
  onchange={(e) => {
    const file = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (file) onpick(file);
  }}
/>
<Button {...button} onclick={() => input.click()}>{@render children()}</Button>
