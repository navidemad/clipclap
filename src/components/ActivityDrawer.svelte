<script lang="ts">
import History from '@lucide/svelte/icons/history';
import X from '@lucide/svelte/icons/x';
import { slideDrawer } from '@/lib/drawer';
import { clock, type Entry } from '@/lib/feedback.svelte';
import { production } from '@/lib/production.svelte';
import BilanFilm from './BilanFilm.svelte';
import { dialogFocus } from './dialogFocus';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

let { entries, title, onread }: { entries: Entry[]; title: string; onread?: (entries: Entry[]) => void } = $props();
const titleId = $props.id();
const warnings = $derived(entries.filter((e) => e.error && !e.seen).length);
function readActivity() {
  drawer.showModal();
  void production.releverCouts();
  onread?.(entries);
}
let drawer: HTMLDialogElement;
</script>

<Button size="sm" variant="secondary" onclick={readActivity} aria-haspopup="dialog">
  <History size={15} aria-hidden="true" /><span class="@min-[1360px]:sr-only">Activité</span>
  {#if warnings}
    <span class="text-danger">· {warnings} <span class="sr-only">{warnings>1?'erreurs non lues':'erreur non lue'}</span></span>
  {/if}
</Button>
<dialog {@attach dialogFocus} aria-modal="true" bind:this={drawer} aria-labelledby={titleId} class="activity fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-full w-[420px] max-w-full border-l border-border-subtle bg-surface p-0 text-fg backdrop:bg-black/60"
  onpointerdown={(e)=>{if(e.isPrimary && e.target === drawer) drawer.close()}}>
  <div class="flex h-full flex-col">
    <div {@attach slideDrawer} class="grid cursor-grab touch-pan-y select-none gap-1 active:cursor-grabbing border-b border-border-subtle p-5">
      <div class="flex items-center justify-between">
        <h2 id={titleId} class="font-display text-lg font-bold">Activité du projet</h2>
        <Button size="sm" variant="ghost" aria-label="Fermer l’activité" onclick={()=>drawer.close()}><X size={18} aria-hidden="true" /></Button>
      </div>
      <p class="truncate text-sm text-fg-muted">{title}</p>
    </div>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="min-h-0 flex-1 overflow-y-auto" role="group" tabindex="0" aria-label="Suivi du projet">
    {#if production.pkg}{#key production.pkg.id}<BilanFilm/>{/key}{/if}
    <ol class="divide-y divide-border-subtle px-5 font-mono text-xs" aria-label="Activité récente">
      {#each entries as e, i (i)}
        <li class="flex gap-3 py-4">
          <span class="shrink-0 text-fg-muted tabular-nums">{clock(e.at)}</span>
          <div class="min-w-0 [overflow-wrap:anywhere] {e.error ? 'text-danger' : ''}">{#if e.error}<StatusBadge status="error" />{/if}<span class={{ 'ml-2': e.error }}>{e.text}</span></div>
        </li>
      {:else}
        <li class="grid justify-items-center gap-2 px-4 py-10 text-center font-sans text-sm text-fg-muted">
          <History size={28} aria-hidden="true" />
          <p class="font-semibold text-fg">Ton activité apparaîtra ici</p>
          <p>Retrouve les générations, les modifications et les problèmes signalés pour ce film.</p>
        </li>
      {/each}
    </ol>
    </div>
  </div>
</dialog>
