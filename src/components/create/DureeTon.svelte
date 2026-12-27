<script lang="ts">
import Flame from '@lucide/svelte/icons/flame';
import MapPin from '@lucide/svelte/icons/map-pin';
import MessageSquare from '@lucide/svelte/icons/message-square';
import Shuffle from '@lucide/svelte/icons/shuffle';
import SkipForward from '@lucide/svelte/icons/skip-forward';
import Smile from '@lucide/svelte/icons/smile';
import { untrack } from 'svelte';
import { type Direction, tons } from '@/lib/adaptation';
import { decoupage } from '@/lib/decoupage';
import { formatChoisi, formats, insecable } from '@/lib/durees';
import type { Conseil } from '@/lib/recommandation';
import { sceneCount } from '@/lib/text';
import { carteListe, field, label, sectionHead } from '../ui';
import Vignette from './Vignette.svelte';

// La durée d’abord, avec les scènes qu’elle donne pour le moteur vidéo choisi, puis le ton, qui se cumule.
let {
  options = $bindable<Direction[]>([]),
  cible = $bindable<number | undefined>(),
  longues = false,
  moteur = 'Grok Build',
  conseil,
  busy,
  onchange,
}: {
  options?: Direction[];
  cible?: number;
  longues?: boolean;
  moteur?: string;
  conseil?: Conseil;
  busy?: string;
  onchange?: () => void;
} = $props();
const icones: Partial<Record<Direction, typeof Flame>> = {
  france: MapPin,
  trash: MessageSquare,
  drama: Flame,
  humour: Smile,
  twist: Shuffle,
  suite: SkipForward,
};
const conseillee = $derived(conseil?.duree?.format);
const liste = $derived(formats(longues, typeof conseillee === 'number' ? conseillee : undefined));
const choisi = $derived(formatChoisi(liste, options, cible));
const plusLong = $derived(Math.max(...liste.map((f) => f.scenes.reduce((a, b) => a + b, 0))));
const estConseille = (f: (typeof liste)[number]) =>
  typeof conseillee === 'number' ? f.cible === decoupage(conseillee, longues)?.total : f.id === conseillee;
const sansDuree = () => options.filter((id) => id !== 'courte' && id !== 'longue');

function prendre(f: (typeof liste)[number]) {
  saisie = undefined;
  cible = f.cible;
  options = f.option ? [...sansDuree(), f.option] : sansDuree();
  onchange?.();
}
// Le nombre saisi reste affiché tel quel : l’arrondi s’explique à côté au lieu de changer sous les doigts.
let saisie = $state(untrack(() => (choisi === 'mesure' ? cible : undefined)));
const mesure = $derived(saisie === undefined || saisie === null ? undefined : decoupage(saisie, longues));
function mesurer() {
  if (!mesure) return;
  cible = mesure.total;
  options = sansDuree();
  onchange?.();
}
function cocher(id: Direction) {
  options = options.includes(id) ? options.filter((x) => x !== id) : [...options, id];
  onchange?.();
}
</script>

{#snippet frise(scenes: number[])}
  <!-- Chaque trait est une scène, à l’échelle de la durée : le rythme se compare d’une vignette à l’autre. -->
  <span class="flex h-8 gap-1" aria-hidden="true">
    {#each scenes as s, i (i)}<span class="h-full rounded-xs {s === 6 ? 'bg-link' : s === 10 ? 'bg-accent' : 'bg-spark'}" style:width="{(s / plusLong) * 100}%"></span>{/each}
  </span>
{/snippet}

<section class="grid gap-bloc" aria-labelledby="tDuree">
  <div class={sectionHead}>
    <h3 id="tDuree" class="text-lg font-semibold">Durée du film</h3>
    <p class="text-sm text-fg-muted">{longues ? `Avec ${moteur}, une scène peut enchaîner plusieurs plans : moins de vidéos, plus longues.` : `Avec ${moteur}, chaque scène est une vidéo de 6, 10 ou 15 s.`}</p>
    <p class="ml-auto flex items-center gap-3 text-xs text-fg-muted" aria-hidden="true">
      {#each [['bg-link', '6 s'], ['bg-accent', '10 s'], ['bg-spark', '15 s']] as [couleur, nom] (nom)}<span class="flex items-center gap-1"><span class="size-3 rounded-xs {couleur}"></span>{nom}</span>{/each}
    </p>
  </div>
  <div class="grid grid-flow-col auto-cols-fr gap-bloc" role="group" aria-label="Durée du film">
    {#each liste as f (f.id)}
      <Vignette titre={f.titre} detail={f.detail} choisi={choisi === f.id} conseil={estConseille(f) ? conseil?.duree?.pourquoi : undefined} {busy} onclick={() => prendre(f)}>
        {#snippet visuel()}<span class="grid h-16 content-center bg-sunk px-3">{@render frise(f.scenes)}</span>{/snippet}
        {#snippet extra()}<span class="text-sm">{f.id === 'longue' || f.id === 'auto' ? 'Environ ' : ''}{sceneCount(f.scenes.length)} · {insecable(f.repartition)}</span>{/snippet}
      </Vignette>
    {/each}
    <div class="{carteListe} grid content-start gap-2 {choisi === 'mesure' ? 'border-spark ring-2 ring-spark' : ''}">
      <label class={label}>Sur mesure, en secondes
        <input class={field} type="number" min="6" max="600" step="1" placeholder="6 à 600" disabled={!!busy} title={busy} bind:value={saisie} oninput={mesurer} />
      </label>
      <div aria-live="polite" class="grid gap-1 text-xs">
        {#if mesure}
          {#if saisie !== mesure.total}<p class="text-warning">Avec des scènes de 6, 10 ou 15 s, la durée la plus proche est de {mesure.total} s.</p>{/if}
          <p class="text-sm">{sceneCount(mesure.scenes.length)} · {insecable(mesure.repartition)}</p>
        {:else if saisie}<p class="text-warning">Indique un nombre entier de 6 à 600 secondes.</p>{/if}
      </div>
    </div>
  </div>
</section>

<section class="grid gap-bloc" aria-labelledby="tTon">
  <div class={sectionHead}><h3 id="tTon" class="text-lg font-semibold">Ton</h3><p class="text-sm text-fg-muted">Une même histoire, une robe volée, dite dans chaque ton. Tu peux en cocher plusieurs, ou aucun.</p></div>
  <div class="grid grid-cols-6 gap-bloc" role="group" aria-label="Ton de l’histoire">
    {#each tons as ton (ton.id)}
      {const Icone = $derived(icones[ton.id])}
      <Vignette titre={ton.label} choisi={options.includes(ton.id)} conseil={conseil?.tons.find((t) => t.id === ton.id)?.pourquoi} {busy} onclick={() => cocher(ton.id)}>
        {#snippet visuel()}
          <span class="grid h-40 content-center gap-2 bg-sunk px-3 text-sm"><Icone size={20} class="text-link" aria-hidden="true" />{ton.exemple}</span>
        {/snippet}
      </Vignette>
    {/each}
  </div>
</section>
