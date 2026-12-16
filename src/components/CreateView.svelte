<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import { tick } from 'svelte';
import { draft, FILM_SCRIPT, LANGS, MODELS } from '@/lib/draft.svelte';
import { toast } from '@/lib/feedback.svelte';
import { sanitizeClaudeProposal } from '@/lib/formatters/claudeProposal';
import { selectedWriter, settings, writerName } from '@/lib/settings.svelte';
import { renderMd } from '@/lib/text';
import Adaptation from './Adaptation.svelte';
import MediaProgress from './MediaProgress.svelte';
import { btn, btnQuiet, card, field, fieldInline, label, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Switch from './ui/Switch.svelte';
import VideoDrop from './VideoDrop.svelte';
import WritingProgress from './WritingProgress.svelte';

let { ondone }: { ondone: () => void } = $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const chat = $derived(D.turns.length > 0);
const writer = $derived(writerName(settings.adaptationWriter));
const editor = $derived(selectedWriter('changeWriter'));
const author = $derived(writerName(draft.lastWriter));
const mixed = $derived(D.turns.some((t) => t.who !== 'me' && writerName(t.who) !== author));
const canAsk = $derived(draft.canAsk());
let url = $state('');
let autoTranscribe = $state(false);
let ask = $state('');
let sourceVideo = $state<HTMLVideoElement>();
let copied = $state(false);
let copying = $state(false);
async function copyMessage() {
  copying = true;
  copied = await draft.copyBrief();
  copying = false;
}
$effect(() => {
  if (!copied) return;
  const timer = setTimeout(() => (copied = false), 2000);
  return () => clearTimeout(timer);
});
let manual = $state(false);
const first = $derived(!manual && !draft.hasContent());
async function startText() {
  manual = true;
  await tick();
  document.getElementById('cTr')?.focus();
}
// Réglages de la transcription locale : montrés quand ils servent (pas de texte encore, ou demande explicite)
let asrOpen = $state(false);
let changingSource = $state(false);

export async function showSource() {
  if (chat && !dis) changingSource = true;
  await tick();
  const panel = document.getElementById('sourcePanel');
  const field = panel?.querySelector<HTMLInputElement>('#cUrl:not(:disabled)');
  (field ?? panel)?.focus();
}

$effect(() => {
  url = draft.d.url;
});
const save = () => draft.save().catch(() => toast('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
const transcriptSource = $derived(D.tsource || (D.transcript ? 'Collée à la main' : ''));
// L'avancement s'affiche à côté de l'action qui l'a lancé
const writingStatus = $derived(draft.asr ? '' : draft.status);
const modelSize = $derived(MODELS.find((m) => m.id === draft.model)?.label.match(/≈\s*\d+\s*Mo/)?.[0] || '');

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

{#snippet said()}
  <div class="grid gap-3">
    <label for="cTr" class="sr-only">Transcription</label>
    <textarea
      id="cTr"
      rows="3"
      class="{field} resize-y"
      placeholder="Colle ici les dialogues de la vidéo." oninput={() => {manual = true;draft.asrError='';draft.d.sourceCues=undefined;draft.d.tsource='';}}
      disabled={dis} bind:value={draft.d.transcript}
      onchange={save}></textarea>
    <label class="{btnQuiet} justify-self-start cursor-pointer focus-within:outline-2 focus-within:outline-link">
      Importer des sous-titres SRT ou VTT
      <input type="file" class="sr-only" accept=".srt,.vtt" disabled={dis} onchange={(e)=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f) draft.importCaptions(f);}} />
    </label>
    {#if D.sourceCues?.length && draft.videoUrl}
      <label class="text-sm">Retrouver une réplique dans la source
        <select class="{field} w-full" onchange={(e)=>{if(sourceVideo && e.currentTarget.value) sourceVideo.currentTime=Number(e.currentTarget.value);}}>
          <option value="">Choisir un passage</option>
          {#each D.sourceCues as cue (cue)}<option value={cue.start}>{cue.start} s · {cue.text.slice(0,55)}</option>{/each}
        </select>
      </label>
    {/if}
    {#if draft.asrError}
      <p role="alert" class="rounded-control border border-danger bg-danger-soft p-3 text-sm [overflow-wrap:anywhere]">{draft.asrError}</p>
    {/if}
    {#if !draft.videoUrl}
      {#if !D.transcript.trim()}<p class="text-xs text-fg-muted">Tu peux aussi ajouter un MP4 pour transcrire les dialogues sur ton ordinateur.</p>{/if}
    {:else if D.transcript.trim() && !asrOpen && !draft.asr}
      <button type="button" class="{btnQuiet} min-h-9 justify-self-start px-0" onclick={() => (asrOpen = true)}>Transcrire à nouveau sur cet ordinateur</button>
    {:else}
    <div class="flex flex-wrap items-end gap-3 text-sm">
      <label class="{label}"
        >Langue
        <select class={fieldInline} disabled={dis} bind:value={draft.d.lang} onchange={save}>
          {#each Object.entries(LANGS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="{label}"
        >Modèle
        <select class={fieldInline} disabled={dis} bind:value={draft.model}>
          {#each MODELS as m (m.id)}<option value={m.id}>{m.label}</option>{/each}
        </select>
      </label>
      <button type="button" class={btn} disabled={dis || !draft.videoUrl} title={draft.videoUrl ? '' : "Il faut d'abord la vidéo"} onclick={() => draft.transcribe()}
        >Transcrire la vidéo</button
      >
    </div>
    {#if draft.asr}
      {@const mb = draft.asr.loadedMB}
      <div class="flex items-center gap-3">
        <div class="min-w-0 grow">
          <MediaProgress live={draft.asr} detail={mb ? `${mb} Mo lu${mb > 1 ? 's' : ''}` : undefined} />
        </div>
        {#if !draft.asr.saving}<Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>{/if}
      </div>
    {:else}
      <p class="text-xs text-fg-muted">
        Le son reste sur ton ordinateur. Le premier téléchargement du modèle prend {modelSize}.
      </p>
    {/if}
    {/if}
  </div>
{/snippet}

{#snippet adapt()}
  <div class="grid justify-items-start gap-2">
    <div role="group" aria-label="Comment adapter la vidéo ?" class={segmentGroup}>
      {#each [false, true] as choice (choice)}
        <button type="button" class={segment} disabled={dis} title={dis ? draft.status : undefined} aria-pressed={!!D.reinvent === choice}
          onclick={() => {draft.d.reinvent = choice; save();}}>
          {choice ? 'Réinventer le concept' : 'Adaptation fidèle'}
        </button>
      {/each}
    </div>
    <p class="text-sm text-fg-muted">{D.reinvent
      ? 'Garde la trame et la chute. Choisis entre trois idées inédites.'
      : 'Garde l’histoire, l’accroche et la chute. Donne un nouveau look aux personnages.'}</p>
  </div>
  <Adaptation bind:styleId={draft.d.styleId} bind:ctype={draft.d.ctype} bind:options={draft.d.options}
    bind:changes={draft.d.changes} busy={dis ? draft.status : undefined} onchange={save}>
    {#snippet actions()}
      {#if chat}
        <p class="text-xs text-fg-muted">Pour appliquer ces choix à une nouvelle proposition, clique sur « Recommencer avec {writer} ».</p>
      {/if}
      <div class="grid grid-cols-1 gap-2">
        {#if draft.busy && writingStatus && !chat}
          <button type="button" class="{btn} min-h-12 px-5" onclick={() => draft.abort()}>Arrêter</button>
        {:else if chat}
          <!-- La proposition existe : repartir de zéro n'est plus l'action principale -->
          <button type="button" class={btn} disabled={dis || !canAsk} title={dis ? draft.status : !canAsk ? 'Ajoute une transcription ou des images' : undefined} onclick={() => draft.startAdaptation()}>Recommencer avec {writer}</button>
        {:else}
          <Button variant="primary" fullWidth disabled={dis || !canAsk} title={dis ? draft.status : undefined} onclick={() => draft.startAdaptation()}>
            <span>{D.reinvent ? 'Demander trois concepts' : 'Demander l’adaptation'}<span class="sr-only">{` à ${writer}`}</span></span>
          </Button>
        {/if}
        <Button variant="ghost" size="sm" aria-live="polite" disabled={copying} title={copying ? 'Copie en cours' : undefined} onclick={copyMessage}>
          {#if copied}<Check size={16} class="text-success" aria-hidden="true" />Copié
          {:else}<Copy size={16} aria-hidden="true" />Copier le message pour {writer}{/if}
        </Button>
      </div>
      {#if !canAsk && !dis}
        <p class="text-xs text-fg-muted">{D.frames.length ? 'Coche les images à envoyer ou ajoute la transcription.' : 'Ajoute la vidéo ou sa transcription pour demander une adaptation.'}</p>
      {/if}
    {/snippet}
  </Adaptation>
{/snippet}

{#snippet link()}
  <form class="grid min-w-0 flex-1 gap-2" aria-label="Vidéo source"
    onsubmit={(e) => {
      e.preventDefault();
      draft.fetchTikTok(url.trim(), autoTranscribe);
    }}>
    <label for="cUrl" class="text-sm font-semibold">Lien TikTok</label>
    <div class="flex items-center gap-2">
      <input id="cUrl" type="url" required class="{field} min-w-0 flex-1" placeholder="https://www.tiktok.com/@…/video/…" disabled={dis} bind:value={url} />
      <Button type="submit" variant="primary" disabled={dis || !url.trim()} title={url.trim() ? undefined : "Colle d’abord le lien TikTok"}>Récupérer</Button>
    </div>
    <Switch label="Transcrire si les sous-titres manquent"
      description={`Sur cet ordinateur, en ${LANGS[D.lang] || D.lang}. Premier téléchargement du modèle ${modelSize}.`}
      disabled={dis} bind:checked={autoTranscribe} />
  </form>
{/snippet}

<!-- Les deux modes d’acquisition restent dans le même ordre, y compris au changement de source. -->
{#snippet acquisition()}
  {@render link()}
  <div class="flex items-center gap-2 text-center text-xs text-fg-muted">
    <span class="h-px grow bg-border-strong"></span>ou importer un fichier local<span class="h-px grow bg-border-strong"></span>
  </div>
  <VideoDrop busy={dis ? draft.status : undefined} onfile={(file) => draft.dropVideo(file)} />
{/snippet}

{#if first}
  <section class="grid grid-cols-[minmax(0,1fr)_36%] overflow-hidden rounded-card border border-border-subtle bg-card" aria-labelledby="tHero">
    <div class="grid content-center gap-6 p-9">
      <div class="grid gap-2">
        <h2 id="tHero" class="text-xl font-semibold">Quelle vidéo veux-tu adapter ?</h2>
        <p class="max-w-[52ch] text-fg-muted">Choisis une vidéo, puis imagine de nouveaux personnages avec {writer}. Le Studio garde les images clés pour guider l’adaptation.</p>
      </div>
      {@render acquisition()}
      {#if dis}
        <p role="status" class="font-semibold text-warning">{draft.status}</p>
      {:else}
        <button type="button" class="justify-self-center text-sm font-semibold text-link underline-offset-4 hover:underline" onclick={startText}>Partir d’une transcription</button>
      {/if}
    </div>
    <div class="relative">
      <img class="absolute inset-0 size-full object-cover" src="/affiche.svg" alt="Exemple de personnage, une orange en lunettes de soleil sur la plage" />
    </div>
  </section>
{:else}
<div class="grid gap-5">
  <div class="grid grid-cols-[minmax(240px,28%)_minmax(0,1fr)] items-start gap-5">
    <section id="sourcePanel" tabindex="-1" aria-label="Aperçu de la source" class="grid min-w-0 gap-3">
      {#if chat}
        <header class="flex flex-wrap items-center justify-between gap-1">
          <h2 class="font-semibold">{draft.videoUrl ? 'Vidéo source' : 'Source'}</h2>
          <Button variant="ghost" size="sm" aria-expanded={changingSource} disabled={dis} title={dis ? draft.status : undefined}
            onclick={() => (changingSource = !changingSource)}>{changingSource ? 'Fermer' : 'Changer la source'}</Button>
        </header>
        {#if changingSource}
          <div class="grid min-w-0 gap-3">
            {@render acquisition()}
          </div>
        {:else if !draft.videoUrl}
          <p class="text-sm text-fg-muted">{D.transcript ? 'Adaptation à partir de la transcription.' : 'Vidéo indisponible.'}</p>
        {/if}
      {/if}
      {#if draft.videoUrl}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video bind:this={sourceVideo} src={draft.videoUrl} controls playsinline class="aspect-[9/16] max-h-[48vh] w-full rounded-lg bg-sunk object-contain"></video>
        {#if D.author || D.desc}
          <p class="text-xs text-fg-muted">
            {#if D.author}@{D.author}{D.duration ? `, ${D.duration} s` : ''}.{/if}
            {D.desc}
          </p>
        {/if}
      {:else if !chat}
        {#if D.tsource === FILM_SCRIPT}
          <p role="status" class="text-sm text-fg-muted">La vidéo source manque. Cette variante reprend les scènes et les répliques du film. Tu peux aussi ajouter la vidéo ici.</p>
        {/if}
        {@render acquisition()}
      {/if}
      {#if D.frames.length}
        <div class="grid gap-2">
          <p class="text-sm font-semibold">Images clés</p>
          {#if draft.videoUrl && !chat}
            <p class="text-xs text-fg-muted">Mets la vidéo en pause, puis clique sur l’image à remplacer par ce moment.</p>
          {/if}
          <div class="grid grid-cols-6 gap-1.5">
            {#each D.frames as f, i (i)}
              <button type="button" class="min-w-0 rounded-sm enabled:hover:ring-2 enabled:hover:ring-link"
                title={chat ? "Images déjà envoyées" : dis ? "Attends la fin de la tâche" : !draft.videoUrl ? "Ajoute la vidéo pour changer les images" : "Utiliser le moment affiché dans la vidéo"}
                aria-label={draft.videoUrl && !chat ? `Remplacer l’image ${i+1} à ${f.t} s` : `Image ${i+1} à ${f.t} s`}
                disabled={dis || !draft.videoUrl || chat} onclick={() => sourceVideo && draft.replaceFrame(i,sourceVideo)}>
                <img src={f.data} alt="Image clé {i + 1} à {f.t} s" class="aspect-[9/16] w-full rounded-sm object-cover {D.useFrames ? '' : 'opacity-40'}" />
                <span class="mt-0.5 block text-center text-xs text-fg-muted tabular-nums">{f.t} s</span>
              </button>
            {/each}
          </div>
          <Switch label="Joindre les images à la demande" bind:checked={draft.d.useFrames} onchange={save} />
        </div>
      {/if}
      {#if !chat && draft.videoUrl}
        <details class="grid gap-3">
          <summary class="cursor-pointer text-sm font-semibold text-fg-muted hover:text-fg">Changer de vidéo</summary>
          <div class="mt-3 grid gap-3">
            {@render acquisition()}
          </div>
        </details>
      {/if}
    </section>

    <div class="grid min-w-0 grid-cols-1 gap-4">
      {#if chat}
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
              <div role="status" aria-live="polite" class="flex items-center gap-3 rounded-control bg-warning-soft p-3">
                <p class="grow font-semibold text-warning">{writingStatus}</p>
                <Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>
              </div>
            {/if}
            {#if D.phase === 'concepts'}
              {#if !dis}
                {#if !draft.concepts.length}
                  <p role="alert" class="rounded-control border border-danger bg-danger-soft p-3 text-sm text-danger">La liste est incomplète ou mal numérotée. Redemande trois concepts.</p>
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
              <div class="flex flex-wrap items-center justify-end gap-3">
                {#if !dis}
                  <p class="mr-auto text-xs text-fg-muted">
                    {#if D.phase === 'import'}
                      Modifications avec {writerName(editor)}
                    {:else if editor === settings.packageWriter}
                      Modifications et package avec {writerName(editor)}
                    {:else}
                      Modifications avec {writerName(editor)} · Package avec {writerName(settings.packageWriter)}
                    {/if}
                  </p>
                {/if}
                <Button variant="primary" disabled={dis} title={dis ? draft.status : undefined} onclick={generate}>
                  {D.phase === 'import' ? 'Reprendre l’import du package' : 'Valider l’adaptation et passer en production'}
                  <ArrowRight size={18} aria-hidden="true" />
                </Button>
              </div>
            {/if}
          </footer>
        </section>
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
  {:else}
    <section class="{card} grid gap-3.5">
      <h2 class="text-lg font-semibold">Ton adaptation</h2>
      {#if draft.live}
        <WritingProgress live={draft.live} label={draft.status} onstop={() => draft.abort()} />
      {:else}
        {@render adapt()}
        {#if writingStatus}
          <p role="status" aria-live="polite" class="rounded-md bg-warning-soft p-3.5 font-semibold text-warning">{writingStatus}</p>
        {/if}
      {/if}
    </section>
  {/if}
</div>
{/if}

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
    border-radius: 4px;
    padding: 0 4px;
  }
</style>
