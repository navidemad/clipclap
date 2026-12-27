<script lang="ts">
import { draft, LANGS } from '@/lib/draft.svelte';
import { reportIssue, toast } from '@/lib/feedback.svelte';
import { enregistrer } from '@/lib/platform/fichiers';
import { langueConnue } from '@/lib/platform/transcription';
import { captionsFile, sourceLines } from '@/lib/traduction';
import MediaProgress from '../MediaProgress.svelte';
import { field, fieldInline, label } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';

// Ce qui se dit dans la vidéo : collé, importé en sous-titres, ou transcrit sur l'ordinateur.
let {
  video,
  modelSize,
  onedit,
}: { /** Vidéo source affichée, pour y retrouver une réplique */ video?: HTMLVideoElement; modelSize: string; onedit: () => void } =
  $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const connue = $derived(langueConnue(D.lang));
// Réglages de la transcription locale : montrés quand ils servent (pas de texte encore, ou demande explicite)
let expanded = $state(false);
let asrOpen = $state(false);
const save = () => draft.save().catch(() => reportIssue('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
let failure = $state<{ source: string; id: string; message: string }>();
async function translate() {
  failure = undefined;
  const message = await draft.translate();
  if (message) failure = { source: D.transcript, id: D.id, message };
}
const translation = $derived(draft.translation);
const lines = $derived(sourceLines(D.transcript, D.sourceCues));
const timed = $derived(D.sourceCues?.length && D.sourceCues.map((c) => c.text).join('\n') === lines.join('\n') ? D.sourceCues : undefined);
async function output(french: boolean, format: 'copy' | 'txt' | 'srt' | 'vtt') {
  const values = french && translation ? translation.lines : lines;
  const text = french ? values.join('\n') : D.transcript;
  try {
    if (format === 'copy') {
      await navigator.clipboard.writeText(text);
      toast('Texte copié.');
      return;
    }
    if (format !== 'txt' && !timed) return;
    const content = format === 'txt' || !timed ? text : captionsFile(timed, values, format);
    const file = await enregistrer(new Blob([content]), (french ? 'Traduction' : 'Transcription') + '.' + format, 'uniquify');
    toast(file.nom + ' enregistré dans Téléchargements.');
  } catch {
    reportIssue(
      format === 'copy'
        ? 'Copie impossible. Sélectionne le texte pour le copier.'
        : 'Enregistrement impossible. Vérifie le dossier Téléchargements et réessaie.',
    );
  }
}
</script>

{#snippet actions(french: boolean)}
  <div class="flex flex-wrap items-center gap-controle" role="group" aria-label={french?'Traduction française':'Texte original'}>
    <Button size="sm" variant="ghost" onclick={()=>output(french,'copy')}>Copier</Button>
    <Button size="sm" onclick={()=>output(french,'txt')}>Exporter en TXT</Button>
    {#if timed}
      <Button size="sm" onclick={()=>output(french,'srt')}>SRT</Button>
      <Button size="sm" onclick={()=>output(french,'vtt')}>VTT</Button>
    {/if}
  </div>
{/snippet}

<div class="grid gap-bloc">
  <div class="flex flex-wrap items-center gap-controle">
    {#if D.transcript.trim()}
      <Button size="sm" disabled={!!draft.translating} title={draft.translating ? draft.status : undefined}
        aria-expanded={expanded} aria-controls="transcriptTools" onclick={()=>expanded=!expanded}>
        {expanded?'Replier':translation?'Voir la traduction et exporter':'Traduire ou exporter'}
      </Button>
    {/if}
    <FileButton variant="ghost" size="sm" class="justify-self-start" accept=".srt,.vtt" disabled={dis} title={dis ? draft.status : undefined} onpick={(f) => draft.importCaptions(f)}>
      Importer des sous-titres SRT ou VTT
    </FileButton>
  </div>
  <label for="cTr" class="sr-only">Transcription</label>
  <textarea
    id="cTr"
    rows="3"
    class="{field} resize-y {draft.videoUrl ? 'h-[clamp(120px,calc(100vh-530px),68vh)]' : ''}"
    placeholder="Colle ici les dialogues de la vidéo." oninput={() => {onedit();draft.d.translation=undefined;draft.asrError='';draft.d.sourceCues=undefined;draft.d.tsource='';}}
    disabled={dis} bind:value={draft.d.transcript}
    onchange={save}></textarea>
  <div id="transcriptTools" hidden={!expanded || !D.transcript.trim()}>
    {#if D.transcript.trim() && expanded}
      <div class="grid gap-bloc">
        {@render actions(false)}
        {#if draft.translating}
          <MediaProgress live={draft.translating}/>
          <Button size="sm" class="justify-self-start" onclick={()=>draft.abort()}>Arrêter la traduction</Button>
        {:else if translation}
          <label class={label} for="translated">Traduction française</label>
          <textarea id="translated" class="{field} resize-y" rows="3" readonly value={translation.lines.join('\n')}></textarea>
          {@render actions(true)}
          <label class="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" disabled={dis} checked={translation.use} onchange={(e)=>{if(translation) translation.use=e.currentTarget.checked; void save();}}/>Utiliser le français pour la prochaine adaptation</label>
        {:else}
          {#if failure && failure.id === D.id && failure.source === D.transcript}
            <Notice tone="danger"><p>{failure.message}</p></Notice>
          {/if}
          <div class="flex flex-wrap items-center gap-2">
            <Button size="sm" disabled={dis} title={dis ? draft.status : undefined} onclick={translate}>Traduire en français</Button>
            <span class="text-xs text-fg-muted">Seul le texte est envoyé à ChatGPT.</span>
          </div>
        {/if}
      </div>
    {/if}
  </div>
  {#if D.sourceCues?.length && draft.videoUrl}
    <label class="text-sm">Retrouver une réplique dans la source
      <select class="{field} w-full" onchange={(e)=>{if(video && e.currentTarget.value) video.currentTime=Number(e.currentTarget.value);}}>
        <option value="">Choisir un passage</option>
        {#each D.sourceCues as cue (cue)}<option value={cue.start}>{cue.start} s · {cue.text.slice(0,55)}</option>{/each}
      </select>
    </label>
  {/if}
  {#if draft.asrError}
    <Notice tone="danger"><p>{draft.asrError}</p></Notice>
  {/if}
  {#if !draft.videoUrl}
    {#if !D.transcript.trim()}<p class="text-xs text-fg-muted">Tu peux aussi ajouter un MP4 pour transcrire les dialogues sur ton ordinateur.</p>{/if}
  {:else if D.transcript.trim() && !asrOpen && !draft.asr}
    <Button variant="ghost" class="justify-self-start" disabled={dis} title={dis?draft.status:undefined} onclick={() => (asrOpen = true)}>Transcrire à nouveau sur cet ordinateur</Button>
  {:else}
  <div class="flex flex-wrap items-end gap-3 text-sm">
    <label class="{label}"
      >Langue
      <select class={fieldInline} disabled={dis} bind:value={draft.d.lang} onchange={save}>
        {#if !connue}<option value={D.lang} disabled>{D.lang}, non prise en charge</option>{/if}
        {#each Object.entries(LANGS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <Button disabled={dis || !draft.videoUrl || !connue} title={draft.videoUrl ? '' : "Il faut d'abord la vidéo"} aria-describedby={connue ? undefined : 'langueInconnue'} onclick={() => draft.transcribe()}
      >Transcrire la vidéo</Button>
  </div>
  {#if draft.asr}
    {const mb = $derived(draft.asr.loadedMB)}
    <div class="flex items-center gap-3">
      <div class="min-w-0 grow">
        <MediaProgress live={draft.asr} detail={mb ? `${mb} Mo lu${mb > 1 ? 's' : ''}` : undefined} />
      </div>
      {#if !draft.asr.saving}<Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>{/if}
    </div>
  {:else if !connue}
    <p id="langueInconnue" class="text-sm">
      Vidéo en {D.lang}. La transcription sur cet ordinateur ne connaît pas cette langue. Colle le texte ou importe des sous-titres.
    </p>
  {:else}
    <p class="text-xs text-fg-muted">
      Le son reste sur ton ordinateur. Au premier usage, ClipClap télécharge automatiquement {modelSize}.
    </p>
  {/if}
  {/if}
</div>
