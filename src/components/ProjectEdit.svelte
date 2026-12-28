<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Trash from '@lucide/svelte/icons/trash-2';
import { tick } from 'svelte';
import type { SerieStudio } from '@/lib/lignesProjets.svelte';
import { lignes } from '@/lib/lignesProjets.svelte';
import { type Project, production } from '@/lib/production.svelte';
import { decrireSuppression, type Suppression } from '@/lib/suppression';
import AvantSuppression from './AvantSuppression.svelte';
import { dialogActions, field } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Renommer ou supprimer, depuis le bandeau d’un film, ou la page Projets.
let { onremove }: { onremove: (key: string) => Promise<boolean> } = $props();
let dialog = $state<HTMLDialogElement>();
let target = $state<Project>();
let serie = $state<SerieStudio>();
let name = $state('');
let suppression = $state.raw<Suppression>();
let copie = $state(false);
const deleting = $derived(!!suppression);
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
  [target, serie, suppression, name] = [project, undefined, undefined, project.title];
  void ouvrir();
}
export function renommerSerie(s: SerieStudio) {
  [target, serie, suppression, name] = [undefined, s, undefined, s.nom];
  void ouvrir();
}
export async function supprimer(project: Project) {
  const detail = await decrireSuppression(project, lignes.adaptation(project));
  const number = lignes.numbers.get(project.key);
  [target, serie, suppression, name] = [project, undefined, detail, number ? `${project.title} · ${number}` : project.title];
  void ouvrir();
}
async function changer() {
  if (serie) {
    const cles = serie.episodes.map((e) => e.p.key);
    if (!(await production.renameSerie(cles, name))) return false;
    lignes.suivreSerie();
    return true;
  }
  if (!target) return false;
  return deleting ? onremove(target.key) : production.renameProject(target.key, name);
}
async function submit(e: SubmitEvent) {
  e.preventDefault();
  if (saving || copie) return;
  saving = true;
  try {
    if (await changer()) dialog?.close();
    else error = 'Modification impossible. Vérifie le journal dans Debug et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<Dialog heading={deleting ? 'Supprimer ce projet ?' : `Renommer ${quoi}`} locked={saving ? 'Enregistrement en cours' : copie ? 'Sauvegarde en cours' : undefined} width={deleting ? 'short' : 'compact'} bind:element={dialog} aria-labelledby="projectEdit" oncancel={(e)=>{if(saving||copie)e.preventDefault()}}>
  <form class="grid gap-4" onsubmit={submit}>
    {#if suppression}
      {#key suppression}<AvantSuppression nom={name} detail={suppression} bind:copie />{/key}
    {:else}
      <input class={field} aria-label={serie ? 'Nom de la série' : 'Nom du projet'} aria-describedby="projectEditAide" required bind:value={name} />
      <div id="projectEditAide" class="grid gap-1 text-xs text-fg-muted">
        {#each serie ? ['Les prochains épisodes reprendront ce nom.', 'Le titre de chaque épisode ne change pas.'] : ['Seul le nom dans ClipClap change.', 'Le dossier des fichiers garde son nom.'] as phrase (phrase)}<p>{phrase}</p>{/each}
      </div>
    {/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving || copie} title={copie ? 'Attends la fin de la sauvegarde' : undefined} onclick={() => dialog?.close()}>Annuler</Button>
      <Button type="submit" variant={deleting ? 'danger-ghost' : 'primary'} loading={saving}
        disabled={copie || (!deleting && !name.trim())} title={copie ? 'Attends la fin de la sauvegarde' : !name.trim() ? 'Indique un nom' : undefined}>
        {#if !saving}{#if deleting}<Trash size={16} aria-hidden="true" />{:else}<Check size={16} aria-hidden="true" />{/if}{/if}{deleting ? 'Supprimer' : 'Enregistrer'}</Button>
    </div>
  </form>
</Dialog>
