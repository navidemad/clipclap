<script lang="ts">
import { controleSousTitres } from '@/lib/controles';
import { styleSousTitres } from '@/lib/mix';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';

import MusicLibrary from './MusicLibrary.svelte';

// À l’export, le bilan est déjà connu : il reste replié sous l’action.
const scenes = $derived(production.timeline.filter((scene) => repliques(scene.vid).length));
const checked = $derived(scenes.filter((s) => production.dialogues.results[production.urls['video:' + s.n]]?.heard));
const alerts = $derived(checked.filter((s) => production.dialogues.results[production.urls['video:' + s.n]].warning));
const calage = $derived(controleSousTitres(scenes.map((s) => ({ n: s.n, calage: production.calage(s) }))));
</script>
<details>
<summary class="cursor-pointer text-sm text-link">Réglages du montage</summary>
<section class="mt-2 grid min-w-0 gap-1 rounded-card border border-border-subtle bg-card p-3 text-sm wrap-anywhere" aria-label="Bilan du montage">
  <p class={calage.ton==='attention'?'text-warning':undefined}>{calage.ton==='attention'?'! ':calage.ton==='ok'&&scenes.length?'✓ ':''}{calage.texte}</p>
  {#if checked.length}<p>Dialogues écoutés · {checked.length}/{scenes.length}{#if alerts.length} · <strong class="text-warning">{alerts.length} à réécouter</strong>{/if}</p>{/if}
  <p class="text-fg-muted">{styleSousTitres(production.mix)}</p>
  {#key production.pkg?.id}<MusicLibrary bilan/>{/key}
</section>
</details>
