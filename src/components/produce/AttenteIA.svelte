<script lang="ts">
import Square from '@lucide/svelte/icons/square';
import { elapsed } from '@/lib/text';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Une demande de texte partie à l’IA : depuis combien de temps, et de quoi l’arrêter.
let { titre, depuis, onarreter }: { titre: string; depuis: number; onarreter: () => void } = $props();
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

<Notice tone="info" title={titre}>
  <p>Ton texte reste en place tant que tu n’as pas accepté le nouveau.</p>
  {#snippet aside()}<Button size="sm" onclick={onarreter}><Square size={16} aria-hidden="true" />Arrêter</Button>{/snippet}
  {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(depuis, now)}</p>{/snippet}
</Notice>
