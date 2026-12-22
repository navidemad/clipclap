<script lang="ts">
import { type Camera, cameras } from '@/lib/camera';
import { styles } from '@/lib/characterStyles';
import { draft } from '@/lib/draft.svelte';
import { ambiances, debits, erreurRegie, type Role } from '@/lib/regie';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { dialogActions, field, hint, label } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

let { demo = false }: { demo?: boolean } = $props();
const accents = $props.id();
const writer = $derived(writerName(storyWriter()));
let dialog = $state<HTMLDialogElement>();
let ambiance = $state<string>();
let camera = $state<Camera>();
let roles = $state<(Role & { id: string })[]>([]);
let saving = $state(false);
let erreur = $state('');
const nombre = $derived(draft.d.regie?.roles.length ?? 0);
function ouvrir() {
  ambiance = draft.d.regie?.ambiance;
  camera = draft.d.regie?.camera;
  roles = (draft.d.regie?.roles ?? []).map((role) => ({ ...role, id: crypto.randomUUID() }));
  erreur = '';
  dialog?.showModal();
}
async function enregistrer(e: SubmitEvent) {
  e.preventDefault();
  if (saving) return;
  const choix = {
    ...(ambiance && { ambiance }),
    ...(camera && { camera }),
    roles: roles.map(({ nom, accent, debit, styleId }) => ({ ...(styleId && { styleId }), nom: nom.trim(), accent: accent.trim(), debit })),
  };
  erreur = erreurRegie(choix);
  if (erreur) return;
  saving = true;
  try {
    if (!demo) await draft.saveRegie(choix);
    dialog?.close();
  } catch {
    erreur = 'Réglages non enregistrés. Vérifie l’espace libre et réessaie.';
  } finally {
    saving = false;
  }
}
</script>

<div class="flex flex-wrap items-center gap-2">
  <Button size="sm" aria-haspopup="dialog" onclick={ouvrir} disabled={!demo && draft.busy} title={!demo && draft.busy ? draft.status : undefined}>Direction artistique</Button>
  {#if draft.d.regie?.ambiance}<span class={hint}>{draft.d.regie.ambiance}</span>{/if}
  {#if draft.d.regie?.camera}<span class={hint}>Caméra · {draft.d.regie.camera}</span>{/if}
  {#if nombre}<span class={hint}>{nombre} personnage{nombre>1?'s':''}</span>{/if}
</div>
<Dialog heading="Direction artistique" width="wide" bind:element={dialog} aria-label="Direction artistique"
  locked={saving?'Enregistrement en cours':undefined} oncancel={e=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4 text-sm" onsubmit={enregistrer}>
    <p class="text-fg-muted">Tes choix s’appliqueront à la prochaine demande envoyée à {writer}. Les autres personnages gardent le style du film.</p>
    <div class="grid grid-cols-[1fr_2fr] items-end gap-3">
      <label class={label}>Ambiance visuelle<select class={field} bind:value={ambiance}>
        <option value={undefined}>Automatique</option>
        {#each ambiances as a (a.nom)}<option value={a.nom}>{a.nom}</option>{/each}
      </select></label>
      <p class={hint}>{ambiances.find(a=>a.nom===ambiance)?.rendu ?? `${writer} choisit les couleurs et la lumière du film selon ton histoire.`}</p>
      <label class={label}>Caméra<select class={field} bind:value={camera}>
        <option value={undefined}>Automatique</option>
        {#each cameras as choix (choix)}<option value={choix}>{choix}</option>{/each}
      </select></label>
      <p class={hint}>{camera==='Dynamique'?'Un mouvement vif souligne chaque retournement.':camera==='Cinéma'?'La caméra se rapproche lentement aux moments décisifs.':camera==='Stable'?'Le cadre reste posé pour laisser jouer les personnages.':`${writer} adapte le cadre au rythme de chaque scène.`} Les figures et les réactions gardent leur cadrage dédié.</p>
    </div>
    <datalist id={accents}>
      {#each ['Français standard','Québécois','Belge','Marseillais','Suisse romand'] as accent (accent)}
        <option value={accent}></option>
      {/each}
    </datalist>
    {#each roles as role (role.id)}
      <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
        <label class={label}>Nom ou rôle<input class={field} placeholder="La sœur" bind:value={role.nom} required /></label>
        <label class={label}>Univers<select class="{field} min-w-0" bind:value={role.styleId}>
          <option value={undefined}>Style du film</option>
          {#each styles as style (style.id)}<option value={style.id}>{style.label}</option>{/each}
        </select></label>
        <label class={label}>Accent<input class={field} list={accents} placeholder="Automatique" bind:value={role.accent} /></label>
        <label class={label}>Débit<select class={field} bind:value={role.debit}>
          {#each debits as debit (debit)}<option value={debit}>{debit || 'Automatique'}</option>{/each}
        </select></label>
        <Button onclick={()=>roles=roles.filter(r=>r.id!==role.id)} aria-label="Retirer {role.nom || 'ce personnage'}">Retirer</Button>
      </div>
    {/each}
    <div><Button onclick={()=>roles.push({id:crypto.randomUUID(),nom:'',accent:'',debit:''})}>Ajouter un personnage</Button></div>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} onclick={()=>dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" loading={saving}>Enregistrer les choix</Button>
    </div>
  </form>
</Dialog>
