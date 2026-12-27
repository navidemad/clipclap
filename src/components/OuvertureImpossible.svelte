<script lang="ts">
import { onMount } from 'svelte';
import { cause } from '@/lib/platform/electron';
import type { Projets } from '@/lib/platform/projets';
import { dateCopie } from '@/lib/text';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let {
  failure,
  onrestore,
  projets = window.studio.projets,
}: {
  failure: string;
  onrestore: (confirmation: string) => Promise<void>;
  /** La page Kit UI passe un double pour montrer l’écran sans fichier abîmé. */
  projets?: Pick<Projets, 'secours' | 'restaurer'>;
} = $props();
let cherche = $state(true);
let copie = $state<number | null>(null);
let restauration = $state(false);
let refus = $state('');

// Une copie ne se propose que si le fichier des projets est perdu, pas pour une panne passagère.
onMount(async () => {
  try {
    copie = (await projets?.secours()) ?? null;
  } catch {}
  cherche = false;
});

async function restaurer() {
  restauration = true;
  refus = '';
  try {
    await projets?.restaurer();
    await onrestore(`Projets restaurés depuis la copie du ${dateCopie(copie)}. Vérifie ton dernier film avant de relancer une génération.`);
  } catch (e) {
    refus = cause(e).message;
  } finally {
    restauration = false;
  }
}
</script>

{#if copie}
  <Notice tone="danger" title="Tes projets ne s’ouvrent plus">
    <p>Le fichier qui contient tes films est abîmé ou absent. ClipClap en a gardé une copie du {dateCopie(copie)}.</p>
    <p>Ce que tu as fait après cette date n’y sera pas. Le fichier actuel est mis de côté, pas supprimé. Tes images et tes vidéos ne sont pas touchées.</p>
    {#if refus}<p><b>Restauration impossible.</b> {refus}</p>{/if}
    {#snippet aside()}<Button variant="primary" loading={restauration} onclick={restaurer}>Restaurer cette copie</Button>{/snippet}
  </Notice>
{:else if !cherche}
  <Notice tone="danger"><p>ClipClap n'arrive pas à ouvrir ses projets enregistrés ({failure}). Redémarre ClipClap.</p></Notice>
{/if}
