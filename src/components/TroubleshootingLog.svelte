<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleX from '@lucide/svelte/icons/circle-x';
import Copy from '@lucide/svelte/icons/copy';
import History from '@lucide/svelte/icons/history';
import ScrollText from '@lucide/svelte/icons/scroll-text';
import Trash2 from '@lucide/svelte/icons/trash-2';
import type { Entry } from '@/lib/feedback.svelte';
import { clock, filterLogs, formatLogs, type LogFilter } from '@/lib/logs/filterLogs';
import { card, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';

let {
  entries,
  onclear,
  filter = $bindable('all'),
}: {
  entries: Entry[];
  onclear: (entries: Entry[]) => Promise<void>;
  filter?: LogFilter;
} = $props();

const errors = $derived(filterLogs(entries, 'errors'));
const visible = $derived(filter === 'all' ? entries : errors);
const empty = $derived(filter === 'all' ? 'Aucune action enregistrée.' : 'Aucune erreur enregistrée.');
let failure = $state('');
let clearing = $state(false);
let copied = $state(false);
let timer: ReturnType<typeof setTimeout>;
$effect(() => () => clearTimeout(timer));

function select(next: LogFilter) {
  filter = next;
  failure = '';
  copied = false;
}

async function copy() {
  failure = '';
  copied = false;
  try {
    await navigator.clipboard.writeText(formatLogs(visible));
    copied = true;
    clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 2000);
  } catch {
    failure = 'Copie refusée. Sélectionne les lignes du journal et copie-les manuellement.';
  }
}

async function clear() {
  const scope = filter === 'all' ? 'tout le journal' : 'les erreurs affichées';
  if (!window.confirm(`Effacer ${scope} ? Ces lignes disparaîtront aussi de l’activité des films.`)) return;
  clearing = true;
  failure = '';
  copied = false;
  try {
    await onclear(visible);
  } catch {
    failure = 'Journal non effacé. Vérifie l’espace libre puis réessaie.';
  } finally {
    clearing = false;
  }
}
</script>

<section class="{card} grid min-w-0 gap-bloc" aria-labelledby="tLog">
  <header class="flex flex-wrap items-center gap-3">
    <h2 id="tLog" class="flex items-center gap-2 mr-auto text-lg font-semibold"><ScrollText size={20} class="shrink-0 text-link" aria-hidden="true" />Journal</h2>
    <div role="group" aria-label="Filtrer le journal" class={segmentGroup}>
      <button type="button" class={segment} aria-pressed={filter === 'all'} onclick={() => select('all')}>Tous</button>
      <button type="button" class={segment} aria-pressed={filter === 'errors'} onclick={() => select('errors')}>
        Erreurs <span class="tabular-nums {errors.length ? 'text-danger' : ''}">({errors.length})</span>
      </button>
    </div>
    <Button size="sm" disabled={!visible.length} title={visible.length ? 'Copier les lignes affichées' : empty} onclick={copy}>
      <Copy size={14} aria-hidden="true" /><span aria-live="polite">{copied ? 'Copié' : 'Copier'}</span>
    </Button>
    <Button size="sm" variant="danger-ghost" loading={clearing} disabled={!visible.length}
      title={visible.length ? 'Effacer les lignes affichées' : empty} onclick={clear}>
      {#if !clearing}<Trash2 size={14} aria-hidden="true" />{/if}Effacer
    </Button>
  </header>
  {#if failure}<p role="alert" class="text-sm text-danger">{failure}</p>{/if}
  <!-- Le focus permet de parcourir les longues listes au clavier. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <ol class="grid max-h-[480px] min-w-0 gap-1 overflow-auto font-mono text-xs leading-relaxed" tabindex="0" aria-label="Journal des actions, les plus récentes en premier">
    {#each visible as entry (entry)}
      <li class="flex items-start gap-3 rounded-r border-l-2 px-3 py-1 {entry.error ? 'border-danger bg-danger/8 text-danger-fg' : 'border-transparent'}">
        <span class="shrink-0 text-fg-subtle tabular-nums">{clock(entry.at)}</span>
        {#if entry.error}
          <CircleX size={14} class="mt-1 shrink-0 text-danger" aria-hidden="true" />
          <span class="sr-only">Échec</span>
        {/if}
        <span class="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.text}</span>
      </li>
    {:else}
      <li class="flex items-center gap-3 py-4 font-sans text-sm text-fg-muted">
        {#if filter === 'errors'}<CircleCheck size={22} class="text-success" aria-hidden="true" />{:else}<History size={22} aria-hidden="true" />{/if}
        <div>
          <p class="font-semibold text-fg">{empty}</p>
          {#if filter === 'all'}
            <p>Les actions de ClipClap et les problèmes rencontrés apparaîtront ici.</p>
          {:else if entries.length}
            <p>Choisis « Tous » pour revoir les autres actions.</p>
          {/if}
        </div>
      </li>
    {/each}
  </ol>
</section>
