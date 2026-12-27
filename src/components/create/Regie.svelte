<script lang="ts">
import { characterStyle, styles } from '@/lib/characterStyles';
import { draft } from '@/lib/draft.svelte';
import { debits, erreurRegie, type Role } from '@/lib/regie';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { card, dialogActions, field, label, segment, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

// Les personnages qui sortent du style du film : leur univers, leur accent, leur débit.
let { demo = false }: { demo?: boolean } = $props();
const accents = $props.id();
const writer = $derived(writerName(storyWriter()));
let dialog = $state<HTMLDialogElement>();
let roles = $state<(Role & { id: string })[]>([]);
let saving = $state(false);
let erreur = $state('');
const actuels = $derived(draft.d.regie?.roles ?? []);
// Un trait par syllabe : plus ils sont serrés, plus la voix va vite.
const rythmes: Record<string, string> = { Posé: 'gap-4', Naturel: 'gap-2', Vif: 'gap-1' };
function ouvrir() {
  roles = (draft.d.regie?.roles ?? []).map((role) => ({ ...role, id: crypto.randomUUID() }));
  if (!roles.length) ajouter();
  erreur = '';
  dialog?.showModal();
}
const ajouter = () => roles.push({ id: crypto.randomUUID(), nom: '', accent: '', debit: '' });
async function enregistrer(e: SubmitEvent) {
  e.preventDefault();
  if (saving) return;
  const choix = {
    ...$state.snapshot(draft.d.regie),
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

<section class="{card} grid gap-bloc" aria-label="Rôles à part">
  <h3 class="font-semibold">Un personnage à part ?</h3>
  {#if actuels.length}
    <ul class="grid gap-1 text-sm wrap-anywhere">
      {#each actuels as role (role.nom)}<li><b>{role.nom}</b> · {[characterStyle(role.styleId)?.label, role.accent, role.debit && `débit ${role.debit.toLowerCase()}`].filter(Boolean).join(' · ')}</li>{/each}
    </ul>
  {:else}<p class="text-sm text-fg-muted">Donne à un rôle son propre univers, un accent ou un débit de voix.</p>{/if}
  <Button class="justify-self-start" aria-haspopup="dialog" onclick={ouvrir} disabled={!demo && draft.busy} title={!demo && draft.busy ? draft.status : undefined}>Régler un rôle à part</Button>
</section>
<Dialog heading="Rôles à part" width="comparison" bind:element={dialog} aria-label="Rôles à part"
  locked={saving?'Enregistrement en cours':undefined} oncancel={e=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4 text-sm" onsubmit={enregistrer}>
    <p class="text-fg-muted">Tes choix s’appliqueront à la prochaine demande envoyée à {writer}. Les autres personnages gardent le style du film.</p>
    <datalist id={accents}>
      {#each ['Français standard','Québécois','Belge','Marseillais','Suisse romand'] as accent (accent)}
        <option value={accent}></option>
      {/each}
    </datalist>
    {#each roles as role (role.id)}
      {const image = $derived(characterStyle(role.styleId)?.image)}
      <div class="{card} grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-4">
        {#if image}<img src={image} alt="" class="h-30 w-full rounded-sm object-cover object-[50%_20%]" />{:else}<span class="grid h-30 place-items-center rounded-sm bg-sunk p-1 text-center text-xs text-fg-muted">Style du film</span>{/if}
        <div class="grid min-w-0 grid-cols-3 items-end gap-3">
          <label class={label}>Nom ou rôle<input class={field} placeholder="La sœur" bind:value={role.nom} required /></label>
          <label class={label}>Univers<select class="{field} min-w-0" bind:value={role.styleId}>
            <option value={undefined}>Style du film</option>
            {#each styles as style (style.id)}<option value={style.id}>{style.label}</option>{/each}
          </select></label>
          <label class={label}>Accent<input class={field} list={accents} placeholder="Automatique" bind:value={role.accent} /></label>
          <div class="col-span-3 flex flex-wrap items-center gap-3">
            <span class="text-xs font-semibold">Débit</span>
            <div class={segmentGroup} role="group" aria-label="Débit">
              {#each debits as debit (debit)}
                <button type="button" class="{segment} inline-flex items-center gap-2" aria-pressed={role.debit === debit} onclick={() => (role.debit = debit)}>
                  {#if rythmes[debit]}<span class="flex {rythmes[debit]}" aria-hidden="true">{#each [0, 1, 2, 3] as i (i)}<span class="h-3 w-1 rounded-full bg-link"></span>{/each}</span>{/if}{debit || 'Automatique'}
                </button>
              {/each}
            </div>
            <Button class="ml-auto" onclick={()=>roles=roles.filter(r=>r.id!==role.id)} aria-label="Retirer {role.nom || 'ce personnage'}">Retirer</Button>
          </div>
        </div>
      </div>
    {/each}
    <div><Button onclick={ajouter}>Ajouter un personnage</Button></div>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} onclick={()=>dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" loading={saving}>Enregistrer les choix</Button>
    </div>
  </form>
</Dialog>
