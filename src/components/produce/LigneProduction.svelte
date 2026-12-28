<script lang="ts">
import Loader2 from '@lucide/svelte/icons/loader-circle';
import type { ComponentProps } from 'svelte';
import type { MediaProgress } from '@/lib/mediaProgress';
import { production } from '@/lib/production.svelte';
import { elapsed } from '@/lib/text';
import TempsRestant from './TempsRestant.svelte';

// Une production sur une seule ligne, dans la file : ce qui tourne, depuis quand, puis la barre et le temps restant.
let {
  active,
  video,
  apres,
  suite,
}: {
  active: MediaProgress[];
  video: boolean;
  /** Ce qui finit encore après un arrêt demandé : « cette tâche », « ces vidéos ». */
  apres: string;
  suite?: ComponentProps<typeof TempsRestant>;
} = $props();
const depuis = $derived(active.length ? Math.min(...active.map((l) => l.since)) : 0);
const titre = $derived(active.length > 1 ? `${active.length} ${video ? 'vidéos' : 'images'} en cours` : active[0]?.title);
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

{#if titre || production.brouillon}
  <span class="flex items-center gap-2 text-sm font-semibold text-info"><Loader2 size={16} class="shrink-0 animate-spin" aria-hidden="true" /><span role="status">{[titre, production.brouillon && `Claude écrit la consigne vidéo de la scène ${production.brouillon}`].filter(Boolean).join(' · ')}</span></span>
  {#if depuis}<span class="text-sm text-fg-muted tabular-nums"><span class="sr-only">Temps écoulé </span>{elapsed(depuis, now)}</span>{/if}
{/if}
{#if production.pausing}<span class="text-sm">Arrêt après {apres}…</span>
{:else if suite}<TempsRestant {...suite} />{/if}
