<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { onDestroy, untrack } from 'svelte';
import { atelierDuFilm } from '@/lib/atelier.svelte';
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
  aValider,
  onview,
  retour,
  onretour,
}: {
  id: string;
  late: boolean;
  /** Tout est prêt : la barre du bas porte l’action principale. */
  aValider: boolean;
  onview: (src: string, video: boolean, imageKey?: string) => void;
  retour: string;
  onretour: () => void;
} = $props();
const atelier = $derived(atelierDuFilm(id));
const choix = $derived(production.propositions.length > 0);
// On ne choisit pas entre des affiches qui n’existent pas encore.
const dessinees = $derived(production.propositions.some((j) => production.ready[j.out]));
let vue = $state<Vue>(untrack(() => (choix ? 'comparer' : 'tiktok')));
// Un réglage pas encore enregistré n’est jamais remplacé par la version du film.
$effect(() => {
  const reglages = production.thumbnail;
  if (reglages) untrack(() => atelier.lire(reglages));
});
onDestroy(() => void atelier.garder());
</script>

<div id="job-mini" class="grid h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-var(--frise,0px)-32px)] min-h-[640px] grid-rows-[auto_minmax(0,1fr)] gap-cartes" onfocusout={() => atelier.modifie && void atelier.garder()}>
  <StepHead id="tStudio" title={choix ? (dessinees ? 'Choisis ta miniature' : 'Dessine tes miniatures') : production.ready.mini ? 'Ta miniature est prête' : 'Dessine ta miniature'}>
    <ChoixVue bind:vue />
    <Button size="sm" onclick={onretour}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>
  </StepHead>
  <OutilAffiche {atelier} bind:vue {late} {aValider} legende={production.pkg?.title ?? ''} {onview} />
</div>
