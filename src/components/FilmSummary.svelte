<script lang="ts">
import { fontChoices, marginVChoices, outlineChoices } from '@/lib/mix';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';

import MusicLibrary from './MusicLibrary.svelte';

/** À l’export, le bilan est déjà connu : il reste replié sous l’action. */
let { replie = false }: { replie?: boolean } = $props();
const scenes = $derived(production.timeline.filter((scene) => repliques(scene.vid).length));
const checked = $derived(scenes.filter((s) => production.dialogues.results[production.urls['video:' + s.n]]?.heard));
const alerts = $derived(checked.filter((s) => production.dialogues.results[production.urls['video:' + s.n]].warning));
const estimated = $derived(scenes.filter((s) => production.calage(s) === 'estime'));
const listening = $derived(scenes.some((s) => production.calage(s) === 'ecoute'));
const mix = $derived(production.mix);
</script>
{#snippet bilan()}
<section class="grid min-w-0 gap-1 rounded-card border border-border-subtle bg-card p-3 text-sm wrap-anywhere" aria-label="Bilan du montage">
  {#if scenes.length}
    {#if listening}<p>Sous-titres · écoute des voix en cours</p>
    {:else if estimated.length}<p class="text-warning">! Sous-titres à vérifier · voix non repérée dans {estimated.length===1?'la scène':'les scènes'} {estimated.map(s=>s.n).join(', ')}</p>
    {:else}<p>✓ Sous-titres calés sur les voix</p>{/if}
    {#if checked.length}<p>Dialogues écoutés · {checked.length}/{scenes.length}{#if alerts.length} · <strong class="text-warning">{alerts.length} à réécouter</strong>{/if}</p>{/if}
  {:else}<p>Aucun dialogue à caler</p>{/if}
  <p class="text-fg-muted">{mix.music&&mix.volume ? (production.state.musicTitle||'Musique '+mix.music.toUpperCase())+' · '+mix.volume+' %'+(mix.duck?' · Volume réduit sous les voix':'')+(mix.fade?' · Fondus':''):'Sans musique ajoutée'}</p>
  <p class="text-fg-muted">Sous-titres {mix.yellow?'jaunes':'blancs'} · {mix.mots?'Mot par mot':'Phrase entière'} · Taille {fontChoices.find(([n])=>n===mix.font)?.[1]} · Contour {outlineChoices.find(([n])=>n===mix.outline)?.[1]} · Position {marginVChoices.find(([n])=>n===mix.marginV)?.[1]}</p>
  {#key production.pkg?.id}<MusicLibrary bilan locale={!!mix.music && !!mix.volume}/>{/key}
</section>
{/snippet}
{#if replie}
  <details>
    <summary class="cursor-pointer text-sm text-link">Réglages du montage</summary>
    <div class="mt-2">{@render bilan()}</div>
  </details>
{:else}{@render bilan()}{/if}
