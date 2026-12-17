<script lang="ts">
import { raccords } from '@/lib/continuity';
import type { Scene } from '@/lib/parse';

let { scenes }: { scenes: Scene[] } = $props();
const suivi = $derived(raccords(scenes));
const ecarts = $derived(suivi.filter((r) => r.ecart));
</script>

      {#if suivi.length}
        <details class="rounded-control bg-input p-3 text-sm wrap-anywhere" open={!!ecarts.length}>
          <summary class="cursor-pointer font-semibold">Raccords du scénario · {ecarts.length ? ecarts.length+' à vérifier' : 'Aucun écart détecté'}</summary>
          {#each suivi as r (r.n+'-'+r.nom)}
            <p class="mt-2">Scène {r.n} · {r.nom} · {r.debut} → {r.fin}</p>
            {#if r.ecart}
              <p class="text-warning">Départ différent. Pour le raccord, la génération reprendra la fin de la scène {r.ecart.n} (« {r.ecart.fin} »). Vérifie ce passage avant de lancer le lot.</p>
            {/if}
          {/each}
        </details>
      {/if}
