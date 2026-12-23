<script lang="ts">
import { draft } from '@/lib/draft.svelte';
import { type Bible, rubriques } from '@/lib/serie';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { dialogActions, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

let { bible, locked, demo = false }: { bible: Bible; locked: boolean; demo?: boolean } = $props();
const sections = Object.keys(rubriques) as (keyof typeof rubriques)[];
let dialog = $state<HTMLDialogElement>();
let copie = $state<Bible>();
let saving = $state(false);
let erreur = $state('');
function ouvrir() {
  copie = { ...bible };
  erreur = '';
  dialog?.showModal();
}
async function enregistrer(e: SubmitEvent) {
  e.preventDefault();
  if (!copie || locked || saving) return;
  saving = true;
  try {
    if (!demo) await draft.saveBible({ ...copie, nom: copie.nom.trim() });
    dialog?.close();
  } catch {
    erreur = 'Bible non enregistrée. Vérifie l’espace libre et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<div class="grid min-w-0 justify-items-start gap-2 text-sm">
  <p class="font-semibold wrap-anywhere">{bible.nom} · Épisode {bible.episode}</p>
  <Button size="sm" aria-haspopup="dialog" onclick={ouvrir}>Bible de série</Button>
  <p class={hint}>{locked?`La bible accompagne la demande envoyée à ${writerName(storyWriter())}.`:`Vérifie les faits repris du scénario. ${writerName(storyWriter())} les recevra avec ton idée.`}</p>
</div>
<Dialog heading="Bible de série · Épisode {bible.episode}" width="wide" bind:element={dialog} aria-label="Bible de série"
  locked={saving?'Enregistrement en cours':undefined} oncancel={e=>{if(saving)e.preventDefault()}}>
  {#if copie}
    <form class="grid gap-3 text-sm" onsubmit={enregistrer}>
      <p class="text-fg-muted">Ces informations viennent du scénario précédent. {locked?'Tu peux préciser les changements dans la conversation.':'Ajuste-les au montage final. Seul ce brouillon sera modifié.'}</p>
      <label class={label}>Nom de la série<input class={field} bind:value={copie.nom} readonly={locked || saving} required /></label>
      <div class="grid grid-cols-2 gap-3">
        {#each sections as cle (cle)}
          <label class={label}>{rubriques[cle]}
            <textarea class="{field} text-sm font-normal" rows="4" bind:value={copie[cle]} readonly={locked || saving}></textarea>
          </label>
        {/each}
      </div>
      {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
      {#if !locked}
        <div class={dialogActions}>
          <Button disabled={saving} onclick={()=>dialog?.close()}>Annuler</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={!copie.nom.trim()} title={!copie.nom.trim()?'Donne un nom à ta série.':undefined}>Enregistrer la bible</Button>
        </div>
      {/if}
    </form>
  {/if}
</Dialog>
