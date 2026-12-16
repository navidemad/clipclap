<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import ThumbnailEditor from '../ThumbnailEditor.svelte';
import Button from '../ui/Button.svelte';

// Sous le film : la miniature TikTok et les fichiers à garder.
let {
  chars,
  mini,
  late,
  outLabel,
  onview,
}: { chars: Job[]; mini?: Job; late: boolean; outLabel: string; onview: (src: string, video: boolean) => void } = $props();
</script>

<aside class="col-start-1 grid grid-cols-[minmax(250px,1fr)_minmax(0,1fr)] items-start gap-5 [overflow-wrap:anywhere]" aria-label="Fichiers et miniature">
  {#if production.thumbnail}
    <section id="job-mini" aria-labelledby="tMini" class="grid col-span-2 grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-4">
      {#if mini}<Thumb job={mini} {onview} />{/if}
      <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
        <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
        {#if mini?.thumbnail}
          <p class="text-sm text-fg-muted">Prochaine image · {mini.thumbnail.title}{mini.thumbnail.part ? ` · Partie ${mini.thumbnail.part}` : ''}</p>
        {/if}
        {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
        {#key production.pkg?.id}
          <ThumbnailEditor initial={production.thumbnail} sheets={chars} onsave={value=>production.setThumbnail(value)}
            missing={!mini} ready={production.ready.mini}
            reason={production.running ? 'Attends la fin de la production.' : mini && production.awaitingResult(mini) ? 'Récupère d’abord la miniature.' : undefined} />
        {/key}
        {#if mini}
          <JobActions awaitingResult={late} job={mini} />
          {#if production.ready.mini && mini.thumbnail && !late && !production.blockedJob(mini)}
            <Button variant="ghost" size="sm" class="justify-self-start" disabled={production.running} title={production.running?'Attends la fin de la production.':'Demander une nouvelle image à Codex'} onclick={()=>production.runOne('mini')}>Refaire la miniature</Button>
          {/if}
        {/if}
      </div>
    </section>
  {/if}
  <section aria-labelledby="tFiles" class="grid content-start gap-1">
    <h2 id="tFiles" class="px-3 text-xs font-semibold text-fg-muted">Fichiers du film</h2>
    <p class="px-3 text-xs text-fg-muted">Les images restent dans le studio. Clique sur « Télécharger » pour en garder une dans ton dossier.</p>
    <p class="select-text px-3 py-1 font-mono text-xs wrap-anywhere">{outLabel}</p>
    <Button variant="ghost" size="sm" align="start" onclick={() => production.chooseOutDir()}
      >{production.outDir ? 'Changer le dossier de sortie' : 'Choisir le dossier de sortie'}</Button>
    <Button variant="ghost" size="sm" align="start" onclick={() => production.saveAll()}>Télécharger tous les fichiers</Button>
    <Button variant="ghost" size="sm" align="start" disabled={production.running || production.backingUp} title={production.running || production.backingUp ? "Attends la fin de la production ou de la sauvegarde" : undefined} onclick={() => production.backup()}>Sauvegarder le film</Button>
    <p role="status" class="px-3 text-xs text-fg-muted">{production.backingUp ? 'Sauvegarde en cours…' : 'Le fichier .studio contient le scénario et les médias prêts. Ouvre-le avec « Importer un package ».'}</p>
  </section>
</aside>
