<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import HardDrive from '@lucide/svelte/icons/hard-drive';
import Trash from '@lucide/svelte/icons/trash-2';
import { type Suppression, sauvegarderFilm } from '@/lib/suppression';
import ListeCourte from './ListeCourte.svelte';
import { hint } from './ui';
import Button from './ui/Button.svelte';

// Ce qui part, ce qui reste et où, puis la copie à faire avant : la suppression est la seule action sans retour de l’app.
let {
  nom,
  detail,
  copie = $bindable(false),
}: { nom: string; detail: Suppression /** Copie en cours : la fenêtre attend. */; copie?: boolean } = $props();
let resultat = $state<'faite' | 'echec'>();
async function sauvegarder() {
  if (!detail.film || copie) return;
  copie = true;
  resultat = undefined;
  try {
    resultat = (await sauvegarderFilm(detail.film)) ? 'faite' : 'echec';
  } catch {
    resultat = 'echec';
  } finally {
    copie = false;
  }
}
</script>

<div class="grid gap-4">
  <p class="[overflow-wrap:anywhere]">« {nom} » disparaît de ClipClap. Tu ne pourras pas annuler.</p>
  <ListeCourte titre="Supprimé de ClipClap" Icone={Trash} lignes={detail.supprime} />
  <div class="grid gap-controle">
    <ListeCourte titre="Reste sur ton ordinateur" Icone={HardDrive} lignes={detail.reste} />
    {#if detail.dossier}
      <p class="grid gap-1 rounded-control bg-input p-3 text-xs"><span class="text-fg-muted">Dossier du film</span><span class="font-mono select-text wrap-anywhere">{detail.dossier}</span></p>
    {/if}
  </div>
  {#if detail.film}
    <div class="grid justify-items-start gap-controle border-t border-border-subtle pt-3">
      <Button size="sm" loading={copie} onclick={sauvegarder}>{#if !copie}<Archive size={16} aria-hidden="true" />{/if}Sauvegarder le projet</Button>
      <p class={hint}>Crée un fichier .studio dans le dossier du film, pour le retrouver plus tard. Le MP4 n’est pas dedans.</p>
      <p role="status" class="text-sm empty:hidden">{copie ? 'Sauvegarde en cours…' : resultat === 'faite' ? '✓ Projet sauvegardé dans le dossier du film.' : ''}</p>
      {#if resultat === 'echec'}<p role="alert" class="text-sm text-danger">Sauvegarde impossible. Attends la fin du travail en cours, vérifie le dossier des films dans Réglages, puis réessaie.</p>{/if}
    </div>
  {:else}
    <p class={hint}>Pour en garder une copie, ouvre d’abord Réglages, puis Sauvegarde, et clique sur «&nbsp;Tout&nbsp;sauvegarder&nbsp;».</p>
  {/if}
</div>
