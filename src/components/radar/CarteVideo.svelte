<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { type Ligne, lienVideo, vitesseTexte, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Adapter from './Adapter.svelte';
import Avertissements from './Avertissements.svelte';
import type { ActionsRadar } from './actions';
import Nouvelle from './Nouvelle.svelte';
import Origine from './Origine.svelte';
import Pepite from './Pepite.svelte';
import Preuves from './Preuves.svelte';
import Sortie from './Sortie.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// La même carte pour les choix du moment et les pépites : histoire, chiffres, preuves, action.
let { ligne: l, actions }: { ligne: Ligne; actions: ActionsRadar } = $props();
const lecture = $derived(radar.lectures[l.video]);
const pepite = $derived(radar.pepites.find((p) => p.ligne.video === l.video));
</script>

<article class="{card} flex flex-col gap-2.5">
  <Origine ligne={l} />
  <div class="flex flex-wrap items-center gap-2 empty:hidden">{#if radar.onglet !== 'pepites'}<Pepite video={l.video} />{/if}<Nouvelle video={l.video} /></div>
  {#if lecture?.resume || l.legende}<p class="line-clamp-2 font-semibold [overflow-wrap:anywhere]" title={l.legende}>{lecture?.resume || l.legende}</p>{/if}
  <Accroche ligne={l} />
  {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
  <div class="grid gap-1">
    <p class="text-xl font-semibold tabular-nums">{vuesEn(l)}</p>
    <div class="flex flex-wrap items-center gap-2">
      <p class="text-sm text-fg-muted tabular-nums">{vitesseTexte(l)}</p>
      {#if radar.estSortie.has(l.video)}<Sortie ligne={l} />{:else}<TendanceBadge tendance={l.tendance} />{/if}
    </div>
  </div>
  {#if pepite}
    <Preuves liste={pepite.preuves} />
  {:else if l.raisons.length}
    <ul class="flex flex-wrap gap-1.5" aria-label="Pourquoi elle ressort">
      {#each l.raisons as r (r)}<li class="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-link">{r}</li>{/each}
    </ul>
  {/if}
  <!-- Les actions restent alignées en bas, quelle que soit la longueur de l'histoire. -->
  <div class="mt-auto flex flex-wrap items-center gap-2 pt-1">
    <Adapter ligne={l} {actions} />
    <a class="inline-flex items-center gap-1.5 text-xs text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(l)}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>
    <Suivre ligne={l} seule />
    <Button size="sm" variant="ghost" aria-label="Fiche, @{l.auteur}" onclick={() => (radar.fiche = l.video)}>Fiche</Button>
  </div>
</article>
