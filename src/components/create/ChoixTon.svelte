<script lang="ts">
import BookCheck from '@lucide/svelte/icons/book-check';
import Flame from '@lucide/svelte/icons/flame';
import MapPin from '@lucide/svelte/icons/map-pin';
import MessageSquare from '@lucide/svelte/icons/message-square';
import Shuffle from '@lucide/svelte/icons/shuffle';
import SkipForward from '@lucide/svelte/icons/skip-forward';
import Smile from '@lucide/svelte/icons/smile';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { untrack } from 'svelte';
import { anciensTons, type Direction, estTon, tons } from '@/lib/adaptation';
import { saufSuspens } from '@/lib/creation';
import type { Conseil } from '@/lib/recommandation';
import { sectionHead } from '../ui';
import Vignette from './Vignette.svelte';

// Le ton, puis la fin. Les tons se cumulent, la première vignette les retire tous. La fin est un choix à part.
let {
  options = $bindable<Direction[]>([]),
  libre,
  conseils = [],
  conseilFin,
  idee = false,
  serie = false,
  busy,
  onchange,
}: {
  options?: Direction[];
  /** Nom du choix sans ton */
  libre: string;
  conseils?: Conseil['tons'];
  conseilFin?: Conseil['fin'];
  /** Le film part d’une idée, pas d’une vidéo. */
  idee?: boolean;
  /** Un épisode de série finit toujours sur une question : sa fin ne se choisit pas. */
  serie?: boolean;
  busy?: string;
  onchange?: () => void;
} = $props();
const icones: Partial<Record<Direction, typeof Flame>> = {
  france: MapPin,
  trash: MessageSquare,
  drama: Flame,
  humour: Smile,
  twist: Shuffle,
};
// Un ton retiré du choix reste proposé tant que l’écran est ouvert : un clic à côté se rattrape.
const avant = untrack(() => [...options]);
const anciens = $derived(anciensTons.filter((t) => avant.includes(t.id) || options.includes(t.id)));
const liste = $derived([...tons, ...anciens]);
const suivre = $derived(options.includes('suite'));
function choisir(suite: Direction[]) {
  options = suite;
  onchange?.();
}
const basculer = (id: Direction) => choisir(options.includes(id) ? options.filter((o) => o !== id) : [...options, id]);
const finir = (ouverte: boolean) => {
  if (ouverte !== suivre) basculer('suite');
};
</script>

{#snippet exemple(Icone: typeof Flame, texte: string)}
  <span class="grid h-40 content-center gap-3 bg-sunk px-4"><Icone size={24} class="text-link" aria-hidden="true" />{texte}</span>
{/snippet}
{#snippet scene(Icone: typeof Flame, texte: string)}
  <span class="grid w-1/2 shrink-0 content-center gap-3 bg-sunk p-4"><Icone size={24} class="text-link" aria-hidden="true" />{texte}</span>
{/snippet}

<div class="grid gap-sections">
  <section class="grid gap-bloc" aria-labelledby="tTons">
    <div class={sectionHead}><h3 id="tTons" class="text-lg font-semibold">Le ton</h3><p class="text-sm text-fg-muted">Coche un ou plusieurs tons : ils s’additionnent.</p></div>
    <div class="grid {anciens.length ? 'grid-cols-6' : 'grid-cols-5'} gap-bloc" role="group" aria-label="Ton de l’histoire">
      <Vignette titre={libre} detail="Aucun ton ajouté." choisi={!options.some(estTon)} conseil={conseils.length ? undefined : 'Rien à régler : l’histoire garde son ton.'} {busy} onclick={() => choisir(options.filter((id) => !estTon(id)))}>
        {#snippet visuel()}{@render exemple(Sparkles, '« Ma robe a disparu ! Qui l’a prise ? »')}{/snippet}
      </Vignette>
      {#each liste as ton (ton.id)}
        <Vignette cumul titre={ton.label} detail={'ancien' in ton ? 'Ton choix d’avant. L’histoire prévoit déjà un retournement.' : undefined} choisi={options.includes(ton.id)}
          conseil={conseils.find((t) => t.id === ton.id)?.pourquoi} {busy} onclick={() => basculer(ton.id)}>
          {#snippet visuel()}{@render exemple(icones[ton.id] ?? Sparkles, ton.exemple)}{/snippet}
        </Vignette>
      {/each}
    </div>
  </section>

  <section class="grid gap-bloc" aria-labelledby="tFin">
    <div class={sectionHead}><h3 id="tFin" class="text-lg font-semibold">La fin</h3>{#if !serie}<p class="text-sm text-fg-muted">Une seule des deux.</p>{/if}</div>
    {#if serie}
      <p>Cet épisode finira sur une question, pour donner envie de voir le suivant. Si c’est le dernier de la série, écris-le dans ton idée.</p>
    {:else}
      <div class="grid grid-cols-2 gap-bloc" role="group" aria-label="Fin de l’histoire">
        <Vignette enLigne titre="Histoire complète" detail="Le conflit se règle avant la dernière image. {saufSuspens(idee)}" choisi={!suivre} {busy} onclick={() => finir(false)}>
          {#snippet visuel()}{@render scene(BookCheck, '« Ma robe était dans ton sac. Maintenant, sors de chez moi. »')}{/snippet}
        </Vignette>
        <Vignette enLigne titre="À suivre" detail="Le conflit se règle, puis une question reste en suspens pour une partie 2." choisi={suivre} conseil={conseilFin} {busy} onclick={() => finir(true)}>
          {#snippet visuel()}{@render scene(SkipForward, '« On frappe. La robe est sur le palier, tachée de rouge… »')}{/snippet}
        </Vignette>
      </div>
    {/if}
  </section>
</div>
