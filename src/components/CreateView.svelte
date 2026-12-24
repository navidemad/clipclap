<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import FileInput from '@lucide/svelte/icons/file-input';
import FileText from '@lucide/svelte/icons/file-text';
import Lightbulb from '@lucide/svelte/icons/lightbulb';
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { createHead, stepPath } from '@/lib/filmSteps';
import { preparation } from '@/lib/preparation.svelte';
import { storyWriter, writerName, writerSite } from '@/lib/settings.svelte';
import AccountGuide from './AccountGuide.svelte';
import AdaptChoices from './create/AdaptChoices.svelte';
import AskButtons from './create/AskButtons.svelte';
import BibleSerie from './create/BibleSerie.svelte';
import Proposal from './create/Proposal.svelte';
import Regie from './create/Regie.svelte';
import SourceAcquire from './create/SourceAcquire.svelte';
import SourcePanel from './create/SourcePanel.svelte';
import Transcript from './create/Transcript.svelte';
import Preparation from './Preparation.svelte';
import StepHead from './StepHead.svelte';
import ThumbnailEditor from './ThumbnailEditor.svelte';
import { card, field } from './ui';
import Button from './ui/Button.svelte';
import EditSection from './ui/EditSection.svelte';
import Notice from './ui/Notice.svelte';
import Switch from './ui/Switch.svelte';
import WritingProgress from './WritingProgress.svelte';

// Écran Créer : il assemble les blocs de create/ et garde ce qu'ils partagent (vidéo affichée,
// source en cours de changement, premier écran ou non).
let { ondone, onimport }: { ondone: () => void; onimport: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const chat = $derived(D.turns.length > 0);
const writer = $derived(writerName(storyWriter()));
let sourceVideo = $state<HTMLVideoElement>();
let manual = $state(false);
// Avec une vidéo, les six images clés allongent la colonne de gauche.
const besideVideo = $derived(!!draft.videoUrl && !chat && !draft.live);
const original = $derived(D.idea != null);
async function startIdea() {
  draft.d.idea = '';
  await tick();
  document.getElementById('sourcePanel')?.focus();
}
const first = $derived(!original && !manual && !draft.hasContent());
async function startText() {
  manual = true;
  await tick();
  document.getElementById('cTr')?.focus();
}
let changingSource = $state(false);

let choicesOpen = $state(false);
$effect(() => {
  if (besideVideo && !dis && !choosing && document.activeElement === document.body)
    document.getElementById('sourcePanel')?.focus({ preventScroll: true });
});
/** La préparation des comptes précède le film : ses étapes n’ont pas encore commencé. */
const enPreparation = $derived(first && preparation.requise && !preparation.plusTard && !dis);
export function prepare() {
  return enPreparation;
}
export function reached() {
  return draft.live?.package || D.phase === 'import' ? 3 : chat || draft.live ? 2 : draft.canAsk() || draft.videoUrl ? 1 : 0;
}
let selected = $derived(besideVideo ? 0 : reached());
const choosing = $derived(besideVideo && selected === 1);
export function current() {
  return selected;
}
export async function goToStep(index: number, targetId?: string) {
  selected = index;
  if (targetId) {
    await tick();
    const target = document.getElementById(targetId);
    target?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return;
  }
  if (index > 0) {
    choicesOpen = index === 1;
    await tick();
    const target = document.querySelector<HTMLElement>(
      index === 1 ? '#styleChoices input[type=search]' : index === 3 ? '#scenarioWriting' : '#tChat, [role=status]',
    );
    target?.scrollIntoView({ block: 'center' });
    target?.focus({ preventScroll: true });
    return;
  }
  if (chat && !dis) changingSource = true;
  await tick();
  const panel = document.getElementById('sourcePanel');
  const field = panel?.querySelector<HTMLInputElement>('#cUrl:not(:disabled)');
  (field ?? panel)?.focus();
}

const transcriptSource = $derived(D.tsource || (D.transcript ? 'Collée à la main' : ''));
// L'avancement s'affiche à côté de l'action qui l'a lancé
const writingStatus = $derived(draft.asr || draft.translating ? '' : draft.status);
const portuguese = $derived(/\b(?:por|pt)(?:-|\b)/i.test(transcriptSource));
// L’en-tête d’étape porte la seule action principale : choisir les personnages, demander, puis valider.
// Sans vidéo, la demande reste au bout du formulaire : au clavier, elle suit la transcription et les réglages.
const asking = $derived(!chat && !draft.live && choosing);
const validating = $derived(chat && !draft.live?.package && D.phase !== 'concepts');
// Une accroche ou une fin choisie dans la proposition doit partir en modification avant la validation.
let accroche = $state('');
let fin = $state('');
const choisi = $derived(!!(accroche || fin));
const head = $derived(
  createHead(selected, {
    video: besideVideo,
    chat,
    writing: !!draft.live,
    concepts: D.phase === 'concepts',
    resume: D.phase === 'import',
    idea: original,
    writer,
  }),
);
async function generate() {
  if (await draft.generate()) ondone();
}
const modelSize = window.studio?.transcription ? 'environ 2,55 Go' : 'environ 80 Mo';
</script>

{#snippet said()}
  <Transcript video={sourceVideo} {modelSize} onedit={() => (manual = true)} />
{/snippet}

{#snippet adapt()}
  <AdaptChoices {chat} {writer} {writingStatus} head={asking} />
{/snippet}

{#if enPreparation}
  <Preparation {onimport} />
{:else if first}
  {#if preparation.requise}
    <Notice tone="warning">
      <p>À préparer avant la fin de ton film : {preparation.reste.join(', ')}.</p>
      {#snippet aside()}<Button size="sm" onclick={() => preparation.reporter(false)}>Terminer la préparation</Button>{/snippet}
    </Notice>
  {/if}
  <section class="grid grid-cols-[minmax(0,1fr)_36%] overflow-hidden rounded-card border border-border-subtle bg-card" aria-labelledby="tHero">
    <div class="grid content-center gap-3 p-4">
      <div class="grid gap-2">
        <h2 id="tHero" class="text-xl font-semibold">Quelle vidéo veux-tu adapter ?</h2>
        <p class="max-w-[52ch] text-fg-muted">Choisis une vidéo, puis imagine de nouveaux personnages avec {writer}. Le Studio garde les images clés pour guider l’adaptation.</p>
      </div>
      <SourceAcquire {modelSize} />
      {#if dis}
        <p role="status" class="font-semibold text-info">{draft.status}</p>
      {:else}
        <div class="flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm font-semibold text-link">
          <button type="button" class="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" onclick={startIdea}><Lightbulb size={16} aria-hidden="true" />Partir d’une idée</button>
          <button type="button" class="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" onclick={startText}><FileText size={16} aria-hidden="true" />Partir d’une transcription</button>
          <button type="button" class="inline-flex items-center gap-1.5 underline-offset-4 hover:underline" onclick={onimport}><FileInput size={16} aria-hidden="true" />Importer un film ou un scénario IA</button>
        </div>
      {/if}
    </div>
    <div class="relative">
      <img class="absolute inset-0 size-full object-cover" src="/affiche.svg" alt="Exemple de personnage, une orange en lunettes de soleil sur la plage" />
    </div>
  </section>
  {#if !dis}<div class="mt-1"><ThumbnailEditor /></div>{/if}
{:else}
<div class="grid gap-3">
  <StepHead path={stepPath(selected)} title={head.title} sub={head.sub}>
    {#if asking}
      <AskButtons head {writer} {writingStatus} />
    {:else if besideVideo}
      <Button variant="primary" onclick={() => goToStep(1)}>Choisir mes personnages</Button>
    {:else if validating}
      <Button id="writeFilm" variant="primary" disabled={dis || choisi} title={dis ? draft.status : choisi ? 'Envoie ta modification ou ferme les choix.' : undefined} onclick={generate}>
        {D.phase === 'import' ? 'Reprendre l’import du scénario' : original ? 'Valider l’histoire et écrire le scénario' : 'Valider l’adaptation et écrire le scénario'}
        <ArrowRight size={18} aria-hidden="true" />
      </Button>
    {/if}
    {#snippet extra()}{#if asking && draft.canAsk() && !dis}<AccountGuide writing site={writerSite(storyWriter())} target="askAdaptation" />{/if}{/snippet}
  </StepHead>
  <div class="grid items-start gap-3 {choosing ? 'grid-cols-1' : besideVideo ? 'grid-cols-[clamp(320px,23vw,440px)_minmax(0,1fr)_minmax(390px,33%)]' : 'grid-cols-[clamp(320px,25vw,480px)_minmax(0,1fr)]'}">
    {#if original}
      <section class="{card} grid gap-3">
        {#if D.bible}<BibleSerie bible={D.bible} locked={chat || dis} />{/if}
        {#if D.visuels?.length}
          <Switch label="Reprendre les images de l’épisode précédent" description="{writer} reçoit les références qui tiennent dans la demande. Les planches des personnages de même nom sont reprises dans le film." disabled={chat || dis} bind:checked={draft.d.useFrames} onchange={()=>void draft.save().catch(()=>reportIssue('Images non enregistrées. Réessaie.'))}/>
          <div class="flex flex-wrap gap-2">
            {#each D.visuels as v (v.nom)}
              <figure class="w-20 text-xs wrap-anywhere"><img class="h-20 w-full object-contain" src={v.data} alt="" /><figcaption>{v.nom??'Dernier plan'}</figcaption></figure>
            {/each}
          </div>
        {/if}
        <label for="sourcePanel" class="text-lg font-semibold">Ton idée de film</label>
        <p class="text-sm text-fg-muted">Qui veut quoi ? Qu’est-ce qui l’en empêche ? Une phrase suffit.</p>
        <textarea id="sourcePanel" class={field} rows="7" readonly={chat || dis} bind:value={draft.d.idea}
          placeholder="Une patineuse cache à sa sœur qu’elle a vendu leurs patins pour payer le loyer."
          onchange={()=>draft.save().catch(()=>reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'))}></textarea>
        {#if !chat && !dis && !D.id && !D.idea?.trim()}
          <button class="text-sm text-link hover:underline" onclick={()=>draft.reset()}>Revenir au choix de la source</button>
        {/if}
      </section>
    {:else}
    <div class={choosing?'hidden':'contents'}>
      <SourcePanel {chat} {modelSize} bind:video={sourceVideo} bind:changing={changingSource} />
    </div>
    {/if}

    <div class="grid min-w-0 grid-cols-1 gap-3" hidden={choosing}>
      {#if draft.live && !chat}
        <section class="{card} grid gap-2"><h2 class="font-semibold">{original ? 'Écriture de ton histoire' : 'Création de ton adaptation'}</h2><WritingProgress live={draft.live} label={draft.status} onstop={()=>draft.abort()}/></section>
      {:else if chat}
        <!-- Étape Adaptation : la proposition d'abord, le reste replié -->
        <Proposal {writer} {writingStatus} bind:accroche bind:fin />
        {#if !draft.live?.package}<Regie/>{/if}
        {#if !original}<EditSection title="Transcription" summary={D.transcript || 'Pas de transcription'}>{@render said()}</EditSection>{/if}
      {:else if original}
        <section class="{card} grid gap-3">{@render adapt()}{#if writingStatus}<Notice tone="info" title={writingStatus} />{/if}</section>
      {:else}
        <section class="{card} grid gap-3">
          <div class="flex items-baseline justify-between gap-2">
            <h2 class="text-lg font-semibold">Transcription</h2>
            {#if transcriptSource}<span class="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-semibold text-success">{transcriptSource}</span>{/if}
          </div>
          {#if transcriptSource}<p class="text-sm text-fg-muted">{portuguese?'Portugais → ':''}Adaptation en français</p>{/if}
          {@render said()}
        </section>
      {/if}
    </div>
    {#if besideVideo}
      <AdaptChoices {chat} {writer} {writingStatus} besideVideo {choosing} head={asking} onnavigate={goToStep} />
    {/if}
  </div>
  {#if chat && !draft.live?.package}
    <EditSection bind:open={choicesOpen} title={original ? 'Ton histoire' : 'Ton adaptation'} summary={draft.characterType+(D.changes ? '. '+D.changes : '')}>{@render adapt()}</EditSection>
  {:else if !original && !besideVideo && !chat && !draft.live}
    <section class="{card} grid gap-3.5">
      <h2 class="text-lg font-semibold">Ton adaptation</h2>
      {@render adapt()}
      {#if writingStatus}<Notice tone="info" title={writingStatus} />{/if}
    </section>
  {/if}
</div>
{/if}
