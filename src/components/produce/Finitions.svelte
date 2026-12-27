<script lang="ts">
import type { ComponentProps } from 'svelte';
import { repliques, type Scene } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import DialogueCheck from '../DialogueCheck.svelte';
import QualityReview from '../QualityReview.svelte';
import { sectionHead } from '../ui';

// Sous le film, dans Produire : le rythme des dialogues, le calage et le contrôle des vidéos déjà reçues.
// Au montage, les mêmes contrôles passent en tête, dans `Verifications`.
type Props = Omit<ComponentProps<typeof QualityReview>, 'lignes'> & { scenes: Scene[]; rythme: boolean; controle: boolean };
let { scenes, rythme, controle, ...revue }: Props = $props();
const pending = $derived(production.timeline.some((s) => production.ready[`video:${s.n}`] && !s.timing && repliques(s.vid).length > 0));
</script>
<section class="col-start-1 grid min-w-0 gap-bloc" aria-labelledby="tFinish">
  <h2 id="tFinish" class="{sectionHead} text-lg font-semibold">Finitions</h2>
  <DialogueCheck {scenes} showRhythm={rythme} {pending}/>
  {#if controle}
    <QualityReview {...revue}/>
    {#if revue.clips.some(c=>c.url && c.line)}
      <p class="text-xs text-fg-muted">Pour le calage et la vérification des dialogues, ClipClap écoute le français sur ton ordinateur. La première écoute télécharge le modèle.</p>
    {/if}
  {/if}
</section>
