<script lang="ts">
import ArrowDown from '@lucide/svelte/icons/arrow-down';
import Check from '@lucide/svelte/icons/check';
import History from '@lucide/svelte/icons/history';
import ListRestart from '@lucide/svelte/icons/list-restart';
import MessageSquareText from '@lucide/svelte/icons/message-square-text';
import PencilLine from '@lucide/svelte/icons/pencil-line';
import Send from '@lucide/svelte/icons/send';
import Shuffle from '@lucide/svelte/icons/shuffle';
import Square from '@lucide/svelte/icons/square';
import { tick } from 'svelte';
import { conceptsConseilles } from '@/lib/conseilConcept';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { sanitizeClaudeProposal } from '@/lib/formatters/claudeProposal';
import { demandeRetouches } from '@/lib/relectureHistoire';
import { writerName } from '@/lib/settings.svelte';
import { elapsed, renderMd } from '@/lib/text';
import { choixNarratif, type Variantes } from '@/lib/variantes';
import { field, pastille } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import WritingProgress from '../WritingProgress.svelte';
import ChoixVariantes from './ChoixVariantes.svelte';
import CorrigerTexte from './CorrigerTexte.svelte';
import ListeConcepts from './ListeConcepts.svelte';
import RelectureHistoire from './RelectureHistoire.svelte';
import RepliquesModifiees from './RepliquesModifiees.svelte';
import ScenesTropPleines from './ScenesTropPleines.svelte';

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
  cible.closest('details')?.setAttribute('open', '');
  cible.focus({ preventScroll: true });
  cible.scrollIntoView({ block: 'start' });
}
async function concept(n?: number) {
  const avant = D.turns.length;
  if (n) await draft.chooseConcept(n);
  else await draft.moreConcepts();
  if (D.turns.length > avant) await voirDerniere();
}
// Corriger soi-même : le texte s’ouvre à la place de la proposition, et l’IA reçoit ensuite cette version.
// On corrige une réponse précise : la suivante arrive en lecture, même si le champ était resté ouvert.
let corrigee = $state.raw<typeof draft.corrigeable>();
const enMain = $derived(!!corrigee && corrigee === draft.corrigeable);
let volet = $state<HTMLDetailsElement>();
const rate = () => reportIssue('Correction non enregistrée. Vérifie l’espace libre et réessaie.');
/** La version mise de côté se reprend toujours : celle de l’IA, ou la correction qu’on a quittée. */
const autreVersion = $derived.by(() => {
  const tour = draft.corrigeable;
  if (!tour || tour.who === 'me') return;
  return tour.origine !== undefined
    ? `Reprendre la version de ${writerName(tour.who)}`
    : tour.corrige !== undefined && 'Reprendre ma correction';
});
const corriger = (texte: string) => void draft.corriger(texte).catch(rate);
function ouvrirTexte() {
  if (volet) volet.open = true;
  corrigee = enMain ? undefined : draft.corrigeable;
}
function echanger() {
  corrigee = undefined;
  void draft.echangerVersion().catch(rate);
}
async function demander(texte: string) {
  if (await draft.askChange(texte)) await voirDerniere();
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
  <!-- Pendant l’écriture, l’en-tête d’étape dit déjà ce qui se passe : le titre reste pour un lecteur d’écran. -->
  <header class={draft.live?.package ? 'sr-only' : 'flex flex-wrap items-center justify-between gap-2'}>
    <h2 id="tChat" tabindex="-1" class="text-lg font-semibold">{draft.live?.package ? 'Écriture du scénario' : D.phase === 'concepts' ? 'Quel concept veux-tu développer ?' : mixed ? "Les propositions" : `La proposition de ${author}`}</h2>
    {#if plusieurs && !dis}
      <Button size="sm" variant="ghost" onclick={voirDerniere}><ArrowDown size={14} aria-hidden="true" />Aller à la dernière réponse</Button>
    {/if}
  </header>
  {#if draft.live?.package}
    <footer id="scenarioWriting" tabindex="-1" class="grid gap-2 pb-3">
      <p class="text-sm text-success">Adaptation validée · Écriture du scénario, sans génération d’images</p>
      <WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} />
    </footer>
  {/if}
  {#key D.turns.length + ':' + !!draft.live?.package}
  <details bind:this={volet} open={!draft.live?.package} class="min-w-0 pb-2">
  <summary class="cursor-pointer text-sm text-link">Lire la proposition complète et les échanges</summary>
  <ol id="turns" class="grid min-w-0 grid-cols-1 gap-4 [overflow-wrap:anywhere]" aria-label={mixed ? "Échange avec Claude et ChatGPT" : `Échange avec ${author}`}>
    {#each D.turns as t, i (i)}
      {#if t.who !== 'me'}
        <li class="md min-w-0 scroll-mt-5 [&_h3]:text-lg">
          {const derniere = $derived(plusieurs && i === D.turns.length - 1)}
          {const ici = $derived(enMain && !dis && t === draft.corrigeable)}
          <!-- Affichée dès l’ouverture du champ : la pastille arrive quand on le quitte, et ne doit pas déplacer le bouton visé. -->
          {#if derniere || mixed || t.ecriture || ici || t.origine !== undefined}
            <div id={derniere ? 'derniereReponse' : undefined} tabindex="-1" class={['mb-3 flex scroll-mt-5 items-center justify-between gap-2', derniere && 'border-t border-border-strong pt-4']}>
              <span class="flex items-center gap-2"><strong>{derniere ? 'Dernière réponse de ' : ''}{writerName(t.who)}</strong>
                {#if t.origine !== undefined}<span class="{pastille} bg-success-soft text-success">Corrigé par toi</span>{/if}</span>
              {#if t.ecriture && Number.isFinite(t.ecriture.dureeMs) && t.ecriture.dureeMs >= 0}
                <span class="text-xs text-fg-muted tabular-nums">Réponse en {t.ecriture.dureeMs < 1000 ? 'moins d’une seconde' : elapsed(0, t.ecriture.dureeMs)}</span>
              {/if}
            </div>
            {#if derniere && D.phase === 'chat' && !draft.live?.package}
              <RepliquesModifiees tours={D.turns} />
            {/if}
          {/if}
          {const pistes = $derived(i === D.turns.length - 1 && draft.concepts.length ? conceptsConseilles(sanitizeClaudeProposal(t.text)) : undefined)}
          {#if pistes}<ListeConcepts {pistes} auteur={writerName(t.who)} busy={dis} onchoisir={concept} />
          {:else if ici}<CorrigerTexte texte={sanitizeClaudeProposal(t.text)} oncorriger={corriger} />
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
        {#snippet aside()}<Button size="sm" onclick={() => draft.abort()}><Square size={14} aria-hidden="true" />Arrêter</Button>{/snippet}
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
          <Button size="sm" variant="ghost" onclick={() => concept()}><ListRestart size={14} aria-hidden="true" />Demander trois autres concepts</Button>
        </div>
      {/if}
    {:else}
      {#if D.phase==='chat'}
        {#if !options}<ScenesTropPleines auteur={writer} disabled={dis} onalleger={demander} />{/if}
        {#if options}
          <ChoixVariantes {options} auteur={conseiller} bind:accroche bind:fin disabled={dis} onfermer={fermer} />
        {:else}
          {#if draft.relecture}
            {#key draft.relecture}<RelectureHistoire relecture={draft.relecture} auteur={writer} disabled={dis} onappliquer={(r) => demander(demandeRetouches(r, draft.tropPleines))} />{/key}
          {/if}
          <div class="flex flex-wrap gap-2">
            {#if draft.corrigeable}
              {const Icone = $derived(enMain ? Check : PencilLine)}
              <Button size="sm" disabled={dis} title={dis ? draft.status : undefined} onclick={ouvrirTexte}><Icone size={14} aria-hidden="true" />{enMain ? 'Terminer ma correction' : 'Modifier moi-même'}</Button>
            {/if}
            {#if !draft.relecture}<Button size="sm" disabled={dis} title={dis ? draft.status : undefined} onclick={() => draft.relire()}><MessageSquareText size={14} aria-hidden="true" />Faire relire l’histoire par {writer}</Button>{/if}
            <Button size="sm" variant={draft.relecture ? 'ghost' : 'secondary'} disabled={dis} onclick={async()=>{conseiller=writer; options=await draft.variantes()}}><Shuffle size={14} aria-hidden="true" />Demander 3 accroches et 3 fins à {writer}</Button>
            <!-- En dernier : il apparaît quand on quitte le champ, sans décaler les autres. -->
            {#if autreVersion}<Button size="sm" variant="ghost" disabled={dis} title={dis ? draft.status : undefined} onclick={echanger}><History size={14} aria-hidden="true" />{autreVersion}</Button>{/if}
          </div>
        {/if}
      {/if}
      <div class="flex items-center gap-2">
        <label for="cAsk" class="sr-only">Demander une modification</label>
        <textarea id="cAsk" rows="2" class="{field} min-w-0 flex-1 resize-none" placeholder="Ex. Change la fin, rends le dragon plus drôle…" disabled={dis} bind:value={ask}></textarea>
        <Button size="sm" disabled={dis || (!choisi && !ask.trim())} title={dis ? draft.status : !choisi && !ask.trim() ? "Écris d’abord ce que tu veux changer" : undefined} onclick={sendAsk}><Send size={14} aria-hidden="true" />Envoyer la modification</Button>
      </div>
      <div class="flex flex-wrap items-center justify-end gap-3">
        {#if !dis}
          <p class="mr-auto text-xs text-fg-muted">
            {D.phase === 'import' ? 'Modifications' : 'Modifications et scénario'} avec {writer}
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
