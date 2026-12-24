<script lang="ts">
import { raccords } from '@/lib/continuity';
import type { Scene } from '@/lib/parse';

let { scenes }: { scenes: Scene[] } = $props();
const suivi = $derived(raccords(scenes));
</script>

      {#if suivi.length}
        <details class="rounded-control bg-input p-3 text-sm wrap-anywhere">
          <summary class="cursor-pointer font-semibold">Raccords du scénario</summary>
          {#each suivi as r (r.n+'-'+r.nom)}
            <p class="mt-2">Scène {r.n} · {r.nom} · {r.debut} → {r.fin}</p>
            {#if r.avant}
              <p class="text-fg-muted">À la fin de la scène {r.avant.n} : « {r.avant.fin} ». Les deux descriptions partent avec la demande d’image.</p>
            {/if}
          {/each}
        </details>
      {/if}
