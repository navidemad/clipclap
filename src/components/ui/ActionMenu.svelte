<script lang="ts">
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import { type Snippet, tick } from 'svelte';
import Button from './Button.svelte';

// `triggerId` : un panneau ouvert depuis le menu rend le focus au bouton « ⋯ » en se fermant.
// `bouton` : le déclencheur dit son action en toutes lettres (« Arrêter… ») au lieu de « ⋯ ».
let { label, triggerId, bouton, children }: { label: string; triggerId?: string; bouton?: Snippet; children: Snippet } = $props();
const id = $props.id();
let open = $state(false);
let racine: HTMLDivElement;
let panel: HTMLDivElement;
// Au premier plan du navigateur : ni le rail, ni la file de production, ni un cadre qui défile ne coupent le menu.
// `source` l’ancre au bouton, les classes du panneau choisissent le côté où il tient.
$effect(() => {
  if (!open) return;
  const menu = panel;
  menu.showPopover({ source: declencheur() });
  return () => menu.hidePopover();
});
const declencheur = () => racine.firstElementChild as HTMLButtonElement;
function close() {
  open = false;
  declencheur().focus({ preventScroll: true });
}
async function move(key: string) {
  open = true;
  await tick();
  if (!open || !panel) return;
  const items = [...panel.querySelectorAll<HTMLButtonElement>('[role=menuitem]:enabled')];
  const current = items.findIndex((item) => item === document.activeElement);
  const next = key === 'Home' ? 0 : key === 'End' ? -1 : key === 'ArrowUp' ? Math.max(current, 0) - 1 : (current + 1) % items.length;
  items.at(next)?.focus();
}
function navigate(e: KeyboardEvent) {
  if (e.key === 'Escape' && open) {
    e.preventDefault();
    e.stopPropagation();
    close();
  } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
    e.preventDefault();
    move(e.key);
  } else if (open && e.key === 'Tab') close();
}
</script>

<svelte:window onclick={e=>{if(open && !declencheur().contains(e.target as Node) && !panel.contains(e.target as Node)) open=false;}} />
<div bind:this={racine}>
  {#if bouton}
    <Button size="sm" id={triggerId} aria-haspopup="menu" aria-controls={id} aria-expanded={open} onkeydown={navigate} onclick={() => (open ? close() : move('Home'))}>{@render bouton()}</Button>
  {:else}
  <button type="button" id={triggerId} aria-label="Plus d’actions · {label}" aria-haspopup="menu" aria-controls={id} aria-expanded={open}
    class="grid size-8 cursor-pointer place-items-center rounded-control border border-border-strong hover:bg-card-hover"
    onkeydown={navigate} onclick={()=>open ? close() : move('Home')}>
    <Ellipsis size={18} aria-hidden="true" />
  </button>
  {/if}
  <div {id} bind:this={panel} popover="manual" role="menu" aria-label="Actions · {label}" tabindex="-1" hidden={!open}
    onkeydown={navigate} onclickcapture={e=>{if((e.target as Element).closest('[role=menuitem]'))close()}}
    class="floating-menu origin-top-right fixed inset-auto m-0 mt-1 [position-area:bottom_span-left] [position-try-fallbacks:flip-block,flip-inline,flip-block_flip-inline] [position-visibility:anchors-visible] grid w-70 gap-1 rounded-control border border-border-strong bg-card p-1 text-fg shadow-lg">
    {@render children()}
  </div>
</div>
