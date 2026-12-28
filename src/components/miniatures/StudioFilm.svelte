<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { onDestroy, untrack } from 'svelte';
import { atelierDuFilm } from '@/lib/atelier.svelte';
import { stepOf, stepPath } from '@/lib/filmSteps';
import { production } from '@/lib/production.svelte';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import ChoixVue from './ChoixVue.svelte';
import OutilAffiche from './OutilAffiche.svelte';
import type { Vue } from './versions';

// Le studio de miniatures d’un film (DESIGN.md, « Studio de miniatures ») : la seule place où régler, dessiner et choisir
// sa miniature, toujours avec ChatGPT. L’onglet Miniature, la page Visuels, l’aperçu TikTok, la file et la publication y mènent.
let {
  id,
  late,
  onglets,
  onview,
  retour,
  onretour,
}: {
  id: string;
  late: boolean;
  /** Les onglets de Visuels prennent une ligne au-dessus. */
  onglets: boolean;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  retour: string;
  onretour: () => void;
} = $props();
const atelier = $derived(atelierDuFilm(id));
const choix = $derived(production.propositions.length > 0);
let vue = $state<Vue>(untrack(() => (choix ? 'comparer' : 'tiktok')));
// Un réglage pas encore enregistré n’est jamais remplacé par la version du film.
$effect(() => {
  const reglages = production.thumbnail;
  if (reglages) untrack(() => atelier.lire(reglages));
});
onDestroy(() => void atelier.garder());
</script>

<div id="job-mini" class="grid {onglets ? 'h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-92px)]' : 'h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-32px)]'} min-h-[640px] grid-rows-[auto_minmax(0,1fr)] gap-cartes" onfocusout={() => atelier.modifie && void atelier.garder()}>
  <StepHead id="tStudio" path={stepPath(stepOf('Miniature'))} title={choix ? 'Choisis ta miniature' : production.ready.mini ? 'Ta miniature est prête' : 'Dessine ta miniature'}>
    <ChoixVue bind:vue />
    <Button onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>
  </StepHead>
  <OutilAffiche {atelier} bind:vue {late} legende={production.pkg?.title ?? ''} {onview} />
</div>
