<script lang="ts">
import { radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import RadarLecture from './RadarLecture.svelte';

// Ce qui a changé depuis ta visite précédente, pour reprendre là où tu t'étais arrêté (R06).
let { suites, concepts, onvoir }: { suites: number; concepts: number; onvoir: () => void } = $props();
const date = (t: number) =>
  new Date(t).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const pluriel = (n: number, un: string, plusieurs: string) => `${n} ${n > 1 ? plusieurs : un}`;
const videos = $derived(radar.nouvelles.size);
const parties = $derived(
  [
    videos && pluriel(videos, 'nouvelle vidéo', 'nouvelles vidéos'),
    suites && pluriel(suites, 'nouvelle suite', 'nouvelles suites'),
    concepts &&
      pluriel(concepts, 'idée en plusieurs langues avec une nouvelle version', 'idées en plusieurs langues avec une nouvelle version'),
  ].filter(Boolean),
);
</script>

{#if radar.visite !== null}
  <section aria-label="Depuis ta dernière visite" class="flex flex-wrap items-center gap-3 rounded-card border border-border-subtle bg-card px-cartes py-bloc">
    <p class="mr-auto text-sm">
      <span class="font-semibold">Depuis ta visite de {date(radar.visite)}</span>
      <span class="text-fg-muted"> · {parties.length ? parties.join(' · ') : 'rien de nouveau dans le Radar'}</span>
    </p>
    {#if Object.keys(radar.lectures).length}<RadarLecture bref />{/if}
    {#if videos}
      <Button size="sm" aria-pressed={radar.filtres.nouvelles} onclick={onvoir}>{radar.filtres.nouvelles ? 'Voir toutes les vidéos' : videos > 1 ? `Voir les ${videos} nouvelles` : 'Voir la nouvelle'}</Button>
    {:else}
      <p class={hint}>Nouveau relevé toutes les 4 h.</p>
    {/if}
  </section>
{/if}
