<script lang="ts">
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Les consignes vidéo s’écrivent avant tout prix : où en est l’IA, et ce qui n’a pas été enregistré.
const ecriture = $derived(production.ecritureMagi?.projet === production.pkg?.id ? production.ecritureMagi : undefined);
</script>

{#if !production.running && !ecriture && production.state.brouillonEnAttente != null}
  <Notice tone="warning" title="Consigne vidéo non enregistrée · Scène {production.state.brouillonEnAttente}">
    Vérifie ton quota Claude avant de reprendre l’écriture après la validation des images. Une demande a pu être envoyée.
  </Notice>
{/if}
{#if ecriture}
  <Notice tone="info" title="{writerName(storyWriter())} écrit les consignes vidéo">
    <p aria-live="polite">Scène {ecriture.n} · {ecriture.fait + 1} sur {ecriture.total}. Aucune vidéo n’est demandée.</p>
    {#snippet aside()}<Button size="sm" onclick={() => production.arreterMagi()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}
  </Notice>
{/if}
