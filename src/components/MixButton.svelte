<script lang="ts">
import { production } from '@/lib/production.svelte';
import Button from './ui/Button.svelte';

// Ouvre « Musique et sous-titres » sur place (`MixEditor`), à la place de la fiche de scène ou des sous-titres.
// Au montage, la musique a son propre bloc : le bouton n’ouvre que les sous-titres.
let { open = $bindable(false), montage = false }: { open?: boolean; montage?: boolean } = $props();
</script>
<Button size="sm" id="ouvrirMixage" aria-expanded={open} aria-label={montage ? 'Modifier les sous-titres et la coupe' : undefined} disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={() => (open = true)}>{montage ? 'Modifier' : 'Musique et sous-titres'}</Button>
