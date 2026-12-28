<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Library from '@lucide/svelte/icons/library';
import Search from '@lucide/svelte/icons/search';
import ZoomIn from '@lucide/svelte/icons/zoom-in';
import { type CharacterStyle, families, rangerStyles, styles } from '@/lib/characterStyles';
import type { Conseil } from '@/lib/recommandation';
import { field, pastille, puce } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  ouverte = true,
  value,
  conseil,
  onpick,
  busy,
}: {
  /** Fermée, elle garde sa recherche et sa fiche reste ouvrable. */
  ouverte?: boolean;
  value?: string;
  /** Style conseillé pour cette histoire : il passe devant avec sa famille et dit pourquoi, sans être choisi. */
  conseil?: Conseil['personnage'];
  onpick: (id: string) => void;
  busy?: string;
} = $props();

const conseille = $derived(conseil?.styleId);
let query = $state('');
let family = $state('');
let preview = $state.raw<CharacterStyle>();
let dialog = $state<HTMLDialogElement>();
let grid: HTMLDivElement;
let cursor = $state<string>();
const sections = $derived(rangerStyles(query, family, conseille));
const results = $derived(sections.flatMap((s) => s.styles));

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

<section class="@container grid min-w-0 content-start gap-bloc" aria-label="Bibliothèque de personnages" hidden={!ouverte}>
  <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
    <h3 class="flex items-center gap-2 text-lg font-semibold"><Library size={21} class="text-accent" aria-hidden="true" />Bibliothèque de personnages</h3>
    <div class="flex flex-1 flex-wrap gap-controle" role="group" aria-label="Filtrer par famille">
      {#each [{ name: '', label: 'Tous' }, ...families] as group (group.name)}
        <button type="button" class="{puce} aria-pressed:text-accent-hover"
          aria-pressed={family === group.name} onclick={() => filter(group.name)}>
          {#if family === group.name}<Check size={14} aria-hidden="true" />{/if}{group.label}
        </button>
      {/each}
    </div>
    <label class="relative w-64">
      <Search size={16} aria-hidden="true" class="absolute top-1/2 left-3 -translate-y-1/2 text-fg-muted" />
      <input type="search" bind:value={query} oninput={() => { cursor = undefined; grid.scrollTop = 0; }} class="{field} pl-10 text-xs" aria-label="Rechercher un style" placeholder="Rechercher un style…" />
    </label>
  </div>
  <p class="sr-only" aria-live="polite">{results.length} style{results.length > 1 ? 's' : ''}{results.length < styles.length ? ` sur ${styles.length}` : ''}{results.length ? ' · Flèches pour parcourir, Entrée pour choisir' : ''}</p>
  <div bind:this={grid} class="-m-1 grid max-h-[max(360px,calc(100vh-530px))] content-start gap-bloc overflow-y-auto p-1 [scrollbar-width:thin]" role="group" aria-label="Styles de personnages">
    {#each sections as { nom, styles } (nom)}
      {const conseilIci = $derived(styles.find((s) => s.id === conseille))}
      <div class="grid grid-flow-row-dense grid-cols-4 gap-2 @min-[460px]:grid-cols-6 @min-[1040px]:grid-cols-10 @min-[1240px]:grid-cols-12">
        {#if nom || conseilIci}
          <div class="col-span-full flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
            {#if nom}<h4 class="font-semibold text-fg-muted">{nom}</h4>{/if}
            {#if conseilIci}<p class="text-link">Conseillé : {conseilIci.label}. {conseil?.pourquoi}</p>{/if}
          </div>
        {/if}
        {#each styles as style (style.id)}
          {const selected = $derived(value === style.id)}
          <div class="group/tile relative min-w-0 {style.portrait ? '' : 'col-span-2'}">
            <button type="button" tabindex={active===style?0:-1} onfocus={()=>cursor=style.id} onkeydown={navigate}
              class="flex size-full min-w-0 flex-col overflow-hidden rounded-control border border-border-strong bg-raised text-left hover:border-accent aria-pressed:border-spark aria-pressed:bg-accent-soft aria-pressed:ring-2 aria-pressed:ring-spark"
              aria-pressed={selected} title={busy || style.text} disabled={!!busy} onclick={() => onpick(style.id)}>
              <span class="relative block w-full"><img src={style.image} alt="" loading="lazy" class="h-32 w-full {style.portrait ? 'object-cover object-[50%_27%]' : 'object-contain'}" />
                {#if selected}<span class="absolute bottom-2 left-2 flex h-7 items-center gap-1 rounded-full bg-drama px-3 text-sm font-semibold text-on-accent" aria-hidden="true"><Check size={18} strokeWidth={4} />Choisi</span>{/if}
              </span>
              <span class="my-auto flex flex-wrap items-center gap-1 p-2 text-xs leading-tight font-semibold wrap-anywhere">{style.label}{#if style.id === conseille}<span class="{pastille} border border-link text-link">Conseillé</span>{/if}</span>
            </button>
            <button type="button" tabindex={active===style?0:-1} onfocus={()=>cursor=style.id} aria-label="Agrandir {style.label}" aria-haspopup="dialog" onclick={() => show(style)}
              class="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-sunk/85 text-fg opacity-0 group-focus-within/tile:opacity-100 group-hover/tile:opacity-100 hover:text-link">
              <ZoomIn size={17} aria-hidden="true" />
            </button>
          </div>
        {/each}
      </div>
    {:else}
      <div class="grid justify-items-center gap-3 py-12">
        <p>Aucun style trouvé.</p>
        <Button onclick={() => { query = ''; filter(''); }}>Voir les {styles.length} styles</Button>
      </div>
    {/each}
  </div>
</section>

<Dialog heading="{preview?.label} · {preview?.group}" width="image" bind:element={dialog} aria-label={preview?.label}>
  <div class="grid gap-4">
    {#if preview}
      {const current = $derived(preview)}
      <img src={current.image} alt="Exemple de {current.label}" class="mx-auto h-[66vh] max-w-[calc(90vw-var(--spacing-sections)*2)] rounded-control object-contain" />
      <p class="text-sm">{current.prompt}</p>
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs text-fg-muted">Seule la description du style sera envoyée.</span>
        {#if current.id === value}
          <Button onclick={() => dialog?.close()}>Retour à la bibliothèque</Button>
        {:else}
          <Button variant="primary" disabled={!!busy} title={busy} onclick={() => { onpick(current.id); dialog?.close(); }}>Choisir ce style</Button>
        {/if}
      </div>
    {/if}
  </div>
</Dialog>
