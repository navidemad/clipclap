<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import Plus from '@lucide/svelte/icons/plus';
import RadarIcon from '@lucide/svelte/icons/radar';
import Settings from '@lucide/svelte/icons/settings';
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { type Project, production, projects } from '@/lib/production.svelte';
import { foldDone, groupProjects, matchesProject, projectStage } from '@/lib/refs';
import { writerName } from '@/lib/settings.svelte';
import Accounts from './Accounts.svelte';
import Brand from './Brand.svelte';
import EmptyProjects from './EmptyProjects.svelte';
import ProjectRow from './ProjectRow.svelte';
import { tooltip } from './tooltip';
import { dialogActions, field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

export type View = 'create' | 'prod' | 'radar' | 'settings' | 'help';
// Le dépannage ferme la rangée, dans le coin : c'est là qu'on le cherche quand quelque chose bloque.
const pages = [
  ['settings', 'Réglages', Settings],
  ['help', 'Dépannage et journal', LifeBuoy],
] as const;
let {
  view,
  current,
  title,
  onremove,
  onnew,
  onopen,
  onnav,
}: {
  view: View;
  current: string;
  title: string;
  onremove: (key: string) => Promise<boolean>;
  onnew: () => void;
  onopen: (key: string) => void;
  onnav: (v: View) => void;
} = $props();

const numbers = $derived.by(() => {
  const counts = new Map<string, number>();
  const result = new Map<string, number>();
  for (const p of projects.list) counts.set(p.title, (counts.get(p.title) ?? 0) + 1);
  for (const p of projects.list) {
    const n = counts.get(p.title) ?? 0;
    if (n > 1) result.set(p.key, n);
    counts.set(p.title, n - 1);
  }
  return result;
});
const writingStatus = $derived(draft.live ? `${writerName(draft.live.writer)} ${draft.live.text ? 'écrit' : 'prépare'}…` : '');
const draftProgress = $derived(draft.asr ? 'Transcription…' : writingStatus);
const activeStatus = $derived(production.currentStatus());
// L'état affiché de chaque projet : le travail du moteur d'abord, puis le film chargé ou le brouillon en cours.
const rows = $derived(
  projects.list.map((p) => {
    const loaded = p.key === `pkg:${production.pkg?.id}`;
    const live = loaded ? activeStatus : draftProgress && p.key === `draft:${draft.d.id}` ? draftProgress : p.status;
    return { p, loaded, status: production.statutTravail(p.key) ?? live };
  }),
);
// La recherche n'apparaît que lorsque la liste ne tient plus d'un regard.
const searchable = $derived(projects.list.length >= 8);
let panel: HTMLElement;
const panelId = $props.id();
function place(trigger: HTMLButtonElement) {
  const box = trigger.getBoundingClientRect();
  panel.style.left = box.left + 'px';
  panel.style.top = box.bottom + 8 + 'px';
  query = '';
}
function select(key: string) {
  panel.hidePopover();
  onopen(key);
}
let query = $state('');
const q = $derived(searchable ? query.trim() : '');
const groups = $derived(
  groupProjects(
    rows.filter((r) => matchesProject(r.p.title, q)),
    (r) => projectStage(r.status).group,
  ),
);
let allDone = $state(false);
let dialog = $state<HTMLDialogElement>();
let target = $state<Project>();
let name = $state('');
let deleting = $state(false);
let saving = $state(false);
let error = $state('');

async function edit(project: Project, action: 'rename' | 'delete' | 'variant' | 'episode') {
  panel.hidePopover();
  if (action === 'episode') {
    if (await draft.nextEpisode(project)) onnav('create');
    return;
  }
  if (action === 'variant') {
    if (!production.running && (await draft.variant(project))) onnav('create');
    return;
  }
  target = project;
  deleting = action === 'delete';
  const number = numbers.get(project.key);
  name = deleting && number ? `${project.title} · ${number}` : project.title;
  error = '';
  await tick();
  document.getElementById(panelId + '-trigger')?.focus();
  dialog?.showModal();
  dialog?.querySelector('input')?.select();
}
async function submit(e: SubmitEvent) {
  e.preventDefault();
  if (!target || saving) return;
  saving = true;
  try {
    const ok = deleting ? await onremove(target.key) : await production.renameProject(target.key, name);
    if (ok) dialog?.close();
    else error = 'Modification impossible. Vérifie le journal et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<div class="flex min-w-0 flex-1 items-center gap-3">
    <Brand size={30} compact />
    <Button size="sm" id={panelId+"-trigger"} popovertarget={panelId} onclick={e=>place(e.currentTarget)}>
      Projets <ChevronDown size={16} aria-hidden="true"/>
    </Button>
    <h1 {title} tabindex="-1" class="min-w-24 truncate text-base font-semibold text-fg">{title}</h1>
    <div use:tooltip={draft.busy ? 'Attends la fin de la tâche en cours.' : 'Nouveau projet ou import d’un scénario'}>
      <Button size="sm" variant="halo" aria-label="Nouveau projet" disabled={draft.busy} onclick={onnew}>
        <Plus size={20} strokeWidth={2.4} aria-hidden="true" />
      </Button>
    </div>
    <Button size="sm" align="start" aria-current={view === 'radar' ? 'page' : undefined} onclick={() => onnav('radar')}>
      <RadarIcon size={18} aria-hidden="true" /><span class="@min-[1360px]:sr-only">Radar TikTok</span>
    </Button>
  </div>
  <nav id={panelId} bind:this={panel} popover="auto" aria-label="Projets" class="floating-menu fixed inset-auto m-0 max-h-[calc(100dvh-5rem)] w-96 overflow-y-auto rounded-card border border-border-strong bg-raised p-3 text-fg shadow-lg">
    <div class="grid gap-1">
    {#if searchable}
      <input type="search" class="{field} shrink-0" placeholder="Chercher un projet" aria-label="Chercher un projet" bind:value={query} />
    {/if}
    {#each groups as g (g.id)}
      {@const shown = g.id === 'done' ? foldDone(g.rows, allDone || !!q, (r) => r.p.key === current) : g.rows}
      <p class="mt-2 mb-1 flex items-baseline justify-between px-2 text-xs font-semibold text-fg-muted first:mt-0">
        {g.label}<span class="font-normal tabular-nums">{g.rows.length}</span>
      </p>
      {#each shown as { p, loaded, status } (p.key)}
        <ProjectRow project={p} number={numbers.get(p.key)} active={p.key === current} {status}
          preview={loaded ? (production.ready.mini ? production.urls.mini : null) : undefined}
          busy={draft.busy || !!production.statutTravail(p.key) || (loaded && production.running)} onopen={() => select(p.key)} onaction={(action) => edit(p,action)} />
      {/each}
      {#if g.id === 'done' && !q && (g.rows.length > shown.length || (allDone && g.rows.length > 3))}
        <Button variant="ghost" size="sm" align="start" onclick={() => (allDone = !allDone)}>
          {allDone ? 'Réduire' : g.rows.length - shown.length === 1 ? 'Voir l’autre film terminé' : `Voir les ${g.rows.length - shown.length} autres`}
        </Button>
      {/if}
    {:else}
      {#if q}
        <p class="px-2 text-xs text-fg-muted">Aucun projet ne correspond à « {q} ». Vérifie l’orthographe ou efface la recherche.</p>
      {:else}
        <EmptyProjects />
      {/if}
    {/each}
    </div>
  </nav>
  <div class="order-last flex shrink-0 items-center gap-1">
    <Accounts onaccount={async (site) => {
      onnav('help');
      await tick();
      const row = document.getElementById('guide-' + (site === 'gpt' ? 'codex' : site));
      row?.focus();
    }} conn={production.conn} oncheck={() => production.checkConnections()} />
    {#each pages as [v, name, Icon] (v)}
      <div use:tooltip={name}>
        <Button variant="ghost" size="sm" aria-label={name} aria-current={view === v ? 'page' : undefined} onclick={() => onnav(v)}>
          <Icon size={18} aria-hidden="true" />
        </Button>
      </div>
    {/each}
  </div>

<Dialog heading={deleting ? 'Supprimer ce projet ?' : 'Renommer le projet'} locked={saving?"Enregistrement en cours":undefined} width="compact" bind:element={dialog} aria-labelledby="projectEdit" oncancel={(e)=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4" onsubmit={submit}>
    {#if deleting}
      <p class="[overflow-wrap:anywhere]">« {name} » et ses médias seront définitivement supprimés du studio. Les fichiers téléchargés resteront sur ton ordinateur.</p>
    {:else}
      <label class="grid gap-2">Nom du projet<input class={field} required bind:value={name} /></label>
      <p class="text-xs text-fg-muted">Seul le nom dans le studio change. Le dossier des fichiers garde son nom.</p>
    {/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} onclick={() => dialog?.close()}>Annuler</Button>
      <Button type="submit" variant={deleting ? 'danger-ghost' : 'primary'} loading={saving}
        disabled={!deleting && !name.trim()} title={!name.trim() ? 'Indique un nom' : undefined}>{deleting ? 'Supprimer' : 'Enregistrer'}</Button>
    </div>
  </form>
</Dialog>
