<script lang="ts">
import LifeBuoy from '@lucide/svelte/icons/life-buoy';
import Settings from '@lucide/svelte/icons/settings';
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import { type Project, production, projects } from '@/lib/production.svelte';
import { writerName } from '@/lib/settings.svelte';
import Accounts from './Accounts.svelte';
import Brand from './Brand.svelte';
import ProjectRow from './ProjectRow.svelte';
import { tooltip } from './tooltip';
import { field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

export type View = 'create' | 'prod' | 'settings' | 'help';
// Le dépannage ferme la rangée, dans le coin : c'est là qu'on le cherche quand quelque chose bloque.
const pages = [
  ['settings', 'Réglages', Settings],
  ['help', 'Dépannage et journal', LifeBuoy],
] as const;
let {
  view,
  current,
  onremove,
  onnew,
  onimport,
  onopen,
  onnav,
}: {
  view: View;
  current: string;
  onremove: (key: string) => Promise<boolean>;
  onnew: () => void;
  onimport: () => void;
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
let dialog = $state<HTMLDialogElement>();
let target = $state<Project>();
let name = $state('');
let deleting = $state(false);
let saving = $state(false);
let error = $state('');

async function edit(project: Project, action: 'rename' | 'delete' | 'variant') {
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

<aside aria-label="Projets, comptes et réglages" class="sticky top-0 flex h-screen w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border-subtle bg-surface px-3 pt-4 pb-3">
  <div class="px-1.5"><Brand /></div>
  <div class="grid gap-1">
    <Button disabled={draft.busy} title={draft.busy ? 'Attends la fin de la tâche en cours.' : undefined} onclick={onnew}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M8 3v10M3 8h10"></path></svg>
      Nouveau projet
    </Button>
    <Button variant="ghost" onclick={onimport}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/></svg>
      Importer un package
    </Button>
  </div>
  <nav aria-label="Projets" class="flex min-h-28 flex-1 flex-col gap-1 overflow-y-auto border-t border-border-subtle pt-3">
    <p class="mb-1 flex items-baseline justify-between px-2 text-xs font-semibold text-fg-muted">
      Mes projets{#if projects.list.length}<span class="font-normal tabular-nums">{projects.list.length}</span>{/if}
    </p>
    {#each projects.list as p (p.key)}
      {@const loaded = p.key === `pkg:${production.pkg?.id}`}
      <ProjectRow project={p} number={numbers.get(p.key)} active={p.key === current}
        status={production.statutTravail(p.key) ?? (loaded ? activeStatus : draftProgress && p.key === `draft:${draft.d.id}` ? draftProgress : p.status)}
        preview={loaded ? (production.ready.mini ? production.urls.mini : null) : undefined}
        busy={draft.busy || !!production.statutTravail(p.key) || (loaded && production.running)} onopen={() => onopen(p.key)} onaction={(action) => edit(p,action)} />
    {:else}
      <p class="px-2 text-xs text-fg-muted">Tes projets s’enregistrent ici, sur cet ordinateur.</p>
    {/each}
  </nav>
  <div class="flex items-center gap-1 border-t border-border-subtle pt-3">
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
</aside>
<Dialog width="compact" bind:element={dialog} aria-labelledby="projectEdit" oncancel={(e)=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4" onsubmit={submit}>
    <h2 class="font-display text-lg font-bold" id="projectEdit">{deleting ? 'Supprimer ce projet ?' : 'Renommer le projet'}</h2>
    {#if deleting}
      <p class="[overflow-wrap:anywhere]">« {name} » et ses médias seront définitivement supprimés du studio. Les fichiers téléchargés resteront sur ton ordinateur.</p>
    {:else}
      <label class="grid gap-2">Nom du projet<input class={field} required bind:value={name} /></label>
      <p class="text-xs text-fg-muted">Seul le nom dans le studio change. Le dossier des fichiers garde son nom.</p>
    {/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    <div class="flex justify-end gap-2">
      <Button disabled={saving} onclick={() => dialog?.close()}>Annuler</Button>
      <Button type="submit" variant={deleting ? 'danger-ghost' : 'primary'} loading={saving}
        disabled={!deleting && !name.trim()} title={!name.trim() ? 'Indique un nom' : undefined}>{deleting ? 'Supprimer' : 'Enregistrer'}</Button>
    </div>
  </form>
</Dialog>
