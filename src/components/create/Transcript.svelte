<script lang="ts">
import { draft, LANGS, MODELS } from '@/lib/draft.svelte';
import { toast } from '@/lib/feedback.svelte';
import MediaProgress from '../MediaProgress.svelte';
import { field, fieldInline, label } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';

// Ce qui se dit dans la vidéo : collé, importé en sous-titres, ou transcrit sur l'ordinateur.
let {
  video,
  modelSize,
  onedit,
}: { /** Vidéo source affichée, pour y retrouver une réplique */ video?: HTMLVideoElement; modelSize: string; onedit: () => void } =
  $props();
const D = $derived(draft.d);
const dis = $derived(draft.busy);
// Réglages de la transcription locale : montrés quand ils servent (pas de texte encore, ou demande explicite)
let asrOpen = $state(false);
const save = () => draft.save().catch(() => toast('Brouillon non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

<div class="grid gap-3">
  <label for="cTr" class="sr-only">Transcription</label>
  <textarea
    id="cTr"
    rows="3"
    class="{field} resize-y"
    placeholder="Colle ici les dialogues de la vidéo." oninput={() => {onedit();draft.asrError='';draft.d.sourceCues=undefined;draft.d.tsource='';}}
    disabled={dis} bind:value={draft.d.transcript}
    onchange={save}></textarea>
  <FileButton variant="ghost" class="justify-self-start" accept=".srt,.vtt" disabled={dis} title={dis ? draft.status : undefined} onpick={(f) => draft.importCaptions(f)}>
    Importer des sous-titres SRT ou VTT
  </FileButton>
  {#if D.sourceCues?.length && draft.videoUrl}
    <label class="text-sm">Retrouver une réplique dans la source
      <select class="{field} w-full" onchange={(e)=>{if(video && e.currentTarget.value) video.currentTime=Number(e.currentTarget.value);}}>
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
    <Button variant="ghost" class="justify-self-start" onclick={() => (asrOpen = true)}>Transcrire à nouveau sur cet ordinateur</Button>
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
    <Button disabled={dis || !draft.videoUrl} title={draft.videoUrl ? '' : "Il faut d'abord la vidéo"} onclick={() => draft.transcribe()}
      >Transcrire la vidéo</Button>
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
