<script lang="ts">
import { tick } from 'svelte';
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import JobActions from '../JobActions.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import ReglerMiniature from './ReglerMiniature.svelte';

// Onglet Miniature de Visuels (DESIGN.md, « Miniature TikTok ») : la seule place où régler, générer et refaire
// la miniature du film. L’aperçu TikTok, la file et le montage y renvoient.
let {
  mini,
  late,
  onview,
  retour,
  onretour,
}: { mini?: Job; late: boolean; onview: (src: string, video: boolean) => void; retour: string; onretour: () => void } = $props();
let prises = $state(false);
async function fermer() {
  prises = false;
  await tick();
  document.getElementById('menu-mini')?.focus();
}
</script>

{#if prises && mini}
  <section class="{card} max-w-xl" aria-label="Prises de la miniature"><TakeHistory job={mini} onclose={fermer} /></section>
{:else if production.thumbnail}
  <section id="job-mini" aria-labelledby="tMini" class="grid max-w-3xl grid-cols-[6rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-3 [overflow-wrap:anywhere]">
    {#if mini}<Thumb job={mini} {onview} />{/if}
    <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
      <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
      {#if mini?.thumbnail}
        <p class="text-sm text-fg-muted">{production.ready.mini?'Réglages de la prochaine prise':'Prochaine image'} · {mini.thumbnail.title}{badgeText(mini.thumbnail) ? ` · ${badgeText(mini.thumbnail)}` : ''}</p>
      {/if}
      {#if !mini}<p class="text-sm text-fg-muted">C’est l’image que l’on voit sur ton profil avant de lancer la vidéo.</p>{/if}
      {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
      <div class="flex flex-wrap items-center gap-2">
        <ReglerMiniature />
        {#if mini}<JobActions awaitingResult={late} job={mini} onpanneau={() => (prises = true)} />{/if}
      </div>
    </div>
  </section>
{:else}
  <p class="text-fg-muted">Ce scénario ne prévoit pas de miniature.</p>
{/if}
<div><Button onclick={onretour}>{retour}</Button></div>
