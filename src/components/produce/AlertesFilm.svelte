<script lang="ts">
import type { ComponentProps } from 'svelte';
import { qualitySummary } from '@/lib/quality';
import Verifications from '../Verifications.svelte';

// Avant le montage, on vient générer les vidéos : « À vérifier » n’y paraît que si une vidéo reçue est signalée.
let props: ComponentProps<typeof Verifications> = $props();
// Régler la dernière alerte ne doit pas faire disparaître l’encart sous les yeux : une fois paru, il reste jusqu’à la sortie de l’étape.
let paru = $state(false);
$effect(() => {
  if (qualitySummary(props.clips).flagged) paru = true;
});
</script>

{#if paru}
  <div class="col-start-1 min-w-0" role="group" aria-label="Vidéos signalées"><Verifications {...props} auto={false} /></div>
{/if}
