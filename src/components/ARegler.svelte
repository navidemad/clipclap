<script lang="ts">
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import { aRegler } from '@/lib/refs';
import Button from './ui/Button.svelte';

// Visible dans le bandeau à toutes les étapes : après une absence, on voit tout de suite qu’un geste est attendu.
let { count, onopen }: { count: number; onopen: () => void } = $props();
const badge = $derived(aRegler(count));
</script>

<div aria-live="polite" class="contents">
  {#if badge}
    <Button variant="ghost" size="sm" class="shrink-0" aria-label={badge.aria} onclick={onopen}>
      <CircleAlert size={16} class="shrink-0 text-danger" aria-hidden="true" /><span class="font-semibold text-danger">{badge.label}</span>
    </Button>
  {/if}
</div>
