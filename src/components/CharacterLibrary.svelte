<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Library from '@lucide/svelte/icons/library';
import PencilLine from '@lucide/svelte/icons/pencil-line';
import Search from '@lucide/svelte/icons/search';
import X from '@lucide/svelte/icons/x';
import ZoomIn from '@lucide/svelte/icons/zoom-in';
import { type CharacterStyle, families, matchingStyles, styles } from '@/lib/characterStyles';
import { field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  value,
  onpick,
  ondescribe,
  busy,
}: {
  value?: string;
  onpick: (id: string) => void;
  ondescribe: () => void;
  busy?: string;
} = $props();

let query = $state('');
let family = $state('');
let preview = $state.raw<CharacterStyle>();
let dialog = $state<HTMLDialogElement>();
let grid: HTMLDivElement;
let cursor = $state<string>();
const results = $derived(matchingStyles(query, family));
const boardsOnly = $derived(results.every((style) => !style.portrait));

// Les flèches déplacent le focus sans remplacer le style utilisé par le brouillon.
const active = $derived(results.find((style) => style.id === (cursor ?? value)) ?? results[0]);
function navigate(event: KeyboardEvent) {
  if (event.altKey || event.metaKey || event.ctrlKey) return;
  const buttons = Array.from(grid.querySelectorAll<HTMLButtonElement>('button[aria-pressed]'));
  const current = buttons.indexOf(event.currentTarget as HTMLButtonElement);
  let next = current;
  switch (event.key) {
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = buttons.length - 1;
      break;
    case 'ArrowRight':
      next++;
      break;
    case 'ArrowLeft':
      next--;
      break;
    case 'ArrowUp':
    case 'ArrowDown': {
      const box = buttons[current].getBoundingClientRect();
      const direction = event.key === 'ArrowUp' ? -1 : 1;
      let distance = Infinity;
      for (const [i, button] of buttons.entries()) {
        const rect = button.getBoundingClientRect();
        const dy = (rect.top - box.top) * direction;
        if (dy <= 1) continue;
        const dx = Math.abs(rect.left + rect.width / 2 - box.left - box.width / 2);
        const score = dy * grid.clientWidth + dx;
        if (score < distance) {
          distance = score;
          next = i;
        }
      }
      break;
    }
    default:
      return;
  }
  event.preventDefault();
  buttons[next]?.focus();
}

export function show(style: CharacterStyle) {
  cursor = style.id;
  preview = style;
  dialog?.showModal();
  if (dialog) dialog.scrollTop = 0;
}
function filter(name: string) {
  cursor = undefined;
  family = name;
  grid.scrollTop = 0;
}
</script>

<section class="@container grid min-w-0 content-start gap-3" aria-label="Bibliothèque de personnages">
  <div class="flex flex-wrap items-center justify-between gap-2">
    <h3 class="flex items-center gap-2 text-lg font-semibold"><Library size={21} class="text-accent" aria-hidden="true" />Bibliothèque de personnages</h3>
    <label class="relative min-w-44 flex-1 max-w-64">
      <Search size={16} aria-hidden="true" class="absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted" />
      <input type="search" bind:value={query} oninput={() => {cursor=undefined;grid.scrollTop = 0}} class="{field} pl-9 text-xs" aria-label="Rechercher un style" placeholder="Rechercher un style…" />
    </label>
  </div>
  <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par famille">
    {#each [{name: '', label: 'Tous'}, ...families] as group (group.name)}
      <button type="button" class="flex min-h-8 items-center gap-1 rounded-full border border-border-strong bg-input px-2 text-xs font-medium hover:border-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-hover"
        aria-pressed={family === group.name} onclick={() => filter(group.name)}>
        {#if family === group.name}<Check size={14} aria-hidden="true" />{/if}{group.label}
      </button>
    {/each}
  </div>
  <div class="flex flex-wrap items-center justify-between gap-2 border-t border-border-strong pt-3 text-xs">
    <p class="text-fg-muted" aria-live="polite">{results.length} style{results.length > 1 ? 's' : ''}{results.length < styles.length ? ` sur ${styles.length}` : ''}{results.length ? ' · Flèches pour parcourir, Entrée pour choisir' : ''}</p>
    <button type="button" class="flex items-center gap-1.5 font-semibold text-link hover:underline disabled:text-fg-muted" aria-haspopup="dialog" disabled={!!busy} title={busy} onclick={ondescribe}>
      <PencilLine size={16} aria-hidden="true" />Décrire mon personnage
    </button>
  </div>
  <div bind:this={grid} class="-m-1 grid h-[clamp(480px,61vh,660px)] grid-flow-row-dense content-start gap-2.5 overflow-y-auto p-1 [scrollbar-width:thin]
    {boardsOnly ? 'grid-cols-4' : 'grid-cols-4 @min-[610px]:grid-cols-6'}" role="group" aria-label="Styles de personnages">
    {#each results as style (style.id)}
      {@const selected = value === style.id}
      <div class="group/tile relative min-w-0 {style.portrait ? '' : 'col-span-2'}">
        <button type="button" tabindex={active===style?0:-1} onfocus={()=>cursor=style.id} onkeydown={navigate}
          class="flex size-full min-w-0 flex-col overflow-hidden rounded-control border border-border-strong bg-raised text-left hover:border-accent aria-pressed:border-magenta aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-magenta"
          aria-pressed={selected} title={busy || style.text} disabled={!!busy} onclick={() => onpick(style.id)}>
          <img src={style.image} alt="" loading="lazy" class="w-full {boardsOnly ? 'h-[27cqw]' : 'h-[26cqw] @min-[610px]:h-[19cqw]'} {style.portrait ? 'object-cover object-[50%_27%]' : 'object-contain'}" />
          <span class="my-auto p-2 text-xs leading-tight font-semibold wrap-anywhere">{style.name}</span>
          {#if selected}
            <span class="absolute top-1.5 left-1.5 grid size-6 place-items-center rounded-full bg-drama text-on-accent"><Check size={16} strokeWidth={3} aria-hidden="true" /></span>
          {/if}
        </button>
        <button type="button" tabindex={active===style?0:-1} onfocus={()=>cursor=style.id} aria-label="Agrandir {style.name}" aria-haspopup="dialog" onclick={() => show(style)}
          class="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-sunk/85 text-fg opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 hover:text-link">
          <ZoomIn size={17} aria-hidden="true" />
        </button>
      </div>
    {:else}
      <div class="col-span-full grid justify-items-center gap-3 py-12">
        <p>Aucun style trouvé.</p>
        <Button onclick={() => { query = ''; filter(''); }}>Voir les {styles.length} styles</Button>
      </div>
    {/each}
  </div>
</section>

<Dialog width="gallery" bind:element={dialog} aria-label={preview?.name} onclick={(e) => { if (e.target === dialog) dialog?.close(); }}>
  <div class="grid gap-4">
    <header class="flex items-center justify-between gap-2">
      <h2 class="font-display text-lg font-bold">{preview?.name} · {preview?.group}</h2>
      <Button size="sm" variant="ghost" aria-label="Fermer" onclick={() => dialog?.close()}><X size={18} aria-hidden="true" /></Button>
    </header>
    {#if preview}
      {@const current = preview}
      <img src={current.image} alt="Exemple de {current.name}" class="mx-auto max-h-[50vh] max-w-full rounded-control object-contain" />
      <p class="text-sm">{current.prompt}</p>
      <footer class="flex items-center justify-between gap-3">
        <span class="text-xs text-fg-muted">Seule la description du style sera envoyée.</span>
        {#if current.id === value}
          <Button onclick={() => dialog?.close()}>Retour à la bibliothèque</Button>
        {:else}
          <Button variant="primary" disabled={!!busy} title={busy} onclick={() => { onpick(current.id); dialog?.close(); }}>Choisir ce style</Button>
        {/if}
      </footer>
    {/if}
  </div>
</Dialog>
