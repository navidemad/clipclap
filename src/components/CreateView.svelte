<script lang="ts">
import { tick } from 'svelte';
import { draft, MODELS } from '@/lib/draft.svelte';
import { settings, writerName } from '@/lib/settings.svelte';
import AdaptChoices from './create/AdaptChoices.svelte';
import Proposal from './create/Proposal.svelte';
import SourceAcquire from './create/SourceAcquire.svelte';
import SourcePanel from './create/SourcePanel.svelte';
import Transcript from './create/Transcript.svelte';
import { card } from './ui';
import Notice from './ui/Notice.svelte';
import WritingProgress from './WritingProgress.svelte';

// Écran Créer : il assemble les blocs de create/ et garde ce qu'ils partagent (vidéo affichée,
// source en cours de changement, premier écran ou non).
let { ondone, onimport }: { ondone: () => void; onimport: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const chat = $derived(D.turns.length > 0);
const writer = $derived(writerName(settings.adaptationWriter));
let sourceVideo = $state<HTMLVideoElement>();
let manual = $state(false);
// Avec une vidéo, les six images clés allongent la colonne de gauche.
const besideVideo = $derived(!!draft.videoUrl && !chat && !draft.live);
const first = $derived(!manual && !draft.hasContent());
async function startText() {
  manual = true;
  await tick();
  document.getElementById('cTr')?.focus();
}
let changingSource = $state(false);

export async function showSource() {
  if (chat && !dis) changingSource = true;
  await tick();
  const panel = document.getElementById('sourcePanel');
  const field = panel?.querySelector<HTMLInputElement>('#cUrl:not(:disabled)');
  (field ?? panel)?.focus();
}

const transcriptSource = $derived(D.tsource || (D.transcript ? 'Collée à la main' : ''));
// L'avancement s'affiche à côté de l'action qui l'a lancé
const writingStatus = $derived(draft.asr ? '' : draft.status);
const modelSize = $derived(MODELS.find((m) => m.id === draft.model)?.label.match(/≈\s*\d+\s*Mo/)?.[0] || '');
</script>

{#snippet said()}
  <Transcript video={sourceVideo} {modelSize} onedit={() => (manual = true)} />
{/snippet}

{#snippet adapt()}
  <AdaptChoices {chat} {writer} {writingStatus} />
{/snippet}

{#if first}
  <section class="grid grid-cols-[minmax(0,1fr)_36%] overflow-hidden rounded-card border border-border-subtle bg-card" aria-labelledby="tHero">
    <div class="grid content-center gap-6 p-9">
      <div class="grid gap-2">
        <h2 id="tHero" class="text-xl font-semibold">Quelle vidéo veux-tu adapter ?</h2>
        <p class="max-w-[52ch] text-fg-muted">Choisis une vidéo, puis imagine de nouveaux personnages avec {writer}. Le Studio garde les images clés pour guider l’adaptation.</p>
      </div>
      <SourceAcquire {modelSize} />
      {#if dis}
        <p role="status" class="font-semibold text-info">{draft.status}</p>
      {:else}
        <div class="flex justify-center gap-6 text-sm font-semibold text-link">
          <button type="button" class="underline-offset-4 hover:underline" onclick={startText}>Partir d’une transcription</button>
          <button type="button" class="underline-offset-4 hover:underline" onclick={onimport}>Importer un film ou un scénario IA</button>
        </div>
      {/if}
    </div>
    <div class="relative">
      <img class="absolute inset-0 size-full object-cover" src="/affiche.svg" alt="Exemple de personnage, une orange en lunettes de soleil sur la plage" />
    </div>
  </section>
{:else}
<div class="grid gap-5">
  <div class="grid grid-cols-[minmax(320px,28%)_minmax(0,1fr)] items-start gap-5">
    <div class={besideVideo ? 'row-span-2' : 'contents'}>
      <SourcePanel {chat} {modelSize} bind:video={sourceVideo} bind:changing={changingSource} />
    </div>

    <div class="grid min-w-0 grid-cols-1 gap-4">
      {#if chat}
        <!-- Étape Adaptation : la proposition d'abord, le reste replié -->
        <Proposal {writer} {writingStatus} {ondone} />
        <details class="{card} group min-w-0">
          <summary class="flex cursor-pointer list-none items-baseline gap-3 [&::-webkit-details-marker]:hidden">
            <h2 class="text-lg font-semibold">Transcription</h2>
            <span class="min-w-0 grow truncate text-sm text-fg-muted">{D.transcript || 'Pas de transcription'}</span>
            <span class="text-sm text-link group-open:hidden">Modifier</span>
          </summary>
          <div class="mt-3">{@render said()}</div>
        </details>
      {:else}
        <section class="{card} grid gap-3">
          <div class="flex items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold">Transcription</h2>
            {#if transcriptSource}<span class="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">{transcriptSource}</span>{/if}
          </div>
          {@render said()}
        </section>
      {/if}
    </div>
    {#if besideVideo}
      <AdaptChoices {chat} {writer} {writingStatus} besideVideo />
    {/if}
  </div>
  {#if chat}
    <details class="{card} group min-w-0">
      <summary class="flex cursor-pointer list-none items-baseline gap-3 [&::-webkit-details-marker]:hidden">
        <h2 class="text-lg font-semibold">Ton adaptation</h2>
        <span class="min-w-0 grow truncate text-sm text-fg-muted">{draft.characterType}{D.changes ? `. ${D.changes}` : ''}</span>
        <span class="text-sm text-link group-open:hidden">Modifier</span>
      </summary>
      <div class="mt-3">{@render adapt()}</div>
    </details>
  {:else if !besideVideo}
    <section class="{card} grid gap-3.5">
      <h2 class="text-lg font-semibold">Ton adaptation</h2>
      {#if draft.live}
        <WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} />
      {:else}
        {@render adapt()}
        {#if writingStatus}
          <Notice tone="info" title={writingStatus} />
        {/if}
      {/if}
    </section>
  {/if}
</div>
{/if}
