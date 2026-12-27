<script lang="ts">
import Hash from '@lucide/svelte/icons/hash';
import Type from '@lucide/svelte/icons/type';
import Users from '@lucide/svelte/icons/users';
import { tick } from 'svelte';
import { stepOf, stepPath, stepTitles } from '@/lib/filmSteps';
import { type Job, production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import JobActions from '../JobActions.svelte';
import StepHead from '../StepHead.svelte';
import TakeHistory from '../TakeHistory.svelte';
import Thumb from '../Thumb.svelte';
import { card } from '../ui';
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
const reperes = $derived(
  [
    { nom: 'Titre', texte: mini?.thumbnail?.title, icone: Type },
    { nom: 'Numérotation', texte: mini?.thumbnail && badgeText(mini.thumbnail), icone: Hash },
    { nom: 'Personnages', texte: mini?.refs.map(production.refLabel).join(', '), icone: Users },
  ].filter(({ texte }) => texte),
);
const etape = stepOf('Miniature');
const choix = $derived(production.propositions.length > 0);
async function fermer() {
  prises = false;
  await tick();
  document.getElementById('prises-mini')?.focus();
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
  <section id="job-mini" aria-labelledby="tMini" class="{card} grid {mini ? 'grid-cols-[auto_minmax(0,1fr)_var(--panneau-etroit)]' : ''} items-start gap-sections [overflow-wrap:anywhere]">
    {#if mini}<div class="aspect-[9/16] h-[62dvh]"><Thumb job={mini} {onview} /></div>{/if}
    <div class="grid min-w-0 content-start gap-cartes">
      <div class="grid gap-1">
        <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
        <p class="max-w-[70ch] text-sm text-fg-muted">C’est l’image que l’on voit sur ton profil avant de lancer la vidéo.</p>
      </div>
      {#if mini?.thumbnail}
        <dl class="grid gap-bloc text-sm">
          {#each reperes as { nom, texte, icone: Icone } (nom)}
            <div class="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-bloc">
              <Icone size={20} class="row-span-2 mt-0.5 text-link" aria-hidden="true" /><dt class="text-xs text-fg-muted">{nom}</dt><dd>{texte}</dd>
            </div>
          {/each}
        </dl>
        {#if production.ready.mini}<p class="text-xs text-fg-muted">Un réglage changé ici sert à la prochaine prise. L’image affichée ne bouge pas.</p>{/if}
      {/if}
      <ReglerMiniature />
      {#if mini}<div class="grid gap-bloc"><JobActions awaitingResult={late} job={mini} forme="boutons" onpanneau={() => (prises = true)} /></div>{/if}
    </div>
    {#if mini}
      <figure class="grid gap-2">
        <figcaption class="text-sm font-semibold">Sur ton profil</figcaption>
        <!-- TikTok recadre en 3:4 : le titre doit rester entier dans cette case. -->
        <div class="grid grid-cols-3 gap-1 overflow-hidden rounded-md">
          {#each [0, 1, 2, 3, 4, 5] as place (place)}
            <div class="aspect-[3/4] overflow-hidden bg-raised">
              {#if place === 1 && production.ready.mini && production.urls.mini}<img src={production.urls.mini} alt="Miniature recadrée comme dans la grille du profil" class="size-full object-cover" />{/if}
            </div>
          {/each}
        </div>
        <p class="text-xs text-fg-muted">TikTok coupe le haut et le bas : vérifie que le titre se lit en entier.</p>
      </figure>
    {/if}
  </section>
{:else}
  <p class="text-fg-muted">Ce scénario ne prévoit pas de miniature.</p>
{/if}
