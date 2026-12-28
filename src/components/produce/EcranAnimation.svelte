<script lang="ts">
import { type ComponentProps, onMount, tick } from 'svelte';
import { propositionsVideos } from '@/lib/controles';
import { production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import AlerteRythme from './AlerteRythme.svelte';
import Deliverables from './Deliverables.svelte';
import ImagesAbsentes from './ImagesAbsentes.svelte';
import LeFilm from './LeFilm.svelte';
import SceneAnimation from './SceneAnimation.svelte';

// Étape Animation, sous son en-tête : la scène choisie en large, puis le film. Rien d’autre ne s’y règle,
// la musique et les sous-titres attendent le montage.
let {
  absent,
  shots,
  clips,
  selected = $bindable(),
  rythme,
  outLabel,
  filmReady,
  onpreview,
  ...scene
}: Omit<ComponentProps<typeof SceneAnimation>, 'scene' | 'clip' | 'suivante' | 'onsuivante'> & {
  absent: string[];
  shots: ComponentProps<typeof LeFilm>['shots'];
  clips: Reviewed[];
  selected: number;
  /** Les vidéos restent à payer : une réplique trop longue se corrige encore. */
  rythme: boolean;
  outLabel: string;
  filmReady: boolean;
  onpreview: () => void;
} = $props();
// L’étape s’ouvre d’elle-même après la validation des images : son action principale doit être à l’écran.
onMount(() => window.scrollTo(0, 0));
const choisie = $derived(production.timeline.find((s) => s.n === selected));
// La prochaine scène signalée après celle-ci, puis les premières : on les enchaîne sans revenir à la frise.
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
{#if choisie}
  {#key choisie.n}<SceneAnimation {...scene} scene={choisie} {suivante} onsuivante={passer} clip={clips.find((c) => c.n === selected)} />{/key}
{/if}
<LeFilm {shots} bind:selected {onpreview} />
{#if production.state.copyMissing}<Deliverables {filmReady} {outLabel} />{/if}
