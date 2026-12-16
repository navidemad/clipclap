<script lang="ts">
import FileUp from '@lucide/svelte/icons/file-up';
import Upload from '@lucide/svelte/icons/upload';
import X from '@lucide/svelte/icons/x';
import type { FilmFiles } from '@/lib/backup';
import { unpackFilm } from '@/lib/backup';
import { type Preview, previewPackage } from '@/lib/parse';
import { modKey } from '@/lib/platform';
import { BACKUP_ACCEPT, isBackup } from '@/lib/studioArchive';
import { durationLabel, sceneCount } from '@/lib/text';
import { dialogActions, field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import Notice from './ui/Notice.svelte';

let {
  open = $bindable(false),
  onimport,
  onstudio,
}: { open: boolean; onstudio?: (file: File) => Promise<void>; onimport: (text: string, files?: FilmFiles) => Promise<boolean> } = $props();
let dlg = $state<HTMLDialogElement>();
let picker = $state<HTMLInputElement>();
function close() {
  if (!saving) open = false;
}
let over = $state(false);
// Aperçu avant enregistrement : on voit ce qui sera importé, ou pourquoi ça ne passe pas
let pv = $state<Preview | null>(null);

$effect(() => {
  if (open && dlg && !dlg.open) {
    dlg?.showModal();
    dlg?.querySelector('textarea')?.focus();
  }
  if (!open && dlg?.open) dlg?.close();
});
let revision = 0;
let saving = $state(false);
const busy = $derived(saving ? 'Enregistrement en cours, attends la fin de l’import.' : undefined);
let error = $state('');
// Ce qui a été collé reste visible et modifiable : après un refus, on corrige sans retourner chercher le texte.
// `raw` garde la version HTML du presse-papiers quand il y en a une, que le lecteur de package comprend mieux.
let text = $state('');
let files = $state.raw<FilmFiles>();
let raw = '';
const take = (input: string, shown = input) => {
  files = undefined;
  revision++;
  error = '';
  if (!input.trim()) {
    error = 'Le fichier est vide. Choisis un autre fichier.';
    return;
  }
  raw = input;
  text = shown;
  pv = previewPackage(input);
};
function onpaste(e: ClipboardEvent) {
  const d = e.clipboardData;
  if (!d) return;
  // Lors d’une correction, laisser le navigateur remplacer uniquement la sélection.
  const field = e.currentTarget as HTMLTextAreaElement;
  if (field.value && field.selectionEnd - field.selectionStart !== field.value.length) return;
  e.preventDefault();
  const plain = d.getData('text/plain');
  take(d.getData('text/html') || plain, plain || d.getData('text/html'));
}
export async function readFile(file: File) {
  if (saving) return;
  if (isBackup(file.name)) {
    if (!onstudio) {
      open = true;
      error = 'Ouvre cette sauvegarde dans le Studio.';
      return;
    }
    revision++;
    close();
    await onstudio(file);
    return;
  }
  open = true;
  pv = null;
  error = '';
  files = undefined;
  const current = ++revision;
  try {
    if (/\.studio$/i.test(file.name)) {
      const copy = await unpackFilm(file);
      if (current === revision && open) {
        take(copy.html);
        files = copy.files;
      }
      return;
    }
    const input = await file.text();
    if (current === revision && open) take(input);
  } catch {
    if (current === revision && open) error = 'Lecture impossible. Choisis à nouveau ton fichier.';
  }
}
let dragging = $state(false);
const packageFile = /\.(html?|md|markdown|txt|studio|clipclap|studio-local)$/i;
function drag(e: DragEvent) {
  e.preventDefault();
  const data = e.dataTransfer;
  // Chrome masque les noms avant le dépôt. Un .md peut n’avoir aucun type déclaré.
  const item = data?.items[0];
  dragging =
    !open &&
    !!data &&
    (data.files.length
      ? packageFile.test(data.files[0].name)
      : item?.kind === 'file' && /^(?:text\/(?:html|plain|markdown|x-markdown)|application\/octet-stream)?$/i.test(item.type));
}
function endDrag() {
  dragging = false;
  over = false;
}
function ondrop(e: DragEvent) {
  endDrag();
  e.preventDefault();
  if (document.querySelector('dialog[open]:not([aria-labelledby=tImport])')) return;
  const file = e.dataTransfer?.files[0];
  if (file && (e.target === dlg?.querySelector('#importText') || packageFile.test(file.name))) {
    e.stopPropagation();
    void readFile(file);
  }
}
function onfile(e: Event) {
  const input = e.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void readFile(file);
}
async function confirm() {
  if (saving || !pv?.ok) return;
  revision++;
  saving = true;
  error = '';
  try {
    if (await onimport(pv.src, files)) open = false;
    else error = 'Import impossible. Attends la fin des opérations en cours, vérifie l’espace libre et réessaie.';
  } finally {
    saving = false;
  }
}
// En capture, même un dépôt sur la vignette d’une scène atteint l’import du package.
$effect(() => {
  window.addEventListener('drop', ondrop, true);
  return () => window.removeEventListener('drop', ondrop, true);
});
const totalDur = $derived(pv?.ok ? pv.pkg.scenes.reduce((a, s) => a + (s.dur || 0), 0) : 0);
</script>

<svelte:window ondragenter={drag} ondragover={drag} ondragend={endDrag} onblur={endDrag}
  ondragleave={(e) => { if (!e.relatedTarget) endDrag(); }} />

{#if dragging}
  <div role="status" class="pointer-events-none fixed inset-0 z-50 grid place-items-center bg-app/85">
    <div class="grid justify-items-center gap-4 rounded-card border-2 border-dashed border-accent bg-card p-10 text-lg font-semibold">
      <FileUp size={32} aria-hidden="true" class="text-link" />
      Dépose ton package .md ou .html, ou ta sauvegarde
    </div>
  </div>
{/if}

<Dialog width="archive"
  aria-modal="true"
  oncancel={(e) => { e.preventDefault(); close(); }}
  onclick={(e) => { if (e.target !== dlg || !dlg) return;
    const rect = dlg.getBoundingClientRect();
    if (!rect.width || e.clientX < rect.left || e.clientX >= rect.right || e.clientY < rect.top || e.clientY >= rect.bottom) close(); }}
  bind:element={dlg}
  onclose={() => {
    revision++;
    error = '';
    over = false;
    open = false;
    pv = null;
    files = undefined;
    text = raw = '';
  }}
  aria-labelledby="tImport"
>
  <div class="grid gap-4">
    <header class="flex items-center justify-between gap-3">
      <h2 id="tImport" class="font-display text-lg font-bold">Importer un film ou un scénario IA</h2>
      <Button variant="ghost" size="sm" aria-label="Fermer" title={busy ?? 'Fermer'} disabled={saving} onclick={close}>
        <X size={18} aria-hidden="true" />
      </Button>
    </header>
    {#if busy}<p role="status">{busy}</p>{/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    {#if pv?.ok}
      <section class="grid gap-3 rounded-card border border-border-subtle bg-card p-4" aria-label="Aperçu du package">
        <div class="flex items-baseline justify-between gap-3">
          <h3 class="text-lg font-semibold">{pv.pkg.title || 'Package sans titre'}</h3>
          <span class="text-sm text-fg-muted tabular-nums">{sceneCount(pv.pkg.scenes.length)}, {durationLabel(totalDur)}</span>
        </div>
        {#if files}<p class="text-sm">Sauvegarde · {files.size} {files.size > 1 ? 'fichiers' : 'fichier'}. Une copie sera créée avec tes médias. Vérifie les images avant de reprendre les vidéos.</p>{/if}
        <ol class="grid gap-1 text-sm">
          {#each pv.pkg.scenes as s (s.n)}
            <li class="flex gap-3">
              <span class="w-16 shrink-0 text-fg-muted tabular-nums">Scène {s.n}</span>
              <span class="min-w-0 grow truncate">{s.title || 'Sans titre'}</span>
              <span class="text-fg-muted tabular-nums">{durationLabel(s.dur)}</span>
            </li>
          {/each}
        </ol>
        <p class="text-sm">
          {#if pv.pkg.chars.length}Personnage{pv.pkg.chars.length > 1 ? 's' : ''} : {pv.pkg.chars.map((c) => c.name).join(', ')}{:else}<span class="text-fg-muted">Aucune planche de personnage</span>{/if}
        </p>
        {#if pv.missing.length || !pv.complete}
          <Notice tone="warning" title="Package incomplet : tu pourras le produire, mais il manquera des fichiers.">
            {#if pv.missing.length}<p>{pv.missing.join(' ; ')}</p>{:else}<p>Pas de ligne [FIN DU PACKAGE] ni de miniature : la fin a peut-être été coupée.</p>{/if}
          </Notice>
        {/if}
      </section>
      <footer class={dialogActions}>
        {#if !files}<Button variant="ghost" disabled={saving} title={busy} onclick={() => { revision++; pv = null; error = ''; }}>Modifier le texte</Button>{/if}
        <Button disabled={saving} title={busy} onclick={close}>Annuler</Button>
        <Button variant="primary" disabled={saving} title={busy} onclick={confirm}>{files ? 'Restaurer une copie' : 'Importer ce package'}</Button>
      </footer>
    {:else}
      <label for="importText" class="text-fg-muted">
        Colle la réponse complète de l’IA ({modKey()} + V) ou dépose un fichier .md, .html, .txt ou une sauvegarde. Le Studio reconnaît un film (.studio) et une sauvegarde complète (.clipclap). Tu vérifieras le contenu avant de confirmer.
      </label>
      <textarea
        id="importText"
        rows="8"
        placeholder="Colle ici le texte du package"
        aria-describedby={pv && !pv.ok ? 'importErr importCount' : 'importCount'}
        bind:value={text}
        oninput={(e) => { revision++; raw = e.currentTarget.value; error = ''; }}
        {onpaste}
        ondragover={(e) => {
          e.preventDefault();
          over = true;
        }}
        ondragleave={() => (over = false)}
        class="{field} min-h-40 resize-y border-dashed text-sm {over
          ? 'ring-2 ring-accent'
          : pv && !pv.ok
            ? 'ring-2 ring-danger'
            : ''}"></textarea>
      <p id="importCount" class="-mt-2 text-right font-mono text-xs text-fg-subtle tabular-nums">
        {text.length.toLocaleString('fr-FR')} caractère{text.length === 1 ? '' : 's'}
      </p>
      {#if pv && !pv.ok}
        <Notice tone="danger" id="importErr"><p>{pv.error} Corrige le texte ci-dessus ou colle une nouvelle version.</p></Notice>
      {/if}
      <footer class={dialogActions}>
        <input bind:this={picker} type="file" accept={`.html,.htm,.md,.markdown,.txt,.studio,${BACKUP_ACCEPT}`} hidden onchange={onfile} />
        <Button variant="secondary" onclick={() => picker?.click()}><Upload size={16} aria-hidden="true" />Choisir un fichier</Button>
        <Button variant="primary" disabled={!text.trim()} title={text.trim() ? undefined : "Colle d'abord le texte du package"} onclick={() => take(raw || text, text)}>Analyser le texte</Button>
      </footer>
    {/if}
  </div>
</Dialog>
