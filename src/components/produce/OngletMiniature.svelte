<script lang="ts">
import { tick } from 'svelte';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import JobActions from '../JobActions.svelte';
import StepHead from '../StepHead.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card, carteListe } from '../ui';
import Button from '../ui/Button.svelte';
import ChoixMiniature from './ChoixMiniature.svelte';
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
const etape = stepOf('Miniature');
const choix = $derived(production.propositions.length > 0);
async function fermer() {
  prises = false;
  await tick();
  document.getElementById('menu-mini')?.focus();
}
</script>

<StepHead path={stepPath(etape)} title={choix ? 'Choisis ta miniature' : production.ready.mini ? 'Ta miniature est prête' : stepTitles[etape]}
  sub={choix ? 'Elle servira de modèle à tous les épisodes de la série.' : undefined}>
  {#if choix}<ReglerMiniature />{/if}
  <Button onclick={onretour}>{retour}</Button>
</StepHead>
{#if prises && mini}
  <section class="{card}" aria-label="Prises de la miniature"><TakeHistory job={mini} onclose={fermer} /></section>
{:else if choix}
  <ChoixMiniature {late} {onview} />
{:else if production.thumbnail}
  <section id="job-mini" aria-labelledby="tMini" class="{carteListe} flex items-start gap-cartes [overflow-wrap:anywhere]">
    {#if mini}<div class="w-(--panneau-fixe) shrink-0"><Thumb job={mini} {onview} /></div>{/if}
    <div class="grid min-w-0 grow gap-2">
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
