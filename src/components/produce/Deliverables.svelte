<script lang="ts">
import { backupLabel, downloadMediaLabel } from '@/lib/delivery';
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import ThumbnailEditor from '../ThumbnailEditor.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import ProductionCounts from './ProductionCounts.svelte';

// Sous le film : la miniature TikTok et les fichiers à garder.
let {
  filmReady,
  chars,
  montage = false,
  mini,
  late,
  outLabel,
  onview,
}: {
  montage?: boolean;
  filmReady: boolean;
  chars: Job[];
  mini?: Job;
  late: boolean;
  outLabel: string;
  onview: (src: string, video: boolean) => void;
} = $props();
const hasMedia = $derived(production.jobs.some((job) => production.ready[job.out]));
</script>

<aside class="{montage?'':'col-start-1'} grid grid-cols-[repeat(auto-fit,minmax(min(100%,440px),1fr))] items-start gap-3 [overflow-wrap:anywhere]" aria-label="Fichiers et miniature">
  {#if production.thumbnail}
    <section id="job-mini" aria-labelledby="tMini" class="grid grid-cols-[6rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-3">
      {#if mini && (!montage || production.ready.mini)}<Thumb job={mini} {onview} />{/if}
      <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
        <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
        {#if mini?.thumbnail}
          <p class="text-sm text-fg-muted">{production.ready.mini?'Réglages de la prochaine prise':'Prochaine image'} · {mini.thumbnail.title}{badgeText(mini.thumbnail) ? ` · ${badgeText(mini.thumbnail)}` : ''}</p>
        {/if}
        {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
        {#if montage}
          <p class="text-sm text-fg-muted">Pour modifier la miniature, reviens à l’étape 6 · Images.</p>
        {:else}
        <div class="flex flex-wrap items-center gap-2">
        {#key production.pkg?.id}
          <ThumbnailEditor initial={production.thumbnail} sheets={chars} onsave={value=>production.setThumbnail(value)}
            scenes={production.jobs.filter(j=>j.group==='scene' && j.kind==='image' && production.ready[j.out]).map(j=>({key:production.full(j.out),label:j.label}))}
            missing={!mini} ready={production.ready.mini}
            reason={production.running ? 'Attends la fin de la production.' : mini && production.awaitingResult(mini) ? 'Récupère d’abord la miniature.' : undefined} />
        {/key}
        {#if mini}
          <JobActions awaitingResult={late} job={mini} />
        {/if}
        </div>
        {/if}
      </div>
    </section>
  {/if}
  <section aria-labelledby="tFiles" class="grid min-w-0 gap-2 rounded-card border border-border-subtle bg-card p-3">
    <h2 id="tFiles" tabindex="-1" class="text-lg font-semibold">Fichiers du film</h2>
    <dl class="grid grid-cols-2 gap-x-6 gap-y-2 rounded-control bg-input p-3 text-xs text-fg-muted">
      <div class="flex justify-between gap-2"><dt>Scénario</dt><dd class="text-fg">Disponible</dd></div>
      {#if montage}<ProductionCounts compact />{/if}
      <div class="flex justify-between gap-2"><dt>Film MP4</dt><dd class="text-fg">{filmReady ? 'Prêt' : 'À exporter'}</dd></div>
    </dl>
    {#if !hasMedia}<p class="text-sm text-fg-muted">Tu pourras copier les images et les vidéos dès que tu en auras ajouté ou généré une.</p>{/if}
    {#if production.state.copyMissing}
      <Notice tone="warning" title="Copie à terminer">ClipClap n’a pas pu écrire dans le dossier. Tes médias restent dans le Studio. Vérifie l’espace libre et les droits d’écriture ou choisis un autre dossier.</Notice>
    {/if}
    <p class="select-text font-mono text-xs text-fg-muted wrap-anywhere">{outLabel}</p>
    <div class="flex flex-wrap gap-2">
      <Button size="sm" onclick={() => production.chooseOutDir()}>Choisir un dossier de destination</Button>
      {#if hasMedia}<Button size="sm" disabled={production.running} aria-describedby={production.running?'mediaBusy':undefined} onclick={() => production.saveAll()}>{downloadMediaLabel}</Button>{/if}
    </div>
    {#if production.running}<p id="mediaBusy" class="text-xs text-fg-muted">Attends la fin de la production pour enregistrer les médias.</p>{/if}
    <div class="grid justify-items-start gap-2 border-t border-border-strong pt-3">
      <Button size="sm" disabled={production.running || production.backingUp} aria-describedby="backupHint" title="Sauvegarder le projet et ses médias" onclick={() => production.backup()}>{backupLabel}</Button>
      <p id="backupHint" role={production.backingUp ? "status" : undefined} class="text-xs text-fg-muted">{production.backingUp ? 'Sauvegarde en cours…' : production.running ? 'Attends la fin de la production pour sauvegarder.' : 'Le fichier .studio regroupe ton scénario, tes médias et tes réglages de montage. Pour publier la vidéo, crée le MP4 à l’étape Export.'}</p>
    </div>
  </section>
</aside>
