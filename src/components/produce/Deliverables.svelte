<script lang="ts">
import { backupLabel, downloadMediaLabel } from '@/lib/delivery';
import { type Job, production } from '@/lib/production.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import ThumbnailEditor from '../ThumbnailEditor.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Sous le film : la miniature TikTok et les fichiers à garder.
let {
  chars,
  montage = false,
  mini,
  late,
  outLabel,
  onview,
}: {
  montage?: boolean;
  chars: Job[];
  mini?: Job;
  late: boolean;
  outLabel: string;
  onview: (src: string, video: boolean) => void;
} = $props();
</script>

<aside class="col-start-1 grid grid-cols-[minmax(250px,1fr)_minmax(0,1fr)] items-start gap-5 [overflow-wrap:anywhere]" aria-label="Fichiers et miniature">
  {#if production.thumbnail}
    <section id="job-mini" aria-labelledby="tMini" class="grid col-span-2 grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-4">
      {#if mini && (!montage || production.ready.mini)}<Thumb job={mini} {onview} />{/if}
      <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
        <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
        {#if mini?.thumbnail}
          <p class="text-sm text-fg-muted">{production.ready.mini?'Réglages de la prochaine prise':'Prochaine image'} · {mini.thumbnail.title}{mini.thumbnail.part ? ` · Partie ${mini.thumbnail.part}` : ''}</p>
        {/if}
        {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
        {#if montage}
          <p class="text-sm text-fg-muted">Pour modifier la miniature, reviens à l’étape 3 · Production.</p>
        {:else}
        <div class="flex flex-wrap items-center gap-2">
        {#key production.pkg?.id}
          <ThumbnailEditor initial={production.thumbnail} sheets={chars} onsave={value=>production.setThumbnail(value)}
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
  <section aria-labelledby="tFiles" class="col-span-2 grid min-w-0 gap-3 rounded-card border border-border-subtle bg-card p-4">
    <h2 id="tFiles" tabindex="-1" class="text-lg font-semibold">Fichiers du film</h2>
    {#if production.state.copyMissing}
      <Notice tone="warning" title="Copie à terminer">ClipClap n’a pas pu écrire dans le dossier. Tes médias restent dans le Studio. Vérifie l’espace libre et les droits d’écriture ou choisis un autre dossier.</Notice>
    {/if}
    <p class="select-text font-mono text-xs text-fg-muted wrap-anywhere">{outLabel}</p>
    <div class="flex flex-wrap gap-2">
      <Button size="sm" onclick={() => production.chooseOutDir()}>Choisir un dossier de destination</Button>
      <Button size="sm" disabled={production.running} aria-describedby={production.running?'mediaBusy':undefined} onclick={() => production.saveAll()}>{downloadMediaLabel}</Button>
    </div>
    {#if production.running}<p id="mediaBusy" class="text-xs text-fg-muted">Attends la fin de la production pour enregistrer les médias.</p>{/if}
    <div class="grid justify-items-start gap-2 border-t border-border-strong pt-3">
      <Button size="sm" disabled={production.running || production.backingUp} aria-describedby="backupHint" title="Sauvegarder le projet et ses médias" onclick={() => production.backup()}>{backupLabel}</Button>
      <p id="backupHint" role={production.backingUp ? "status" : undefined} class="text-xs text-fg-muted">{production.backingUp ? 'Sauvegarde en cours…' : production.running ? 'Attends la fin de la production pour sauvegarder.' : 'Le fichier .studio regroupe ton scénario, tes médias et tes réglages de montage. Pour publier la vidéo, crée le MP4 au montage.'}</p>
    </div>
  </section>
</aside>
