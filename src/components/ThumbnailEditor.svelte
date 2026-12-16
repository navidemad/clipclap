<script lang="ts">
import type { Thumbnail } from '@/lib/thumbnail';
import { dialogActions, field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let {
  initial,
  sheets,
  onsave,
  reason,
  missing,
  ready,
}: {
  initial: Thumbnail;
  sheets: { out: string; name?: string }[];
  onsave: (value: Thumbnail) => Promise<boolean | undefined>;
  reason?: string;
  missing?: boolean;
  ready?: boolean;
} = $props();

let dialog = $state<HTMLDialogElement>();
let title = $state('');
let part = $state('');
let moment = $state('');
let refs = $state<string[]>([]);
let saving = $state(false);
let error = $state('');
function open() {
  ({ title, part, moment } = initial);
  refs = [...initial.refs];
  error = '';
  dialog?.showModal();
}
async function save() {
  error = !title.trim() ? 'Écris le titre à afficher.' : sheets.length && !refs.length ? 'Choisis au moins un personnage.' : '';
  if (error || saving) return;
  saving = true;
  try {
    if (await onsave({ title: title.trim(), part, moment: moment.trim(), refs: [...refs] })) dialog?.close();
    else error = 'Réglages non enregistrés. Vérifie le film et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<Button id="edit-thumbnail" size="sm" class="justify-self-start" aria-haspopup="dialog" disabled={!!reason} title={reason} onclick={open}>
  {missing ? 'Ajouter une miniature TikTok' : 'Régler la miniature'}
</Button>
<Dialog heading="Miniature TikTok" locked={saving?"Enregistrement en cours":undefined} width="edit" bind:element={dialog} aria-labelledby="miniEditor" oncancel={e=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4" onsubmit={e=>{e.preventDefault();save()}}>
      <p class="text-sm text-fg-muted">ChatGPT crée l’illustration. Le Studio ajoute le titre et le badge éventuel au format 9:16.</p>
    <div class="grid grid-cols-[minmax(0,1fr)_9rem] gap-3">
      <label class={label}>Titre sur l’image
        <input class="{field} text-sm" required bind:value={title} />
      </label>
      <label class={label}>Badge
        <select class="{field} text-sm" bind:value={part}>
          <option value="">Sans badge</option>
          {#each ['1','2','3'] as n (n)}<option value={n}>Partie {n}</option>{/each}
          {#if Number(initial.part)>3}<option value={initial.part}>Partie {initial.part}</option>{/if}
        </select>
      </label>
    </div>
    <label class={label}>Moment à illustrer
      <textarea class="{field} text-sm font-normal" rows="3" placeholder="Décris l’action, l’émotion et l’objet qui intrigue." bind:value={moment}></textarea>
    </label>
    {#if sheets.length}
      <fieldset class="grid gap-1">
        <legend class="text-xs font-semibold">Personnages à montrer</legend>
        <div class="flex flex-wrap gap-x-4">
          {#each sheets as sheet (sheet.out)}
            <label class="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" class="size-4 accent-link" bind:group={refs} value={sheet.out} disabled={refs.length>=2&&!refs.includes(sheet.out)} />
              {sheet.name}
            </label>
          {/each}
        </div>
        <p class={hint}>Le Studio joint une ou deux planches à la demande.</p>
      </fieldset>
    {/if}
    <div class="grid gap-1">
      <p class={hint}>{ready ? 'Tu gardes l’image actuelle jusqu’à la prochaine génération.' : 'Enregistrer ne lance aucune génération.'}</p>
      {#if error}<p class="text-sm text-danger" role="alert">{error}</p>{/if}
    </div>
    <div class={dialogActions}>
      <Button disabled={saving} title={saving?"Enregistrement en cours":undefined} onclick={()=>dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" disabled={saving} title={saving?'Enregistrement en cours':undefined}>Enregistrer</Button>
    </div>
  </form>
</Dialog>
