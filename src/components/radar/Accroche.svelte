<script lang="ts">
import { LANGUES, type Ligne, langueDe } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';

// La première réplique, pour juger l'histoire sans ouvrir la vidéo. Traduite par ChatGPT dès que la légende est lue ;
// avant cela, on montre l'original avec sa langue. L'original reste toujours lisible en infobulle.
let { ligne, detail = false }: { ligne: Pick<Ligne, 'video' | 'auteur' | 'accroche'>; detail?: boolean } = $props();
const originale = $derived(ligne.accroche?.trim() ?? '');
const traduite = $derived(radar.lectures[ligne.video]?.accroche ?? '');
const langue = $derived(LANGUES[langueDe(radar.data?.profiles[ligne.auteur])] ?? '');
</script>

{#if originale}
  <figure class="grid gap-0.5 border-l-2 border-accent pl-2.5">
    <blockquote class="text-sm italic [overflow-wrap:anywhere]" title={traduite ? originale : undefined}>« {traduite || originale} »</blockquote>
    <figcaption class="text-xs text-fg-muted">
      {traduite ? 'Accroche traduite par ChatGPT' : `Accroche en ${langue || 'langue d’origine'}`}{detail && traduite ? ` · original : « ${originale} »` : ''}
    </figcaption>
  </figure>
{/if}
