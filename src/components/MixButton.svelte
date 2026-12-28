<script lang="ts">
import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
import { production } from '@/lib/production.svelte';
import Button from './ui/Button.svelte';

// Ouvre « Sous-titres et coupe » sur place (`MixEditor`), à la place de la fiche de scène ou des sous-titres.
// Au montage, le titre du bloc est juste à côté : le bouton dit seulement « Modifier ».
let { open = $bindable(false), montage = false }: { open?: boolean; montage?: boolean } = $props();
</script>
<Button size="sm" id="ouvrirMixage" aria-expanded={open} aria-label={montage ? 'Modifier les sous-titres et la coupe' : undefined} disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={() => (open = true)}><SlidersHorizontal size={16} aria-hidden="true" />{montage ? 'Modifier' : 'Sous-titres et coupe'}</Button>
