<script lang="ts">
import { production } from '@/lib/production.svelte';
import Button from './ui/Button.svelte';

// Ouvre « Musique et sous-titres » sur place (`MixEditor`), à la place de la fiche de scène ou des sous-titres.
let { open = $bindable(false) }: { open?: boolean } = $props();
</script>
<Button size="sm" id="ouvrirMixage" aria-expanded={open} disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={() => (open = true)}>Musique et sous-titres</Button>
