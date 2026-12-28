<script lang="ts">
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { sanitizeClaudeProposal } from '@/lib/formatters/claudeProposal';
import { decouperConcepts } from '@/lib/parse';
import { demandeRetouches, type Retouche } from '@/lib/relectureHistoire';
import { writerName } from '@/lib/settings.svelte';
import { elapsed, renderMd } from '@/lib/text';
import { choixNarratif, type Variantes } from '@/lib/variantes';
import { field } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import WritingProgress from '../WritingProgress.svelte';
import RelectureHistoire from './RelectureHistoire.svelte';
import RepliquesModifiees from './RepliquesModifiees.svelte';

// La proposition de l'IA et les demandes de modification. La validation est dans l’en-tête d’étape :
// elle lit l’accroche et la fin choisies, qu’une modification envoyée ou « Fermer sans modifier » efface.
let {
  writer,
  writingStatus,
  accroche = $bindable(''),
  fin = $bindable(''),
}: { writer: string; writingStatus: string; accroche?: string; fin?: string } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const author = $derived(writerName(draft.lastWriter));
const mixed = $derived(D.turns.some((t) => t.who !== 'me' && writerName(t.who) !== author));
let ask = $state('');
let options = $state<Variantes>();
// L’IA qui a donné ces choix, même si le réglage change ensuite.
let conseiller = $state('');
const choisi = $derived(!!(accroche || fin));
function fermer() {
  options = undefined;
  accroche = fin = '';
}
const plusieurs = $derived(D.turns.length >= 3 && D.turns.at(-1)?.who !== 'me');
async function voirDerniere() {
  await tick();
  const cible = document.getElementById('derniereReponse');
  if (!cible) return;
  const historique = cible.closest('details');
  if (historique) historique.open = true;
  cible.focus({ preventScroll: true });
  cible.scrollIntoView({ block: 'start' });
}
async function concept(n?: number) {
  const avant = D.turns.length;
  if (n) await draft.chooseConcept(n);
  else await draft.moreConcepts();
  if (D.turns.length > avant) await voirDerniere();
}
async function appliquer(retouches: Retouche[]) {
  if (await draft.askChange(demandeRetouches(retouches))) await voirDerniere();
}
async function sendAsk() {
  if (await draft.askChange(choisi ? choixNarratif(accroche, fin, ask) : ask)) {
    fermer();
    ask = '';
    await voirDerniere();
  }
}
</script>

<!-- Étape Adaptation : la proposition d'abord, le reste replié -->
<section class="grid min-w-0 grid-cols-1 gap-bloc rounded-card border border-border-subtle bg-card px-cartes pt-cartes" aria-labelledby="tChat">
  <header class="flex flex-wrap items-center justify-between gap-2">
    <h2 id="tChat" tabindex="-1" class="text-lg font-semibold">{draft.live?.package ? 'Écriture du scénario' : D.phase === 'concepts' ? 'Quel concept veux-tu développer ?' : mixed ? "Les propositions" : `La proposition de ${author}`}</h2>
    {#if plusieurs && !dis}
      <Button size="sm" variant="ghost" onclick={voirDerniere}>Aller à la dernière réponse</Button>
    {/if}
  </header>
  {#if draft.live?.package}
    <footer id="scenarioWriting" tabindex="-1" class="grid gap-2 pb-3">
      <p class="text-sm text-success">Adaptation validée · Écriture du scénario, sans génération d’images</p>
      <WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} />
    </footer>
  {/if}
  {#key D.turns.length + ':' + !!draft.live?.package}
  <details open={!draft.live?.package} class="min-w-0 pb-2">
  <summary class="cursor-pointer text-sm text-link">Lire la proposition complète et les échanges</summary>
  <ol id="turns" class="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]" aria-label={mixed ? "Échange avec Claude et ChatGPT" : `Échange avec ${author}`}>
    {#each D.turns as t, i (i)}
      {#if t.who !== 'me'}
        <li class="md min-w-0 scroll-mt-5 [&_h3]:text-lg">
          {const derniere = $derived(plusieurs && i === D.turns.length - 1)}
          {#if derniere || mixed || t.ecriture}
            <div id={derniere ? 'derniereReponse' : undefined} tabindex="-1" class={['mb-3 flex scroll-mt-5 items-center justify-between gap-2', derniere && 'border-t border-border-strong pt-4']}>
              <strong>{derniere ? 'Dernière réponse de ' : ''}{writerName(t.who)}</strong>
              {#if t.ecriture && Number.isFinite(t.ecriture.dureeMs) && t.ecriture.dureeMs >= 0}
                <span class="text-xs text-fg-muted tabular-nums">Réponse en {t.ecriture.dureeMs < 1000 ? 'moins d’une seconde' : elapsed(0, t.ecriture.dureeMs)}</span>
              {/if}
            </div>
            {#if derniere && D.phase === 'chat' && !draft.live?.package}
              <RepliquesModifiees tours={D.turns} />
            {/if}
          {/if}
          {const pistes = $derived(i === D.turns.length - 1 && draft.concepts.length ? decouperConcepts(sanitizeClaudeProposal(t.text)) : undefined)}
          {#if pistes}
            {@html renderMd(pistes.avant)}
            {#each pistes.concepts as piste (piste.n)}
              <div class="mt-4 flex items-start gap-cartes border-t border-border-subtle pt-4">
                <div class="min-w-0 flex-1">{@html renderMd(piste.texte)}</div>
                {#if !dis}<Button size="sm" title={piste.title} aria-label="Développer ce concept · {piste.n} — {piste.title}" onclick={() => concept(piste.n)}>Développer ce concept</Button>{/if}
              </div>
            {/each}
          {:else}{@html renderMd(sanitizeClaudeProposal(t.text))}{/if}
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
  </details>
  {/key}
  {#if !draft.live?.package}
  <footer class=" grid gap-2 border-t border-border-subtle bg-card py-2">
    {#if draft.live}
      <div id="scenarioWriting" tabindex="-1"><WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} /></div>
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
          <p class="text-sm text-fg-muted">Aucune idée ne te plaît ? {writer} peut en proposer d’autres.</p>
        {/if}
        <div class="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="ghost" onclick={() => concept()}>Demander trois autres concepts</Button>
        </div>
      {/if}
    {:else}
      {#if D.phase==='chat'}
        {#if options}
          <div class="grid grid-cols-2 gap-3 text-sm wrap-anywhere">
            {#each ['Accroche','Fin'] as titre (titre)}
              <fieldset class="grid min-w-0 content-start gap-2">
                <legend class="pb-1 font-semibold">{titre}</legend>
                {#each ['', ...(titre==='Accroche'?options.accroches:options.fins)] as texte (texte)}
                  <label class="flex items-start gap-2 cursor-pointer">
                    <input type="radio" name={titre} class="mt-1 accent-accent" disabled={dis} checked={(titre==='Accroche'?accroche:fin)===texte}
                      onchange={()=>{if(titre==='Accroche') accroche=texte; else fin=texte}} />
                    {texte ? (titre==='Accroche'?options.accroches:options.fins).indexOf(texte)+1+' · '+texte : 'Garder la proposition'}
                  </label>
                {/each}
              </fieldset>
            {/each}
            <p class="col-span-2 text-fg-muted">{conseiller} conseille l’accroche {options.accroche} et la fin {options.fin}. {options.raison}</p>
          </div>
          <div><Button size="sm" variant="ghost" disabled={dis} onclick={fermer}>Fermer sans modifier</Button></div>
        {:else}
          {#if draft.relecture}
            {#key draft.relecture}<RelectureHistoire relecture={draft.relecture} auteur={writer} disabled={dis} onappliquer={appliquer} />{/key}
          {/if}
          <div class="flex flex-wrap gap-2">
            {#if !draft.relecture}<Button size="sm" disabled={dis} title={dis ? draft.status : undefined} onclick={() => draft.relire()}>Faire relire l’histoire par {writer}</Button>{/if}
            <Button size="sm" variant={draft.relecture ? 'ghost' : 'secondary'} disabled={dis} onclick={async()=>{conseiller=writer; options=await draft.variantes()}}>Demander 3 accroches et 3 fins à {writer}</Button>
          </div>
        {/if}
      {/if}
      <div class="flex items-center gap-2">
        <label for="cAsk" class="sr-only">Demander une modification</label>
        <textarea id="cAsk" rows="2" class="{field} min-w-0 flex-1 resize-none" placeholder="Ex. Change la fin, rends le dragon plus drôle…" disabled={dis} bind:value={ask}></textarea>
        <Button size="sm" disabled={dis || (!choisi && !ask.trim())} title={dis ? draft.status : !choisi && !ask.trim() ? "Écris d’abord ce que tu veux changer" : undefined} onclick={sendAsk}>Envoyer la modification</Button>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-3">
        {#if !dis}
          <p class="mr-auto text-xs text-fg-muted">
            {#if D.phase === 'import'}
              Modifications avec {writer}
            {:else}
              Modifications et scénario avec {writer}
            {/if}
          </p>
        {/if}
      </div>
    {/if}
  </footer>
  {/if}
</section>

<style>
  .md :global(table) {width:100%; table-layout:fixed;}
  .md :global(:is(td,th)) {text-align:left;padding:0.375rem;border-bottom:1px solid var(--color-border-strong);}

  .md :global(h3) {
    font-weight: 700;
    margin: 1.3em 0 0.5em;
  }
  .md :global(h3:first-child) {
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
