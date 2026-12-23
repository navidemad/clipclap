<script lang="ts">
import { fontChoices, marginVChoices, outlineChoices } from '@/lib/mix';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';

import MusicLibrary from './MusicLibrary.svelte';

const scenes = $derived(production.timeline.filter((scene) => repliques(scene.vid).length));
const checked = $derived(scenes.filter((s) => production.dialogues.results[production.urls['video:' + s.n]]?.heard));
const alerts = $derived(checked.filter((s) => production.dialogues.results[production.urls['video:' + s.n]].warning));
const estimated = $derived(scenes.filter((s) => !s.timing));
const mix = $derived(production.mix);
</script>
<section class="grid min-w-0 gap-1 rounded-card border border-border-subtle bg-card p-3 text-sm wrap-anywhere" aria-label="Bilan du montage">
  {#if scenes.length}
    <p>Dialogues vérifiés · {checked.length}/{scenes.length}{#if alerts.length} · <strong class="text-warning">{alerts.length} à réécouter</strong>{/if}</p>
    <p>Temps enregistrés · {scenes.length-estimated.length}/{scenes.length}
    {#if estimated.length}<span class="text-warning"> · Temps estimés pour {estimated.length===1?'la scène':'les scènes'} {estimated.map(s=>s.n).join(', ')}</span>{/if}</p>
  {:else}<p>Aucun dialogue à caler</p>{/if}
  <p class="text-fg-muted">{mix.music&&mix.volume ? (production.state.musicTitle||'Musique '+mix.music.toUpperCase())+' · '+mix.volume+' %'+(mix.duck?' · Volume réduit sous les voix':'')+(mix.fade?' · Fondus':''):'Sans musique ajoutée'}</p>
  <p class="text-fg-muted">Sous-titres {mix.yellow?'jaunes':'blancs'} · {mix.mots?'Mot par mot':'Phrase entière'} · Taille {fontChoices.find(([n])=>n===mix.font)?.[1]} · Contour {outlineChoices.find(([n])=>n===mix.outline)?.[1]} · Position {marginVChoices.find(([n])=>n===mix.marginV)?.[1]}</p>
  {#key production.pkg?.id}<MusicLibrary bilan locale={!!mix.music && !!mix.volume}/>{/key}
</section>
