<script lang="ts">
import { tick } from 'svelte';
import { draft } from '@/lib/draft.svelte';
import type { SerieStudio } from '@/lib/lignesProjets.svelte';
import { lignes } from '@/lib/lignesProjets.svelte';
import { type Project, production } from '@/lib/production.svelte';
import { dialogActions, field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Renommer ou supprimer, depuis le bandeau d’un film, la page Projets ou celle d’une série.
let {
  onremove,
  onserie,
}: { onremove: (key: string) => Promise<boolean> /** Nouveau nom de la série affichée */; onserie: (nom: string) => void } = $props();
let dialog = $state<HTMLDialogElement>();
let target = $state<Project>();
let serie = $state<SerieStudio>();
let name = $state('');
let deleting = $state(false);
let saving = $state(false);
let error = $state('');
const quoi = $derived(serie ? 'la série' : 'le projet');

async function ouvrir() {
  error = '';
  await tick();
  dialog?.showModal();
  dialog?.querySelector('input')?.select();
}
export function renommer(project: Project) {
  [target, serie, deleting, name] = [project, undefined, false, project.title];
  void ouvrir();
}
export function renommerSerie(s: SerieStudio) {
  [target, serie, deleting, name] = [undefined, s, false, s.nom];
  void ouvrir();
}
export function supprimer(project: Project) {
  const number = lignes.numbers.get(project.key);
  [target, serie, deleting, name] = [project, undefined, true, number ? `${project.title} · ${number}` : project.title];
  void ouvrir();
}
async function changer() {
  if (serie) {
    const nom = name.trim();
    const cles = serie.episodes.map((e) => e.p.key);
    if (!(await production.renameSerie(cles, nom))) return false;
    // Le brouillon ouvert en mémoire réécrirait l’ancien nom à sa prochaine modification.
    if (draft.d.bible && cles.includes(`draft:${draft.d.id}`)) draft.d.bible.nom = nom;
    onserie(nom);
    return true;
  }
  if (!target) return false;
  return deleting ? onremove(target.key) : production.renameProject(target.key, name);
}
async function submit(e: SubmitEvent) {
  e.preventDefault();
  if (saving) return;
  saving = true;
  try {
    if (await changer()) dialog?.close();
    else error = 'Modification impossible. Vérifie le journal dans Debug et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<Dialog heading={deleting ? 'Supprimer ce projet ?' : `Renommer ${quoi}`} locked={saving?"Enregistrement en cours":undefined} width="compact" bind:element={dialog} aria-labelledby="projectEdit" oncancel={(e)=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4" onsubmit={submit}>
    {#if deleting}
      <p class="[overflow-wrap:anywhere]">« {name} » et ses médias seront définitivement supprimés de ClipClap. Les fichiers téléchargés resteront sur ton ordinateur.</p>
    {:else}
      <label class="grid gap-2">{serie ? 'Nom de la série' : 'Nom du projet'}<input class={field} required bind:value={name} /></label>
      <p class="text-xs text-fg-muted">{serie ? 'Les prochains épisodes reprendront ce nom. Le titre de chaque épisode ne change pas.' : 'Seul le nom dans ClipClap change. Le dossier des fichiers garde son nom.'}</p>
    {/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} onclick={() => dialog?.close()}>Annuler</Button>
      <Button type="submit" variant={deleting ? 'danger-ghost' : 'primary'} loading={saving}
        disabled={!deleting && !name.trim()} title={!name.trim() ? 'Indique un nom' : undefined}>{deleting ? 'Supprimer' : 'Enregistrer'}</Button>
    </div>
  </form>
</Dialog>
