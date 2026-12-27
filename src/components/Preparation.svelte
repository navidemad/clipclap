<script lang="ts">
import FolderOpen from '@lucide/svelte/icons/folder-open';
import { onDestroy, tick } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { production, projects } from '@/lib/production.svelte';
import ComptesRequis from './ComptesRequis.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Passage obligé avant un nouveau film tant qu’un service manque : l’apprendre après l’écriture coûterait du temps.
// L’écran disparaît dès que tout est prêt, après un clic ou un contrôle automatique.
onDestroy(async () => {
  // Svelte rend encore les anciennes valeurs pendant la destruction.
  await tick();
  if (preparation.bloque) return;
  toast('Tout est prêt. Choisis ta vidéo.');
  document.getElementById('cUrl')?.focus();
});
</script>

<section class="{card} grid w-full gap-4" aria-labelledby="tPreparation">
  <div class="grid gap-1">
    <h2 id="tPreparation" tabindex="-1" class="text-xl font-semibold">Prépare ClipClap avant de créer un film</h2>
    <p class="text-fg-muted">Un film demande trois services : un pour écrire, un pour dessiner, un pour animer. Relie-les une fois, puis ClipClap les vérifie tout seul, sans lancer de génération.{#if projects.list.length} Tes films déjà commencés restent ouverts dans Projets.{/if}</p>
  </div>
  <ComptesRequis principal />
  {#if preparation.dossier}
    <Notice tone="warning" title="Dossier des films à choisir de nouveau">
      <p>ClipClap n’a plus l’autorisation d’écrire dans « {production.outDir?.name} ».</p>
      {#snippet aside()}
        <div class="flex gap-2">
          <Button size="sm" onclick={() => production.chooseOutDir()}><FolderOpen size={16} aria-hidden="true" />Choisir un dossier</Button>
          <Button size="sm" variant="ghost" onclick={() => production.clearOutDir()}>Revenir à Téléchargements</Button>
        </div>
      {/snippet}
    </Notice>
  {/if}
</section>
