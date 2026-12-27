<script lang="ts">
import { controleSousTitres } from '@/lib/controles';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';

// À l’export, rien ne s’affiche tant que tout va bien : seulement ce qui se corrige encore au montage.
const scenes = $derived(production.timeline.filter((scene) => repliques(scene.vid).length));
const calage = $derived(controleSousTitres(scenes.map((s) => ({ n: s.n, calage: production.calage(s) }))));
const reecouter = $derived(scenes.filter((s) => production.dialogues.results[production.urls[`video:${s.n}`]]?.warning).length);
</script>

{#if calage.ton === 'attention' || reecouter}
  <div class="grid gap-1 text-sm text-warning" role="group" aria-label="À corriger au montage">
    {#if calage.ton === 'attention'}<p>! {calage.texte}</p>{/if}
    {#if reecouter}<p>! {reecouter} dialogue{reecouter > 1 ? 's' : ''} à réécouter</p>{/if}
  </div>
{/if}
