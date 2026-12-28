<script lang="ts">
import AudioLines from '@lucide/svelte/icons/audio-lines';
import Languages from '@lucide/svelte/icons/languages';
import Upload from '@lucide/svelte/icons/upload';
import { onMount } from 'svelte';
import { texteCourt } from '@/lib/creation';
import { draft, LANGS } from '@/lib/draft.svelte';
import { reportIssue, toast } from '@/lib/feedback.svelte';
import { enregistrer } from '@/lib/platform/fichiers';
import { langueConnue } from '@/lib/platform/transcription';
import { nombreDeMots, tempsDeParole } from '@/lib/recommandation';
import { captionsFile, sourceLines } from '@/lib/traduction';
import MediaProgress from '../MediaProgress.svelte';
import { field, fieldInline, label, pastille } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';
import TexteCourt from './TexteCourt.svelte';

// Ce qui se dit dans la vidéo : collé, importé en sous-titres, ou transcrit sur l'ordinateur.
let {
  video,
  modelSize,
  seul = false,
}: {
  /** Vidéo source affichée, pour y retrouver une réplique */ video?: HTMLVideoElement;
  modelSize: string;
  /** Le texte est la source, sans vidéo : ni origine à rappeler, ni texte à ressortir. */ seul?: boolean;
} = $props();
onMount(() => void draft.lireModele());
const D = $derived(draft.d);
const dis = $derived(draft.busy);
const connue = $derived(langueConnue(D.lang));
const mots = $derived(nombreDeMots(D.transcript));
const origine = $derived(D.tsource || (D.transcript.trim() && !seul ? 'Collée à la main' : ''));
const portugais = $derived(/\b(?:por|pt)(?:-|\b)/i.test(origine));
// Refaire une transcription ne sert qu’à la demande : le bouton n’apparaît alors qu’avec sa langue.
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

{#snippet lancer()}
  <div class="flex flex-wrap items-end gap-3 text-sm">
    <label class={label}>Langue de la vidéo
      <select class={fieldInline} disabled={dis} bind:value={draft.d.lang} onchange={save}>
        {#if !connue}<option value={D.lang} disabled>{D.lang}, non prise en charge</option>{/if}
        {#each Object.entries(LANGS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <Button disabled={dis || !connue} title={dis ? draft.status : undefined} aria-describedby={connue ? undefined : 'langueInconnue'} onclick={() => { asrOpen = false; void draft.transcribe(); }}
      ><AudioLines size={16} aria-hidden="true" />Transcrire la vidéo</Button>
  </div>
  {#if !connue}
    <p id="langueInconnue" class="text-sm">
      Vidéo en {D.lang}. La transcription sur cet ordinateur ne connaît pas cette langue. Colle le texte ou importe des sous-titres.
    </p>
  {:else if !draft.modelePret}
    <p class="text-sm text-fg-muted">La première fois, ClipClap télécharge automatiquement {modelSize}. Ensuite, chaque vidéo sans sous-titres se transcrit toute seule. Le son reste sur ton ordinateur.</p>
  {/if}
{/snippet}

<div class="grid gap-bloc">
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
    <h3 class="text-lg font-semibold">{seul ? 'Tes dialogues' : 'Ce qui se dit'}</h3>
    {#if origine}<span class="{pastille} bg-success-soft text-success">{origine}</span>{/if}
    {#if mots}<p class="text-sm text-fg-muted tabular-nums">{mots} mot{mots > 1 ? 's' : ''} · environ {tempsDeParole(D.transcript)} s à voix haute</p>{/if}
    <div class="ml-auto flex flex-wrap items-center gap-controle">
      {#if D.transcript.trim()}
        <Button size="sm" disabled={!!draft.translating} title={draft.translating ? draft.status : undefined}
          aria-expanded={expanded} aria-controls="transcriptTools" onclick={()=>expanded=!expanded}>
          {#if !expanded}<Languages size={16} aria-hidden="true" />{/if}{expanded ? 'Replier' : translation ? 'Voir la traduction' : seul ? 'Traduire' : 'Traduire ou exporter'}
        </Button>
      {/if}
      <FileButton size="sm" accept=".srt,.vtt" disabled={dis} title={dis ? draft.status : undefined} onpick={(f) => draft.importCaptions(f)}>
        <Upload size={16} aria-hidden="true" />
        Importer des sous-titres SRT ou VTT
      </FileButton>
    </div>
  </div>
  {#if portugais}<p class="text-sm text-fg-muted">Source en portugais, adaptation en français.</p>{/if}
  {#if draft.asr}
    {const mb = $derived(draft.asr.loadedMB)}
    <div class="flex items-center gap-3">
      <div class="min-w-0 grow">
        <MediaProgress live={draft.asr} detail={mb ? `${mb} Mo lu${mb > 1 ? 's' : ''}` : undefined} />
      </div>
      {#if !draft.asr.saving}<Button size="sm" onclick={() => draft.abort()}>Arrêter</Button>{/if}
    </div>
  {:else if draft.videoUrl && !D.transcript.trim()}
    <div class="grid gap-bloc rounded-control border border-border-strong bg-raised p-4" role="group" aria-label="Transcription automatique">
      <p class="font-semibold">Pas de sous-titres dans cette vidéo. ClipClap peut l’écouter et écrire les dialogues.</p>
      {@render lancer()}
    </div>
  {/if}
  <label for="cTr" class="sr-only">Transcription</label>
  <textarea
    id="cTr"
    rows={draft.videoUrl ? 8 : 16}
    class="{field} resize-y"
    placeholder={'Ma robe ?! Qui a fait ça ?\nDemande à Inès…\nMoi ? Jamais de la vie !'} oninput={() => {draft.d.translation=undefined;draft.asrError='';draft.d.sourceCues=undefined;draft.d.tsource='';}}
    disabled={dis} bind:value={draft.d.transcript} aria-describedby={seul ? 'texteCourt' : undefined}
    onchange={save}></textarea>
  {#if seul}<TexteCourt id="texteCourt" ecart={texteCourt(D)} conseil="Ajoute des répliques pour décider toi-même de la suite." />{/if}
  <div id="transcriptTools" hidden={!expanded || !D.transcript.trim()}>
    {#if D.transcript.trim() && expanded}
      <div class="grid gap-bloc">
        {#if !seul}{@render actions(false)}{/if}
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
  {#if draft.videoUrl && D.transcript.trim() && !draft.asr}
    {#if asrOpen}{@render lancer()}
    {:else}<Button variant="ghost" size="sm" class="justify-self-start" disabled={dis} title={dis?draft.status:undefined} onclick={() => (asrOpen = true)}>Transcrire à nouveau sur cet ordinateur</Button>{/if}
  {/if}
</div>
