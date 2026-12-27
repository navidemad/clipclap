<script lang="ts">
import { essais } from '@/lib/essais';
import { type Job, production } from '@/lib/production.svelte';
import { estHiggsfield, siteName } from '@/lib/tabs';
import Button from '../ui/Button.svelte';
import Essai from './Essai.svelte';
import ProductionCounts from './ProductionCounts.svelte';

let {
  pilot,
  proposer,
  onview,
  onshow,
  onselect,
  counts,
}: {
  pilot?: Job;
  proposer: boolean;
  onview: (url: string, video: boolean) => void;
  onshow: (j: Job) => void;
  onselect: (n: number) => void;
  counts: boolean;
} = $props();
const tests = $derived(proposer && production.pkg && !production.running ? essais(production.pkg.scenes, production.ready) : []);
</script>
  {#if tests.length}
    <details class="rounded-control bg-input p-3 text-sm">
      <summary class="cursor-pointer font-semibold">Tester la réalisation avant le lot</summary>
      <p class="mt-2 text-fg-muted">Teste une scène à la fois. Chaque vidéo reçue sera conservée pour le film.</p>
      {#each tests as essai (essai.n)}
        {const job=$derived(production.producer('video:'+essai.n))}
        {#if job}
          {#key job}
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span class="min-w-0 flex-1 wrap-anywhere">{essai.raison} · {essai.titre} · {essai.duree} s</span>
              <Essai {job} {onselect}/>
            </div>
          {/key}
        {/if}
      {/each}
    </details>
  {/if}

  {#if pilot && !production.running}
    {const clip = $derived(production.urls[pilot.out])}
    <div class="flex flex-wrap items-center gap-3">
      {#if clip}
        <Button onclick={() => onview(clip, true)}>Écouter la scène {pilot.n}</Button>
        <Button variant="ghost" onclick={() => pilot && onshow(pilot)}>Voir la scène pour la refaire</Button>
        <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
      {:else}
        <Button onclick={() => { if (!pilot) return; if (pilot.n) onselect(pilot.n); production.runOne(pilot.id); }}>Tester la voix · Générer uniquement la scène {pilot.n}</Button>
        <span class="text-sm text-fg-muted">{estHiggsfield(production.prochainMoteur) ? `Payant avec ${siteName(production.prochainMoteur)}` : '1 génération sur Grok'} · Cette scène dure {pilot.duration} s. La prise sera conservée pour le film.</span>
      {/if}
    </div>
  {/if}

  {#if counts}<ProductionCounts />{/if}
