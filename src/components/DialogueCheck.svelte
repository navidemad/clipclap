<script lang="ts">
import { onDestroy } from 'svelte';
import type { Controle } from '@/lib/controles';
import { dialogueCheck } from '@/lib/dialogueCheck';
import type { Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import DialogueEditor from './DialogueEditor.svelte';
import LigneControle from './LigneControle.svelte';
import Button from './ui/Button.svelte';

let {
  scenes,
  pending = false,
  demo = false,
  showRhythm = true,
  controle,
}: {
  /** Au montage : l’état du calage, affiché en une ligne de « À vérifier ». */
  controle?: Controle;
  showRhythm?: boolean;
  demo?: boolean;
  scenes: Pick<Scene, 'vid' | 'dur' | 'n'>[];
  pending?: boolean;
} = $props();
const hint = $props.id();

import { confirmation, saveSettings, settings } from '@/lib/settings.svelte';

let example = $state(false);
const film = $derived(demo ? undefined : production.pkg?.id);
const pauses = $derived(film ? settings.pausedFilms.includes(film) : example);
function rhythm(value: boolean) {
  if (!film) {
    example = value;
    return;
  }
  if (value === pauses) return;
  settings.pausedFilms = value ? [...settings.pausedFilms, film] : settings.pausedFilms.filter((id) => id !== film);
  void saveSettings('Rythme');
}
const rows = $derived(
  scenes
    .map(dialogueCheck)
    .map((row) => (pauses ? { ...row, issues: row.issues.filter((issue) => !issue.startsWith('Pause possible')) } : row)),
);
const warnings = $derived(rows.filter((r) => r.issues.length).length);
let controller = $state<AbortController>();
let message = $state('');
let revision = $state(0);
const summary = $derived(controller || revision === production.manualTiming ? message : '');
onDestroy(() => controller?.abort());
async function align() {
  controller = new AbortController();
  try {
    message = (await production.alignFilm(controller.signal, (text) => (message = text))) ?? 'Termine l’opération en cours puis réessaie.';
    revision = production.manualTiming;
  } finally {
    controller = undefined;
  }
}
</script>
{#if showRhythm}
<details class="rounded-control bg-input p-3 text-sm">
  <summary class="cursor-pointer font-semibold">Rythme des dialogues · {pauses?'Pauses voulues':'Dialogue rapide'} · <span class="text-fg-muted">{warnings ? warnings+(warnings===1?' scène':' scènes')+' hors du rythme conseillé' : '✓ Aucun écart détecté'}</span></summary>
  <div class="mt-2 flex gap-2">
    <Button size="sm" aria-pressed={!pauses} onclick={()=>rhythm(false)}>Dialogue rapide</Button>
    <Button size="sm" aria-pressed={pauses} onclick={()=>rhythm(true)}>Pauses voulues</Button>
  </div>
  <p class="mt-2 text-xs text-fg-muted">{pauses?'Les silences sont acceptés. Les répliques trop longues restent signalées.':'Repères pour un dialogue rapide. Tu peux corriger chaque réplique avant de demander sa vidéo.'}</p>
  {#if confirmation.failed==='Rythme'}<p role="alert">Rythme non enregistré. <Button size="sm" onclick={()=>saveSettings('Rythme')}>Réessayer</Button></p>{/if}
  {#each rows as row (row.n)}
    <div class="mt-3 flex gap-bloc">
      <strong class="w-36 shrink-0">Scène {row.n} · {row.dur} s<br/>{row.silent ? 'Sans parole' : row.count+' mots'}</strong>
      <div class="min-w-0 [overflow-wrap:anywhere]">
        {#each row.issues as issue (issue)}<p class="text-warning">{issue}</p>{/each}
        <p class="text-fg-muted">{row.lines.join(' / ')}</p>
        {#if row.lines.length}
          <DialogueEditor scene={scenes.find(s=>s.n===row.n)!} {demo}/>
        {/if}
      </div>
    </div>
  {/each}
</details>
{/if}

{#if controle}
  <LigneControle {controle}>
    {#snippet detail()}{#if controller || summary}<p role="status">{summary}</p>{:else if pending}<p>{production.running ? 'Attends la fin de la production.' : controle.ton === 'ok' ? 'Recale-les si un mot tombe à côté de la voix.' : 'Synchronise le texte avec les voix des scènes reçues.'}</p>{/if}{/snippet}
    {#snippet action(description)}
      {#if controller}<Button size="sm" onclick={()=>controller?.abort()}>Arrêter l’écoute</Button>
      {:else if pending}<Button size="sm" aria-describedby={description} disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={align}>Caler les sous-titres du film</Button>{/if}
    {/snippet}
  </LigneControle>
{:else if pending||controller||summary}
  <div class="flex flex-wrap items-center gap-3 text-xs text-fg-muted">
    {#if controller}
      <Button size="sm" onclick={()=>controller?.abort()}>Arrêter l’écoute</Button>
    {:else if pending}
      <Button size="sm" aria-describedby={hint} disabled={production.running} title={production.running?'Attends la fin de la production.':undefined} onclick={align}>Caler les sous-titres du film</Button>
      <p id={hint} class="min-w-36 flex-1">{production.running ? 'Attends la fin de la production.' : 'Synchronise le texte avec les voix des scènes reçues.'}</p>
    {/if}
    <span role="status" class={summary?'w-full':'sr-only'}>{summary}</span>
  </div>
{/if}
