<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { etiquetteLangue, type Ligne, lienVideo, pourcent, vitesseTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { card, hint, sectionHead } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';
import Nouvelle from './Nouvelle.svelte';
import Pepite from './Pepite.svelte';
import Sparkline from './Sparkline.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Trois choix argumentés : le créateur doit pouvoir décider en moins d'une minute (docs/architecture/radar/06-consultation.md).
let { choix, occupe, onadapter }: { choix: Ligne[]; occupe: boolean; onadapter: (url: string) => void } = $props();
const langue = (a: string) => etiquetteLangue(radar.data?.profiles[a]);
</script>

<section aria-labelledby="radarUne" class="grid gap-3">
  <div class={sectionHead}>
    <h2 id="radarUne" class="text-lg font-semibold">À adapter maintenant</h2>
    <p class={hint}>Vitesse, élan, écart avec la chaîne et partages, comparés aux autres vidéos du relevé</p>
  </div>
  {#if choix.length}
    <div class="grid grid-cols-3 gap-5">
      {#each choix as l (l.video)}
        {@const lecture = radar.lectures[l.video]}
        <article class="{card} grid content-start gap-2.5">
          <div class="flex flex-wrap items-center gap-2"><p class="{hint} tabular-nums">{langue(l.auteur)} · @{l.auteur}</p><Pepite video={l.video} /><Nouvelle video={l.video} /></div>
          {#if lecture?.resume}
            <p class="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={l.legende}>{lecture.resume}</p>
          {:else if l.legende}<p class="line-clamp-2 font-semibold [overflow-wrap:anywhere]">{l.legende}</p>{/if}
          <Accroche ligne={l} />
          {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
          <div class="grid gap-1">
            <p class="text-xl font-semibold tabular-nums">{vuesEn(l)}</p>
            <div class="flex flex-wrap items-center gap-2">
              <p class="text-sm tabular-nums"><strong>{vitesseTexte(l)}</strong> <span class="text-fg-muted">au dernier relevé</span></p>
              <TendanceBadge tendance={l.tendance} />
            </div>
          </div>
          {#if (radar.series[l.video]?.length ?? 0) >= 2}<Sparkline points={radar.series[l.video]} largeur={240} hauteur={36} />{/if}
          {#if l.raisons.length}
            <ul class="flex flex-wrap gap-1.5" aria-label="Pourquoi elle ressort">
              {#each l.raisons as r (r)}<li class="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-link">{r}</li>{/each}
            </ul>
          {/if}
          <p class="{hint} tabular-nums">{pourcent(l.jaime, '%')} j’aime · {pourcent(l.partage, '‰')} partages</p>
          <div class="mt-1 flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" disabled={occupe} title={occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => onadapter(lienVideo(l))}>Adapter cette vidéo</Button>
            <a class="inline-flex items-center gap-1.5 text-xs text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(l)}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>
            <Suivre video={l.video} />
            <Button size="sm" variant="ghost" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
          </div>
        </article>
      {/each}
    </div>
  {:else}
    <p class={hint}>Aucune vidéo ne se détache encore. Il faut au moins 30 vidéos de 5 chaînes, dont la vitesse est connue, pour les comparer.</p>
  {/if}
</section>
