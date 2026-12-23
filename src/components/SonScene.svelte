<script lang="ts">
import { lireSon, type Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import { estHiggsfield } from '@/lib/tabs';
import { dialogActions, field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { scene, pause }: { scene: Scene; pause: () => void } = $props();
let dialog = $state<HTMLDialogElement>();
let avant = $state('');
let son = $state({ lieu: '', effet: '', pause: '' });
let erreur = $state('');
let saving = $state(false);
const actuel = $derived(lireSon(scene.vid));
const verrou = $derived(production.dialogueLock(scene.n));
function ouvrir() {
  pause();
  avant = scene.vid;
  son = actuel ? { ...actuel } : { lieu: 'Sons naturels du lieu', effet: 'Aucun', pause: 'Selon le rythme prévu' };
  erreur = '';
  dialog?.showModal();
}
async function sauver(e: SubmitEvent) {
  e.preventDefault();
  if (saving || verrou) return;
  if (Object.values(son).some((v) => !v.trim() || v.includes('|'))) {
    erreur = 'Remplis les trois champs sans utiliser la barre verticale. Écris « aucun » si besoin.';
    return;
  }
  saving = true;
  try {
    if (await production.editSon(scene.n, avant, $state.snapshot(son))) dialog?.close();
    else erreur = 'Le scénario a changé ou la consigne est invalide. Rouvre la scène et vérifie tes choix.';
  } catch {
    erreur = 'Son non enregistré. Vérifie l’espace libre et réessaie.';
  } finally {
    saving = false;
  }
}
</script>
<div class="grid justify-items-start gap-2 text-sm">
  {#if actuel}
    <p>Ambiance · {actuel.lieu}<br/>Bruitages · {actuel.effet}<br/>Silence · {actuel.pause}</p>
  {/if}
  {#if verrou}<p class={hint}>{verrou}</p>{:else}
    <Button size="sm" aria-haspopup="dialog" onclick={ouvrir}>Régler le son</Button>
  {/if}
</div>
<Dialog width="edit" heading="Son de la scène {scene.n}" aria-label="Son de la scène {scene.n}" bind:element={dialog} locked={saving?'Enregistrement en cours':undefined} oncancel={e=>{if(saving)e.preventDefault()}}>
  <form class="grid gap-4 text-sm" onsubmit={sauver}>
    <p>{estHiggsfield(production.prochainMoteur) ? 'Le prochain prompt Higgsfield suivra ces indications.' : 'Grok suivra ces indications à la génération.'} Ajoute la musique dans TikTok.</p>
    <label class={label}>Ambiance du lieu<input class={field} bind:value={son.lieu} required /></label>
    <label class={label}>Bruitages et gestes<input class={field} bind:value={son.effet} required /></label>
    <label class={label}>Moment du silence<input class={field} bind:value={son.pause} required /></label>
    <p class={hint}>Place le silence dans les pauses prévues. Écris « aucun » pour retirer un bruitage ou un silence.</p>
    {#if erreur || verrou}<p role="alert" class="text-danger">{erreur||verrou}</p>{/if}
    <div class={dialogActions}>
      <Button variant="ghost" disabled={saving} onclick={()=>dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" loading={saving} disabled={!!verrou}>Enregistrer le son</Button>
    </div>
  </form>
</Dialog>
