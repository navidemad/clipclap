<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import { passerMiniature } from '@/lib/filmSteps';
import { production } from '@/lib/production.svelte';
import Button from '../ui/Button.svelte';
import BarreEtape from './BarreEtape.svelte';

// Images des scènes reçues : le créateur les regarde, puis ouvre lui-même la miniature, comme il passe des planches aux images.
let { onpasser }: { onpasser: () => void } = $props();
const nom = $derived(passerMiniature(production.propositions.length));
</script>

<BarreEtape {nom} texte="Tes images te plaisent ? Rien n’est généré tant que tu ne le demandes pas.">
  <Button id="nextStep" variant="primary" onclick={onpasser}>{nom}<ArrowRight size={16} aria-hidden="true" /></Button>
</BarreEtape>
