<script lang="ts">
import { production } from '@/lib/production.svelte';
import MixButton from '../MixButton.svelte';

let { open = $bindable() }: { open: boolean } = $props();
</script>

<div class="flex flex-wrap items-center gap-3">
  <MixButton bind:open />
  <span class="text-xs text-fg-muted">{production.mix.yellow ? 'Texte jaune' : 'Texte blanc'}</span>
</div>
