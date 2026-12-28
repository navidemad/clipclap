<script lang="ts">
import UserRound from '@lucide/svelte/icons/user-round';
import { type Job, production } from '@/lib/production.svelte';
import { pastille } from './ui';

let {
  job,
  fond,
  onview,
}: {
  job: Job;
  /** Image de départ d’une vidéo encore absente : elle reste visible, assombrie, derrière l’invitation. */
  fond?: string;
  onview: (src: string, video: boolean, imageKey?: string) => void;
} = $props();
let over = $state(false);
const src = $derived(production.urls[job.out]);
const ready = $derived(!!production.ready[job.out]);

const action = $derived(
  job.kind === 'video'
    ? `${ready ? 'Voir' : 'Ajouter'} la vidéo, scène ${job.n}`
    : `${ready ? 'Agrandir' : 'Ajouter l’image'} : ${job.label}`,
);

function ondrop(e: DragEvent) {
  e.preventDefault();
  e.stopPropagation();
  over = false;
  const f = e.dataTransfer?.files[0];
  if (f && !/\.(html?|md|markdown)$/i.test(f.name)) production.proposerFichier(job, f);
}
</script>

<button
  type="button" id="thumb-{job.id}"
  class="relative overflow-hidden text-center text-xs {job.group === 'char'
    ? 'w-24 shrink-0 rounded-lg bg-input border border-dashed flex items-center justify-center text-fg-subtle ' + (ready ? 'aspect-[9/16]' : 'aspect-[3/4]')
    : `grid aspect-[9/16] w-full place-items-center rounded-md text-fg-muted bg-sunk ${ready ? '' : 'border-2 border-dashed'}`}
    {over ? 'border-link' : job.group === 'char' ? 'border-border-strong' : 'border-border-strong'}"
  aria-label={action}
  onclick={() => {
    if (!ready) document.getElementById(`media-${job.id}`)?.click();
    else if (src) onview(src, job.kind === 'video', job.out);
  }}
  ondragover={(e) => {
    e.preventDefault();
    over = true;
  }}
  ondragleave={() => (over = false)}
  {ondrop}
>
  {#if ready && src}
    {#if job.kind === 'video'}
      <video {src} muted preload="metadata" class="size-full object-cover"></video>
      <span class="absolute bottom-2 left-2 {pastille} bg-sunk/85 text-fg">Voir</span>
    {:else}
      <!-- Une planche se montre entière : le visage est tout en haut. -->
      <img {src} alt="" class="size-full {job.group === 'char' ? 'object-contain' : 'object-cover'}" />
    {/if}
  {:else}
    {#if job.group === 'char'}
      <span class="grid justify-items-center gap-2 px-2"><UserRound size={32} strokeWidth={1.25} aria-hidden="true" />Ajouter l’image</span>
    {:else if fond}
      <img src={fond} alt="" class="absolute inset-0 size-full object-cover opacity-40" />
      <span class="relative grid justify-items-center gap-1 rounded-md bg-sunk/85 px-4 py-3 text-sm"><b class="text-fg">{production.etat(job) === 'todo' ? 'Vidéo à faire' : 'Vidéo pas encore reçue'}</b>Ajouter un fichier vidéo</span>
    {:else}
    Ajouter<br />{job.kind === 'video' ? 'la vidéo' : 'l’image'}
    {/if}
  {/if}
</button>
