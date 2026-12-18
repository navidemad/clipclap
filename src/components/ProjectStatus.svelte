<script lang="ts">
import { onMount } from 'svelte';
import { issue } from '@/lib/feedback.svelte';
import UpdateBanner from './UpdateBanner.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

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
<UpdateBanner />
{#if issue.text}
  <div class="sticky top-[calc(var(--bandeau,0px)+0.5rem)] z-20 rounded-control bg-card">
    <Notice tone="danger">{issue.text}
      {#snippet aside()}<Button size="sm" aria-label="Fermer le message d’erreur" onclick={()=>issue.text=''}>Fermer</Button>{/snippet}
    </Notice>
  </div>
{/if}
