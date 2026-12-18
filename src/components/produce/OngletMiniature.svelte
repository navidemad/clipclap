<script lang="ts">
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import JobActions from '../JobActions.svelte';
import Thumb from '../Thumb.svelte';
import ThumbnailEditor from '../ThumbnailEditor.svelte';
import Button from '../ui/Button.svelte';

// Onglet Miniature de Visuels (DESIGN.md, « Miniature TikTok ») : la seule place où régler, générer et refaire
// la miniature du film. L’aperçu TikTok, la file et le montage y renvoient.
let {
  chars,
  mini,
  late,
  onview,
  retour,
  onretour,
}: { chars: Job[]; mini?: Job; late: boolean; onview: (src: string, video: boolean) => void; retour: string; onretour: () => void } =
  $props();
</script>

{#if production.thumbnail}
  <section id="job-mini" aria-labelledby="tMini" class="grid max-w-3xl grid-cols-[6rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-3 [overflow-wrap:anywhere]">
    {#if mini}<Thumb job={mini} {onview} />{/if}
    <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
      <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
      {#if mini?.thumbnail}
        <p class="text-sm text-fg-muted">{production.ready.mini?'Réglages de la prochaine prise':'Prochaine image'} · {mini.thumbnail.title}{badgeText(mini.thumbnail) ? ` · ${badgeText(mini.thumbnail)}` : ''}</p>
      {/if}
      {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
      <div class="flex flex-wrap items-center gap-2">
        {#key production.pkg?.id}
          <ThumbnailEditor initial={production.thumbnail} sheets={chars} onsave={value=>production.setThumbnail(value)}
            scenes={production.jobs.filter(j=>j.group==='scene' && j.kind==='image' && production.ready[j.out]).map(j=>({key:production.full(j.out),label:j.label}))}
            missing={!mini} ready={production.ready.mini}
            reason={production.running ? 'Attends la fin de la production.' : mini && production.awaitingResult(mini) ? 'Récupère d’abord la miniature.' : undefined} />
        {/key}
        {#if mini}<JobActions awaitingResult={late} job={mini} />{/if}
      </div>
    </div>
  </section>
{:else}
  <p class="text-fg-muted">Ce scénario ne prévoit pas de miniature.</p>
{/if}
<div><Button onclick={onretour}>{retour}</Button></div>
