<script lang="ts">
import BookCheck from '@lucide/svelte/icons/book-check';
import Flag from '@lucide/svelte/icons/flag';
import Flame from '@lucide/svelte/icons/flame';
import MapPin from '@lucide/svelte/icons/map-pin';
import MessageSquare from '@lucide/svelte/icons/message-square';
import Shuffle from '@lucide/svelte/icons/shuffle';
import SkipForward from '@lucide/svelte/icons/skip-forward';
import Smile from '@lucide/svelte/icons/smile';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { untrack } from 'svelte';
import { anciensTons, type Direction, estTon, tons } from '@/lib/adaptation';
import type { Conseil } from '@/lib/recommandation';
import { card, sectionHead } from '../ui';
import Vignette from './Vignette.svelte';

// Le ton, puis la fin. Les tons se cumulent, la première vignette les retire tous.
// La fin ne se choisit pas : chaque film est un épisode, dont l’IA invente la question en suspens. Seul le dernier se coche.
let {
  options = $bindable<Direction[]>([]),
  libre,
  conseils = [],
  busy,
  onchange,
}: {
  options?: Direction[];
  /** Nom du choix sans ton */
  libre: string;
  conseils?: Conseil['tons'];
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
const dernier = $derived(options.includes('finale'));
function choisir(suite: Direction[]) {
  options = suite;
  onchange?.();
}
const basculer = (id: Direction) => choisir(options.includes(id) ? options.filter((o) => o !== id) : [...options, id]);
</script>

{#snippet exemple(Icone: typeof Flame, texte: string)}
  <span class="grid h-40 content-center gap-3 bg-sunk px-4"><Icone size={24} class="text-link" aria-hidden="true" />{texte}</span>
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
    <div class={sectionHead}><h3 id="tFin" class="text-lg font-semibold">La fin</h3><p class="text-sm text-fg-muted">L’IA s’en occupe. Tu la liras dans sa proposition, et tu pourras la changer.</p></div>
    <div class="grid grid-cols-2 gap-bloc">
      {const Icone = $derived(dernier ? BookCheck : SkipForward)}
      <div class="{card} flex items-center gap-4" aria-live="polite">
        <Icone size={24} class="shrink-0 text-link" aria-hidden="true" />
        <div class="grid gap-1">
          <p class="font-semibold">{dernier ? 'L’histoire se termine vraiment' : 'Ton film est un épisode, à suivre'}</p>
          <p class="text-sm">{dernier ? 'L’IA règle tous les conflits avant la dernière image.' : 'L’IA règle le conflit, puis pose une question qui donne envie de voir l’épisode suivant.'}</p>
          <p class="text-sm text-fg-muted">{dernier ? '« Ma robe était dans ton sac. Maintenant, sors de chez moi. »' : '« On frappe. La robe est sur le palier, tachée de rouge… »'}</p>
        </div>
      </div>
      <Vignette enLigne cumul titre="C’est le dernier épisode" detail="À cocher seulement pour finir la série, ou pour un film sans suite." choisi={dernier} {busy} onclick={() => basculer('finale')}>
        {#snippet visuel()}<span class="grid w-24 shrink-0 place-items-center bg-sunk text-link"><Flag size={24} aria-hidden="true" /></span>{/snippet}
      </Vignette>
    </div>
  </section>
</div>
