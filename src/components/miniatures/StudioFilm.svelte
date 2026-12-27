<script lang="ts">
import { onDestroy, untrack } from 'svelte';
import { atelierDuFilm } from '@/lib/atelier.svelte';
import { get } from '@/lib/db';
import { stepOf, stepPath } from '@/lib/filmSteps';
import { production, projects } from '@/lib/production.svelte';
import { voisinsDuProfil } from '@/lib/thumbnail';
import StepHead from '../StepHead.svelte';
import { segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import ChoixVue from './ChoixVue.svelte';
import OutilAffiche from './OutilAffiche.svelte';
import OutilTitre from './OutilTitre.svelte';
import type { Vue } from './versions';

// Le studio de miniatures d’un film (DESIGN.md, « Studio de miniatures ») : la seule place où régler, dessiner et choisir
// sa miniature. L’onglet Miniature, la page Visuels, l’aperçu TikTok, la file et le montage y mènent.
let {
  id,
  late,
  vue: depart,
  onglets,
  onview,
  retour,
  onretour,
}: {
  id: string;
  late: boolean;
  /** Affichage demandé par l’écran d’où l’on vient. */
  vue?: Vue;
  /** Les onglets de Visuels prennent une ligne au-dessus. */
  onglets: boolean;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  retour: string;
  onretour: () => void;
} = $props();
const atelier = $derived(atelierDuFilm(id));
const choix = $derived(production.propositions.length > 0);
let vue = $state<Vue>(untrack(() => depart ?? (choix ? 'comparer' : 'tiktok')));
let simple = $state(false);
// Un réglage pas encore enregistré n’est jamais remplacé par la version du film.
$effect(() => {
  const reglages = production.thumbnail;
  if (reglages) untrack(() => atelier.lire(reglages));
});
onDestroy(() => void atelier.garder());

const scenes = $derived(production.jobs.filter((j) => j.group === 'scene' && j.kind === 'image' && production.ready[j.out]));
const voisins = $derived(voisinsDuProfil(projects.list, id));
const legende = $derived(production.pkg?.title ?? '');
const suite = $derived(!!production.state.affiche && atelier.reprendre);
let scene = $state('');
async function prendre(out: string) {
  scene = out;
  const image = await get<Blob>('media', production.full(out)).catch(() => undefined);
  if (scene === out) await atelier.choisirImage(image);
}
const mini = $derived(production.producer('mini'));
const bloque = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : mini && production.awaitingResult(mini)
      ? 'Récupère d’abord la miniature.'
      : atelier.invalide || (atelier.image ? undefined : 'Choisis d’abord une image.'),
);
async function utiliser() {
  if (mini) production.proposerFichier(mini, await atelier.dessiner());
}
</script>

<div id="job-mini" class="grid {onglets ? 'h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-92px)]' : 'h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-32px)]'} min-h-[640px] grid-rows-[auto_minmax(0,1fr)] gap-cartes" onfocusout={() => atelier.modifie && void atelier.garder()}>
  <StepHead id="tStudio" path={stepPath(stepOf('Miniature'))} title={choix ? 'Choisis ta miniature' : production.ready.mini ? 'Ta miniature est prête' : 'Dessine ta miniature'}>
    <div class={segmentGroup} role="group" aria-label="Façon de créer">
      <button type="button" class={segment} aria-pressed={!simple} onclick={() => (simple = false)}>Affiche ChatGPT</button>
      <button type="button" class={segment} aria-pressed={simple} onclick={() => (simple = true)}>Sans ChatGPT</button>
    </div>
    <ChoixVue bind:vue />
    <Button onclick={onretour}>{retour}</Button>
  </StepHead>
  {#if simple}
    <OutilTitre {atelier} bind:vue {legende} {voisins} fige={suite} exemple={scenes[0] && production.urls[scenes[0].out]}>
      {#snippet images()}
        {#if scenes.length}
          <div class="grid gap-2">
            <span class="text-xs font-semibold">Image du film</span>
            <div class="grid grid-cols-5 gap-controle" role="group" aria-label="Image du film">
              {#each scenes as job (job.out)}
                <button type="button" aria-label="Scène {job.n}" aria-pressed={scene === job.out} onclick={() => prendre(job.out)} class="overflow-hidden rounded-md {scene === job.out ? 'ring-2 ring-link' : ''}"><img src={production.urls[job.out]} alt="" class="aspect-[9/16] w-full object-cover" /></button>
              {/each}
            </div>
          </div>
        {/if}
      {/snippet}
      {#snippet actions()}
        {#if mini && !choix}
          <Button size="sm" class="justify-self-start" disabled={!!bloque} title={bloque} onclick={utiliser}>Utiliser pour ce film</Button>
          <p class="text-xs text-fg-muted">La miniature actuelle reste dans les versions. Exporter ne la change pas.</p>
        {/if}
      {/snippet}
    </OutilTitre>
  {:else}
    <OutilAffiche {atelier} bind:vue {late} {legende} {voisins} {onview} />
  {/if}
</div>
