<script lang="ts">
import { etiquetteLangue, lienVideo, vitesseTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import type { Suite } from '@/lib/radarLecture';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';
import Nouvelle from './Nouvelle.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Les parties suivantes d'une histoire déjà adaptée ou suivie : le lien est dit, et reste à confirmer sans concept commun.
let { liste, occupe, onadapter }: { liste: Suite[]; occupe: boolean; onadapter: (url: string) => void } = $props();
const titre = (video: string, legende?: string) => radar.lectures[video]?.resume || legende || 'sans légende';
</script>

<section aria-labelledby="radarSuites" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarSuites" class="text-lg font-semibold">Suites à faire</h2>
    <p class={hint}>Parties suivantes d’une histoire dont tu as adapté ou suivi un épisode, repérées par le numéro écrit dans la légende.</p>
  </div>
  {#if liste.length}
    <ul class="grid gap-3" aria-label="Suites repérées">
      {#each liste as s (s.ligne.video)}
        {@const l = s.ligne}
        <li class="{card} grid grid-cols-[1fr_auto] items-start gap-4">
          <div class="grid gap-1.5">
            <Nouvelle video={l.video} />
            <p class="{hint} tabular-nums">Partie {s.episode} · {etiquetteLangue(radar.data?.profiles[l.auteur])} · @{l.auteur} · {vuesEn(l)}</p>
            <p class="font-semibold [overflow-wrap:anywhere]" title={l.legende}>{titre(l.video, l.legende)}</p>
            <Accroche ligne={l} />
            <Avertissements liste={radar.lectures[l.video]?.avertissements ?? []} />
            <p class="text-sm [overflow-wrap:anywhere]">
              Après « {titre(s.reference.video, s.reference.legende).replace(/[\s.!…]+$/, '')} », que tu as {s.raison === 'adaptee' ? 'adaptée' : 'suivie'}.
              <span class="text-fg-muted">{s.memeHistoire ? 'Même histoire d’après ChatGPT.' : 'À confirmer : une chaîne peut publier plusieurs séries.'}</span>
            </p>
          </div>
          <div class="grid justify-items-end gap-2">
            <div class="flex items-center gap-2"><strong class="text-sm tabular-nums">{vitesseTexte(l)}</strong><TendanceBadge tendance={l.tendance} /></div>
            <div class="flex flex-wrap items-center justify-end gap-1">
              <Suivre video={l.video} />
              <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
              <Button size="sm" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => onadapter(lienVideo(l))}>Adapter la partie {s.episode}</Button>
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {:else}
    <p class={hint}>Aucune suite repérée. Elle apparaît ici quand une chaîne publie la partie suivante d’une vidéo que tu as adaptée ou suivie, tant que les deux sont dans le relevé.</p>
  {/if}
</section>
