<script lang="ts">
import FileInput from '@lucide/svelte/icons/file-input';
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { onDestroy, tick } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import ComptesRequis from './ComptesRequis.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Premier écran tant qu’un réglage indispensable manque : l’apprendre après l’écriture du film coûterait du temps.
let { onimport }: { onimport: () => void } = $props();
// L’écran disparaît dès que tout est prêt, après un clic ou un contrôle automatique.
onDestroy(async () => {
  // Svelte rend encore les anciennes valeurs pendant la destruction.
  await tick();
  if (preparation.requise) return;
  toast('Tout est prêt. Choisis ta vidéo.');
  document.getElementById('cUrl')?.focus();
});
async function versSource() {
  await tick();
  document.getElementById('cUrl')?.focus();
}
</script>

<section class="{card} mx-auto grid w-full max-w-[1220px] gap-4" aria-labelledby="tPreparation">
  <div class="grid gap-1">
    <h2 id="tPreparation" tabindex="-1" class="text-xl font-semibold">Prépare le Studio avant de créer un film</h2>
    <p class="text-fg-muted">Ton film passe par ces services. Connecte ceux qui manquent. Le Studio vérifie les autres tout seul, sans lancer de génération.</p>
  </div>
  <ComptesRequis principal />
  {#if preparation.dossier}
    <Notice tone="warning" title="Dossier des films à choisir de nouveau">
      <p>Le Studio n’a plus l’autorisation d’écrire dans « {production.outDir?.name} ».</p>
      {#snippet aside()}
        <div class="flex gap-2">
          <Button size="sm" onclick={() => production.chooseOutDir()}><FolderOpen size={16} aria-hidden="true" />Choisir un dossier</Button>
          <Button size="sm" variant="ghost" onclick={() => production.clearOutDir()}>Revenir à Téléchargements</Button>
        </div>
      {/snippet}
    </Notice>
  {/if}
  <div class="flex items-center justify-between gap-4 border-t border-border-subtle pt-4">
    <button type="button" class="inline-flex items-center gap-1.5 text-sm font-semibold text-link underline-offset-4 hover:underline" onclick={onimport}><FileInput size={16} aria-hidden="true" />Importer un film ou un scénario IA</button>
    <Button variant="ghost" onclick={() => { preparation.reporter(true); void versSource(); }}>Continuer sans tout connecter</Button>
  </div>
</section>
