<script lang="ts">
import Ellipsis from '@lucide/svelte/icons/ellipsis';
import { type Snippet, tick } from 'svelte';

// `triggerId` : un panneau ouvert depuis le menu rend le focus au bouton « ⋯ » en se fermant.
let { label, triggerId, children }: { label: string; triggerId?: string; children: Snippet } = $props();
const id = $props.id();
let open = $state(false);
let trigger: HTMLButtonElement;
let panel: HTMLDivElement;
// Au premier plan du navigateur : ni le rail, ni la file de production, ni un cadre qui défile ne coupent le menu.
// `source` l’ancre au bouton, les classes du panneau choisissent le côté où il tient.
$effect(() => {
  if (!open) return;
  const menu = panel;
  menu.showPopover({ source: trigger });
  return () => menu.hidePopover();
});
function close() {
  open = false;
  trigger.focus({ preventScroll: true });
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

<svelte:window onclick={e=>{if(open && !trigger.contains(e.target as Node) && !panel.contains(e.target as Node)) open=false;}} />
<div>
  <button type="button" id={triggerId} bind:this={trigger} aria-label="Plus d’actions · {label}" aria-haspopup="menu" aria-controls={id} aria-expanded={open}
    class="grid size-8 cursor-pointer place-items-center rounded-control border border-border-strong hover:bg-card-hover"
    onkeydown={navigate} onclick={()=>open ? close() : move('Home')}>
    <Ellipsis size={18} aria-hidden="true" />
  </button>
  <div {id} bind:this={panel} popover="manual" role="menu" aria-label="Actions · {label}" tabindex="-1" hidden={!open}
    onkeydown={navigate} onclickcapture={e=>{if((e.target as Element).closest('[role=menuitem]'))close()}}
    class="floating-menu origin-top-right fixed inset-auto m-0 mt-1 [position-area:bottom_span-left] [position-try-fallbacks:flip-block,flip-inline,flip-block_flip-inline] [position-visibility:anchors-visible] grid w-70 gap-0.5 rounded-control border border-border-strong bg-card p-1 text-fg shadow-lg">
    {@render children()}
  </div>
</div>
