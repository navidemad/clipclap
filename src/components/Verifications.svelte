<script lang="ts">
import type { ComponentProps } from 'svelte';
import { bilanControles, controleDialogues, controleSousTitres, controleVideos } from '@/lib/controles';
import { repliques } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import DialogueCheck from './DialogueCheck.svelte';
import EtatControle from './EtatControle.svelte';
import QualityReview from './QualityReview.svelte';
import { hint, sectionHead } from './ui';

// « À vérifier », en tête du montage : ce qui reste à faire avant l’export, un sujet par ligne.
let props: Omit<ComponentProps<typeof QualityReview>, 'lignes'> = $props();
const parlantes = $derived(production.timeline.filter((s) => repliques(s.vid).length));
const sousTitres = $derived(controleSousTitres(parlantes.map((s) => ({ n: s.n, calage: production.calage(s) }))));
const dialogues = $derived(controleDialogues(props.clips));
const bilan = $derived(bilanControles([...(dialogues ? [dialogues] : []), sousTitres, controleVideos(props.clips)]));
const calables = $derived(parlantes.some((s) => production.ready[`video:${s.n}`] && !s.timing));
</script>
<section class="grid min-w-0" aria-labelledby="tVerifier">
  <div class={sectionHead}>
    <h2 id="tVerifier" class="grow text-lg font-semibold">À vérifier</h2>
    <EtatControle controle={bilan} />
  </div>
  <QualityReview {...props} lignes />
  <DialogueCheck scenes={[]} showRhythm={false} pending={calables} controle={sousTitres} />
  {#if parlantes.length}
    <p class="{hint} pt-2">Pour le calage et la vérification des dialogues, ClipClap écoute le français sur ton ordinateur. La première écoute télécharge le modèle.</p>
  {/if}
</section>
