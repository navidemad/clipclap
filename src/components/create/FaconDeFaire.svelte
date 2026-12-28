<script lang="ts">
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import Repeat2 from '@lucide/svelte/icons/repeat-2';
import { facons } from '@/lib/creation';
import { draft } from '@/lib/draft.svelte';
import { sectionHead } from '../ui';
import Vignette from './Vignette.svelte';

// Ce que l’IA doit faire de la source, demandé dès qu’elle est là : ce choix change toute l’histoire. La demande le montre encore.
const D = $derived(draft.d);
const busy = $derived(draft.busy ? draft.status || 'Opération en cours' : undefined);
</script>

<section class="grid gap-bloc" aria-labelledby="tFaconSource">
  <div class={sectionHead}><h3 id="tFaconSource" class="text-lg font-semibold">Que doit en faire l’IA ?</h3><p class="text-sm text-fg-muted">Tu pourras encore changer avant l’envoi.</p></div>
  <div class="grid grid-cols-2 gap-bloc" role="group" aria-labelledby="tFaconSource">
    {#each facons(D) as f (f.titre)}
      {const Icone = $derived(f.libre ? Lightbulb : D.idea != null ? Clapperboard : Repeat2)}
      <Vignette enLigne titre={f.titre} detail={f.detail} choisi={!!D.reinvent === f.libre} {busy} onclick={() => draft.choisirFacon(f.libre)}>
        {#snippet visuel()}<span class="grid w-16 shrink-0 place-items-center bg-sunk text-link" aria-hidden="true"><Icone size={24} /></span>{/snippet}
        {#snippet extra()}<span class="text-sm">{f.exemple}</span>{/snippet}
      </Vignette>
    {/each}
  </div>
</section>
