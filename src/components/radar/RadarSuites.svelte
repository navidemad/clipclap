<script lang="ts">
import { vitesseTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import type { Suite } from '@/lib/radarLecture';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Adapter from './Adapter.svelte';
import Avertissements from './Avertissements.svelte';
import type { ActionsRadar } from './actions';
import Nouvelle from './Nouvelle.svelte';
import Origine from './Origine.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Les parties suivantes d'une histoire déjà adaptée ou suivie : le lien est dit, et reste à confirmer sans concept commun.
let { liste, actions }: { liste: Suite[]; actions: ActionsRadar } = $props();
const titre = (video: string, legende?: string) => radar.lectures[video]?.resume || legende || 'sans légende';
</script>

<section aria-labelledby="radarSuites" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarSuites" class="text-lg font-semibold">Suites à faire</h2>
    <p class={hint}>Parties suivantes d’une histoire dont tu as adapté ou suivi un épisode, repérées par le numéro que ChatGPT lit dans la légende.</p>
  </div>
  {#if liste.length}
    <ul class="grid gap-3" aria-label="Suites repérées">
      {#each liste as s (s.ligne.video)}
        {@const l = s.ligne}
        {@const projet = actions.projets.get(s.reference.video)}
        {@const avant = projet?.startsWith('pkg:') ? projet : undefined}
        <li class="{card} grid grid-cols-[1fr_auto] items-start gap-4">
          <div class="grid gap-1.5">
            <Nouvelle video={l.video} />
            <Origine ligne={l} />
            <p class="text-sm font-semibold tabular-nums">{vuesEn(l)}</p>
            <p class="font-semibold [overflow-wrap:anywhere]" title={l.legende}>{titre(l.video, l.legende)}</p>
            <Accroche ligne={l} />
            <Avertissements liste={radar.lectures[l.video]?.avertissements ?? []} />
            <p class="text-sm [overflow-wrap:anywhere]">
              Après « {titre(s.reference.video, s.reference.legende).replace(/[\s.!…]+$/, '')} », que tu as {s.raison === 'adaptee' ? 'adaptée' : 'suivie'}.
              <span class="text-fg-muted">{s.memeHistoire ? 'Même histoire d’après ChatGPT.' : 'À confirmer : une chaîne peut publier plusieurs séries.'}</span>
              {#if avant}<span class="text-fg-muted">Ce nouveau projet ne reprend pas tes personnages : pour les garder, ouvre ta partie précédente et crée l’épisode suivant.</span>{/if}
            </p>
          </div>
          <div class="grid justify-items-end gap-2">
            <div class="flex items-center gap-2"><strong class="text-sm tabular-nums">{vitesseTexte(l)}</strong><TendanceBadge tendance={l.tendance} /></div>
            <div class="flex flex-wrap items-center justify-end gap-1">
              <Suivre ligne={l} seule />
              <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
              {#if avant}<Button size="sm" onclick={() => actions.onouvrir(avant)}>Ouvrir ta partie précédente</Button>{/if}
              <Adapter ligne={l} {actions} libelle="Adapter la partie {s.episode}" variant="secondary" />
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {:else}
    <p class={hint}>Aucune suite repérée. Elle apparaît ici quand une chaîne publie la partie suivante d’une vidéo que tu as adaptée ou suivie, jusqu’à 30 jours après, une fois sa légende lue par ChatGPT.</p>
  {/if}
</section>
