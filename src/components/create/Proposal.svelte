<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { sanitizeClaudeProposal } from '@/lib/formatters/claudeProposal';
import { selectedWriter, settings, writerName } from '@/lib/settings.svelte';
import { renderMd } from '@/lib/text';
import AccountGuide from '../AccountGuide.svelte';
import { field } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import WritingProgress from '../WritingProgress.svelte';

// La proposition de l'IA, les demandes de modification, puis la validation qui ouvre la production.
let { writer, writingStatus, ondone }: { writer: string; writingStatus: string; ondone: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const editor = $derived(selectedWriter('changeWriter'));
const author = $derived(writerName(draft.lastWriter));
const mixed = $derived(D.turns.some((t) => t.who !== 'me' && writerName(t.who) !== author));
let ask = $state('');
async function generate() {
  if (await draft.generate()) ondone();
}
async function concept(n?: number) {
  if (n) await draft.chooseConcept(n);
  else await draft.moreConcepts();
  await tick();
  document.querySelector('#turns li:last-child')?.scrollIntoView({ block: 'start' });
}
async function sendAsk() {
  if (await draft.askChange(ask)) {
    ask = '';
    await tick();
    document.querySelector('#turns li:last-child')?.scrollIntoView({ block: 'start' });
  }
}
</script>

<!-- Étape Adaptation : la proposition d'abord, le reste replié -->
<section class="grid min-w-0 grid-cols-1 gap-4 rounded-card border border-border-subtle bg-card px-5 pt-5" aria-labelledby="tChat">
  <header class="flex flex-wrap items-center justify-between gap-2">
    <h2 id="tChat" class="text-lg font-semibold">{D.phase === 'concepts' ? 'Quel concept veux-tu développer ?' : mixed ? "Les propositions" : `La proposition de ${author}`}</h2>
  </header>
  <ol id="turns" class="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]" aria-label={mixed ? "Échange avec Claude et ChatGPT" : `Échange avec ${author}`}>
    {#each D.turns as t, i (i)}
      {#if t.who !== 'me'}
        <li class="md min-w-0 scroll-mt-5 [&_h4]:text-lg">
          {#if mixed}<p class="mb-1 text-xs font-semibold text-fg-muted">{writerName(t.who)}</p>{/if}
          {@html renderMd(sanitizeClaudeProposal(t.text))}
        </li>
      {:else if i === 0}
        <li class="justify-self-end rounded-md bg-accent-soft px-3 py-2 text-sm">
          {t.characterType ? `Demande envoyée pour des personnages de type « ${t.characterType} ».` : 'Demande d’adaptation envoyée.'}
        </li>
      {:else}
        <li class="max-w-[60ch] justify-self-end rounded-md bg-accent-soft px-3 py-2 text-sm whitespace-pre-wrap">
          {t.text.replace(/\n\n\(Reste à l'étape d'adaptation[\s\S]*$/, '')}
        </li>
      {/if}
    {/each}
  </ol>
  <footer class="sticky bottom-0 grid gap-3 border-t border-border-subtle bg-card py-4">
    {#if draft.live}
      <WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} />
    {:else if writingStatus}
      <Notice tone="info" title={writingStatus}>
        {#snippet aside()}<Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>{/snippet}
      </Notice>
    {/if}
    {#if D.phase === 'concepts'}
      {#if !dis}
        {#if !draft.concepts.length}
          <Notice tone="danger"><p>La liste est incomplète ou mal numérotée. Redemande trois concepts.</p></Notice>
        {:else}
          <p class="text-sm text-fg-muted">Choisis une idée de la dernière liste. {writer} écrira les scènes avant ta validation.</p>
        {/if}
        <div class="flex flex-wrap items-center gap-2">
          {#each draft.concepts as choice (choice.n)}
            <Button size="sm" title={choice.title} aria-label="Développer le concept {choice.n} — {choice.title}" onclick={() => concept(choice.n)}><span class="max-w-40 truncate">{choice.n} · {choice.title}</span></Button>
          {/each}
          <Button size="sm" variant="ghost" onclick={() => concept()}>Demander trois autres concepts</Button>
        </div>
      {/if}
    {:else}
      <div class="flex items-center gap-2">
        <label for="cAsk" class="sr-only">Demander une modification</label>
        <textarea id="cAsk" rows="2" class="{field} min-w-0 flex-1 resize-none" placeholder="Ex. Change la fin, rends le dragon plus drôle…" disabled={dis} bind:value={ask}></textarea>
        <Button size="sm" disabled={dis || !ask.trim()} title={dis ? draft.status : !ask.trim() ? "Écris d’abord ce que tu veux changer" : undefined} onclick={sendAsk}>Envoyer la modification</Button>
      </div>
      {#if !dis && D.phase!=='import' && settings.packageWriter!==settings.adaptationWriter}
        <AccountGuide writing site={settings.packageWriter==='claude'?'claude':'gpt'} target="writeFilm" />
      {/if}
      <div class="flex flex-wrap items-center justify-end gap-3">
        {#if !dis}
          <p class="mr-auto text-xs text-fg-muted">
            {#if D.phase === 'import'}
              Modifications avec {writerName(editor)}
            {:else if editor === settings.packageWriter}
              Modifications et scénario avec {writerName(editor)}
            {:else}
              Modifications avec {writerName(editor)} · Scénario avec {writerName(settings.packageWriter)}
            {/if}
          </p>
        {/if}
        <Button id="writeFilm" variant="primary" disabled={dis} title={dis ? draft.status : undefined} onclick={generate}>
          {D.phase === 'import' ? 'Reprendre l’import du scénario' : 'Valider l’adaptation et passer en production'}
          <ArrowRight size={18} aria-hidden="true" />
        </Button>
      </div>
    {/if}
  </footer>
</section>

<style>
  .md :global(h4) {
    font-weight: 700;
    margin: 1.3em 0 0.5em;
  }
  .md :global(h4:first-child) {
    margin-top: 0;
  }
  .md :global(p) {
    margin: 0.75em 0;
    line-height: 1.65;
  }
  .md :global(.metadata) {
    display: grid;
    grid-template-columns: 4rem minmax(0, 1fr);
    gap: 0.5rem;
    margin: 0.35em 0;
    padding: 0.5rem 0.75rem;
    background: var(--color-input);
    border-radius: var(--radius-control);
  }
  .md :global(.metadata > strong:first-child) {
    color: var(--color-info);
  }
  .md :global(ul),
  .md :global(ol) {
    margin: 0.3em 0;
    padding-left: 1.4em;
  }
  .md :global(ul) {
    list-style: disc;
  }
  .md :global(ol) {
    list-style: decimal;
  }
  .md :global(code) {
    background: var(--color-sunk);
    border-radius: var(--radius-xs);
    padding: 0 4px;
  }
</style>
