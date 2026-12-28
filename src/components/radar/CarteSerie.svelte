<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import Search from '@lucide/svelte/icons/search';
import { etiquetteLangue, vuesCourtes, vuesEn } from '@/lib/radar';
import { radar } from '@/lib/radarEtat.svelte';
import { nomEpisode, partiesTexte, pisteSerie, type Serie, tenueTexte } from '@/lib/radarSeries';
import { card, hint, lienIcone } from '../ui';
import Button from '../ui/Button.svelte';
import Accroche from './Accroche.svelte';
import Adapter from './Adapter.svelte';
import Avertissements from './Avertissements.svelte';
import type { ActionsRadar } from './actions';
import Nouvelle from './Nouvelle.svelte';
import Pepite from './Pepite.svelte';
import Suivre from './Suivre.svelte';

// Une histoire en plusieurs parties : de quoi elle parle, si le public reste, et par où commencer.
let { serie: s, actions }: { serie: Serie; actions: ActionsRadar } = $props();
// Les dernières parties, pour que la carte reste comparable aux autres quand la série en compte trente.
const VISIBLES = 5;
const depart = $derived(s.episodes[0]);
const lecture = $derived(radar.lectures[depart.ligne.video]);
const visibles = $derived(s.episodes.length > VISIBLES ? [depart, ...s.episodes.slice(1 - VISIBLES)] : s.episodes);
const maximum = $derived(Math.max(1, ...visibles.map((e) => e.ligne.vues)));
const pepite = $derived(s.episodes.find((e) => radar.pepites.some((p) => p.ligne.video === e.ligne.video)));
const nouvelle = $derived(s.episodes.find((e) => radar.nouvelles.has(e.ligne.video)));
const chaine = $derived(`https://www.tiktok.com/@${s.auteur}`);
/** Le début de l’histoire existe sur TikTok sans être dans le Radar : le chercher passe avant d’adapter une suite. */
const debutManque = $derived(depart.numero !== null && depart.numero > 1);
const adapter = $derived({
  ...actions,
  onadapter: (url: string) => actions.onadapter(url, { actions: [pisteSerie(s, depart)] }),
});
</script>

<article class="{card} flex flex-col gap-bloc">
  <p class="{hint} tabular-nums">{[etiquetteLangue(radar.profiles[s.auteur]), `@${s.auteur}`, partiesTexte(s)].filter(Boolean).join(' · ')}</p>
  <div class="flex flex-wrap items-center gap-2">
    <h3 class="text-lg font-semibold [overflow-wrap:anywhere]">{s.nom}</h3>
    {#if pepite}<Pepite video={pepite.ligne.video} />{/if}
    {#if nouvelle}<Nouvelle video={nouvelle.ligne.video} />{/if}
  </div>
  {#if lecture?.resume}<p class="[overflow-wrap:anywhere]" title={depart.ligne.legende}>{lecture.resume}</p>{/if}
  <Accroche ligne={depart.ligne} />
  {#if lecture}<Avertissements liste={lecture.avertissements} />{/if}
  <div class="grid gap-1">
    <p class="text-xl font-semibold tabular-nums">{vuesCourtes(s.vues)} vues{s.episodes.length > 1 ? ' par partie' : ''}</p>
    {#if s.tenue}<p class="text-sm text-fg-muted tabular-nums">{tenueTexte(s.tenue)}</p>
    {:else if s.episodes.some((e) => e.ligne.heures < 6)}<p class="text-sm text-fg-muted">Trop tôt pour comparer les parties.</p>{/if}
  </div>
  <ul class="grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-2 gap-y-1 text-xs tabular-nums" aria-label="Parties vues de « {s.nom} »">
    {#each visibles as e (e.ligne.video)}
      <li class="col-span-3 grid grid-cols-subgrid items-center">
        <button type="button" class="{lienIcone} whitespace-nowrap font-semibold text-link" title="Voir la fiche" onclick={() => (radar.fiche = e.ligne.video)}>{nomEpisode(e)}</button>
        <span class="h-1.5 overflow-hidden rounded-full bg-sunk" aria-hidden="true"><span class="block h-full rounded-full bg-link" style:width="{Math.max(2, (e.ligne.vues / maximum) * 100)}%"></span></span>
        <span class="text-fg-muted">{vuesEn(e.ligne)}</span>
      </li>
    {/each}
  </ul>
  {#if s.episodes.length > visibles.length}<p class={hint}>Et {s.episodes.length - visibles.length} autres parties entre les deux.</p>{/if}
  {#if debutManque}<p class={hint}>Le Radar n’a pas vu la partie 1. Cherche-la sur la chaîne pour partir du début.</p>{/if}
  <!-- Les actions restent alignées en bas, quelle que soit la longueur de l'histoire. -->
  <div class="mt-auto flex flex-wrap items-center gap-2 pt-1">
    {#if debutManque}<Button size="sm" variant="primary" title="La chaîne @{s.auteur} s’ouvre dans ton navigateur" onclick={() => window.open(chaine, '_blank', 'noopener,noreferrer')}><Search size={16} aria-hidden="true" />Chercher le début sur TikTok</Button>{/if}
    <Adapter ligne={depart.ligne} actions={adapter} variant={debutManque ? 'secondary' : 'primary'} libelle={depart.numero === null ? 'Adapter la première vidéo' : `Adapter la partie ${depart.numero}`} />
    {#if !debutManque}<a class="{lienIcone} text-xs text-link" target="_blank" rel="noopener noreferrer" href={chaine}>Voir la chaîne<ExternalLink size={14} aria-hidden="true" /></a>{/if}
    <Suivre ligne={depart.ligne} seule />
  </div>
</article>
