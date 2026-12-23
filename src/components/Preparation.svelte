<script lang="ts">
import AppWindow from '@lucide/svelte/icons/app-window';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import FileInput from '@lucide/svelte/icons/file-input';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import Plug from '@lucide/svelte/icons/plug';
import { tick } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import ComptesRequis from './ComptesRequis.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Premier écran tant qu’un réglage indispensable manque : l’apprendre après l’écriture du film coûterait du temps.
let { onimport }: { onimport: () => void } = $props();
const etapes = [
  [Plug, 'Connecte chaque compte avec ton abonnement.'],
  [AppWindow, 'Suis les étapes dans la fenêtre ouverte, puis reviens ici.'],
  [CircleCheck, 'Vérifie tes comptes pour commencer ton film.'],
] as const;
async function fini() {
  if (preparation.requise) return;
  toast('Tout est prêt. Choisis ta vidéo.');
  await versSource();
}
async function versSource() {
  await tick();
  document.getElementById('cUrl')?.focus();
}
async function dossier(choisir: () => Promise<void>) {
  await choisir();
  await fini();
}
</script>

<section class="{card} mx-auto grid w-full max-w-[1220px] gap-4" aria-labelledby="tPreparation">
  <div class="grid gap-1">
    <h2 id="tPreparation" tabindex="-1" class="text-xl font-semibold">Prépare le Studio avant de créer un film</h2>
    <p class="text-fg-muted">Ton film passe par ces services. Relie-les maintenant pour ne pas être arrêté en cours de route.</p>
  </div>
  <ol class="grid grid-cols-3 gap-3 text-sm">
    {#each etapes as [Picto, etape], i (etape)}
      <li class="flex items-center gap-3 rounded-control bg-input p-3"><Picto size={20} class="shrink-0 text-link" aria-hidden="true" /><span><span class="font-semibold text-link">{i + 1}.</span> {etape}</span></li>
    {/each}
  </ol>
  <ComptesRequis principal onfini={fini} />
  {#if preparation.dossier}
    <Notice tone="warning" title="Dossier des films à choisir de nouveau">
      <p>Le Studio n’a plus l’autorisation d’écrire dans « {production.outDir?.name} ».</p>
      {#snippet aside()}
        <div class="flex gap-2">
          <Button size="sm" onclick={() => dossier(() => production.chooseOutDir())}><FolderOpen size={16} aria-hidden="true" />Choisir un dossier</Button>
          <Button size="sm" variant="ghost" onclick={() => dossier(() => production.clearOutDir())}>Revenir à Téléchargements</Button>
        </div>
      {/snippet}
    </Notice>
  {/if}
  <div class="flex items-center justify-between gap-4 border-t border-border-subtle pt-4">
    <button type="button" class="inline-flex items-center gap-1.5 text-sm font-semibold text-link underline-offset-4 hover:underline" onclick={onimport}><FileInput size={16} aria-hidden="true" />Importer un film ou un scénario IA</button>
    <Button variant="ghost" onclick={() => { preparation.reporter(true); void versSource(); }}>Continuer sans tout connecter</Button>
  </div>
</section>
