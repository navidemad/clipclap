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
const essaiVoix = $derived(production.running ? undefined : pilot);
const clip = $derived(essaiVoix && production.urls[essaiVoix.out]);
</script>
  {#if tests.length || (essaiVoix && !clip)}
    <details class="rounded-control bg-input p-3 text-sm">
      <summary class="cursor-pointer font-semibold">Essayer avant le lot</summary>
      <p class="mt-2 text-fg-muted">Teste une scène à la fois. Chaque vidéo reçue sera conservée pour le film.</p>
      {#if essaiVoix && !clip}
        <div class="mt-2 flex flex-wrap items-center gap-2">
          <span class="min-w-0 flex-1 wrap-anywhere">Voix · {essaiVoix.duration} s · {estHiggsfield(production.prochainMoteur) ? `Payant avec ${siteName(production.prochainMoteur)}` : '1 génération sur Grok'}</span>
          <Button size="sm" onclick={() => { if (!essaiVoix) return; if (essaiVoix.n) onselect(essaiVoix.n); production.runOne(essaiVoix.id); }}>Tester la voix · Générer uniquement la scène {essaiVoix.n}</Button>
        </div>
      {/if}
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

  {#if essaiVoix && clip}
    <div class="flex flex-wrap items-center gap-3">
      <Button onclick={() => clip && onview(clip, true)}>Écouter la scène {essaiVoix.n}</Button>
      <Button variant="ghost" onclick={() => essaiVoix && onshow(essaiVoix)}>Voir la scène pour la refaire</Button>
      <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
    </div>
  {/if}

  {#if counts}<ProductionCounts />{/if}
