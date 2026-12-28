<script lang="ts">
import { type ComponentProps, onMount, tick } from 'svelte';
import { propositionsVideos } from '@/lib/controles';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import AlerteRythme from './AlerteRythme.svelte';
import Deliverables from './Deliverables.svelte';
import ImagesAbsentes from './ImagesAbsentes.svelte';
import ListeScenes from './ListeScenes.svelte';
import SceneAnimation from './SceneAnimation.svelte';

// Étape Animation, sous son en-tête : les scènes à gauche, la vidéo choisie au centre, sa fiche à droite.
// Les trois colonnes prennent la hauteur que laissent l’en-tête et la file : chacune défile seule, la page non.
// Rien d’autre ne s’y règle, la musique et les sous-titres attendent le montage.
let {
  absent,
  shots,
  clips,
  selected = $bindable(),
  rythme,
  outLabel,
  onpreview,
  ...scene
}: Omit<ComponentProps<typeof SceneAnimation>, 'scene' | 'clip' | 'suivante' | 'onsuivante'> & {
  absent: string[];
  shots: ComponentProps<typeof ListeScenes>['shots'];
  clips: Reviewed[];
  selected: number;
  /** Les vidéos restent à payer : une réplique trop longue se corrige encore. */
  rythme: boolean;
  outLabel: string;
  onpreview: () => void;
} = $props();
// L’étape s’ouvre d’elle-même après la validation des images : son action principale doit être à l’écran.
onMount(() => window.scrollTo(0, 0));
const choisie = $derived(production.timeline.find((s) => s.n === selected));
// La prochaine scène signalée après celle-ci, puis les premières : on les enchaîne sans revenir à la liste.
const signalees = $derived(propositionsVideos(clips).flatMap((p) => p.n ?? []));
const suivante = $derived(signalees.find((n) => n > selected) ?? signalees.find((n) => n !== selected));
async function passer(n: number) {
  selected = n;
  await tick();
  document.getElementById('tScene')?.focus();
}
</script>

<ImagesAbsentes {absent} />
{#if rythme}<AlerteRythme />{/if}
<div class="grid min-h-120 flex-1 basis-0 grid-cols-[var(--panneau-etroit)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-cartes">
  <ListeScenes {shots} bind:selected {onpreview} />
  {#if choisie}
    {#key choisie.n}<SceneAnimation {...scene} scene={choisie} {suivante} onsuivante={passer} clip={clips.find((c) => c.n === selected)} />{/key}
  {/if}
</div>
{#if production.state.copyMissing}<Deliverables {outLabel} />{/if}
