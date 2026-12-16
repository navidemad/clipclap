<script lang="ts">
import { onMount } from 'svelte';
import Button from './ui/Button.svelte';

let { ready, failure, restored = $bindable() }: { ready: boolean; failure: string; restored: string } = $props();
let mounted = $state(false);
onMount(() => {
  mounted = true;
});
const message = $derived(!mounted || failure ? '' : ready ? restored : 'Ouverture des projets…');
</script>

<div class={!message ? 'sr-only' : ready ? 'flex items-center justify-between gap-4 rounded-card border border-border-subtle bg-card px-5 py-3 text-sm' : 'text-fg-muted'}>
  <p role="status">{message}</p>
  {#if ready && message}<Button variant="ghost" onclick={() => restored = ''}>Fermer</Button>{/if}
</div>
