<script lang="ts">
import { raccords } from '@/lib/continuity';
import { mouvements, type Scene } from '@/lib/parse';

import Notice from '../ui/Notice.svelte';

let { scenes }: { scenes: Scene[] } = $props();
const erreurs = $derived(mouvements(scenes).flatMap((m, i) => (m.erreur ? ['Scène ' + scenes[i].n + ' · ' + m.erreur] : [])));
const suivi = $derived(raccords(scenes));
const ecarts = $derived(suivi.filter((r) => r.ecart));
</script>

      {#if erreurs.length}
        <Notice tone="warning" title="Mouvements à vérifier">
          {#each erreurs as erreur (erreur)}<p>{erreur}</p>{/each}
          <p>Sans correction, Grok utilisera la description de ces scènes sans les phases ni les postures.</p>
        </Notice>
      {/if}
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
