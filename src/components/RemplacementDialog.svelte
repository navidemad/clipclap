<script lang="ts">
import { production } from '@/lib/production.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import { dialogActions } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Un fichier ajouté ou des planches copiées retirent les médias qui en dépendent : le film change seulement après accord.
const demande = $derived(production.aRemplacer);
const suite = $derived(demande && production.suites(demande.taches));
const remplace = $derived(demande?.taches.some((j) => production.ready[j.out]));
const nom = $derived((demande?.taches.length ?? 0) > 1 ? 'les planches' : 'la planche');
const titre = $derived(remplace ? 'Remplacer cette image' : `Ajouter ${nom}`);
let dialog = $state<HTMLDialogElement>();
$effect(() => {
  if (demande && !dialog?.open) dialog?.showModal();
});
function remplacer() {
  const pour = demande;
  dialog?.close();
  pour?.lancer();
}
</script>

<Dialog heading={titre} aria-label={titre} width="short" bind:element={dialog} onclose={() => (production.aRemplacer = undefined)}>
  {#if demande}
    <div class="grid gap-4">
      <div class="grid gap-2 text-sm">
        <p class="font-semibold">{demande.taches.map((j) => j.label).join(', ')}</p>
        {#if remplace}<p>L’image actuelle restera dans les prises.</p>{/if}
        {#if suite}<SuitesRemplacement {suite} />{/if}
      </div>
      <div class={dialogActions}>
        <Button onclick={() => dialog?.close()}>{remplace ? 'Garder l’image actuelle' : 'Annuler'}</Button>
        <Button variant="primary" disabled={production.running} title={production.running ? 'Attends la fin de la production.' : undefined} onclick={remplacer}>{remplace ? 'Remplacer l’image' : titre}</Button>
      </div>
    </div>
  {/if}
</Dialog>
