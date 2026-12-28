<script lang="ts">
import Flame from '@lucide/svelte/icons/flame';
import MapPin from '@lucide/svelte/icons/map-pin';
import MessageSquare from '@lucide/svelte/icons/message-square';
import Shuffle from '@lucide/svelte/icons/shuffle';
import SkipForward from '@lucide/svelte/icons/skip-forward';
import Smile from '@lucide/svelte/icons/smile';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { type Direction, tons } from '@/lib/adaptation';
import type { Conseil } from '@/lib/recommandation';
import Vignette from './Vignette.svelte';

// Le ton des dialogues et de la fin. Les tons se cumulent, le premier choix les retire tous.
let {
  options = $bindable<Direction[]>([]),
  libre,
  conseils = [],
  busy,
  onchange,
}: {
  options?: Direction[] /** Nom du choix sans ton */;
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
  suite: SkipForward,
};
const estTon = (id: Direction) => tons.some((t) => t.id === id);
function choisir(suite: Direction[]) {
  options = suite;
  onchange?.();
}
</script>

{#snippet exemple(Icone: typeof Flame, texte: string)}
  <span class="grid h-40 content-center gap-3 bg-sunk px-4"><Icone size={24} class="text-link" aria-hidden="true" />{texte}</span>
{/snippet}

<div class="grid grid-cols-4 gap-bloc" role="group" aria-label="Ton de l’histoire">
  <Vignette titre={libre} choisi={!options.some(estTon)} conseil={conseils.length ? undefined : 'Rien à régler : l’histoire garde son ton.'} {busy} onclick={() => choisir(options.filter((id) => !estTon(id)))}>
    {#snippet visuel()}{@render exemple(Sparkles, '« Ma robe a disparu ! Qui l’a prise ? »')}{/snippet}
  </Vignette>
  {#each tons as ton (ton.id)}
    <Vignette titre={ton.label} choisi={options.includes(ton.id)} conseil={conseils.find((t) => t.id === ton.id)?.pourquoi} {busy}
      onclick={() => choisir(options.includes(ton.id) ? options.filter((id) => id !== ton.id) : [...options, ton.id])}>
      {#snippet visuel()}{@render exemple(icones[ton.id] ?? Sparkles, ton.exemple)}{/snippet}
    </Vignette>
  {/each}
</div>
