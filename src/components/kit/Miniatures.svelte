<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import { AtelierFilm } from '@/lib/atelier.svelte';
import { toast } from '@/lib/feedback.svelte';
import { texteEcrit } from '@/lib/thumbnail';
import ChoixVue from '../miniatures/ChoixVue.svelte';
import Comparer from '../miniatures/Comparer.svelte';
import IdeeAffiche from '../miniatures/IdeeAffiche.svelte';
import Numerotation from '../miniatures/Numerotation.svelte';
import Plateau from '../miniatures/Plateau.svelte';
import Versions from '../miniatures/Versions.svelte';
import { type Vue } from '../miniatures/versions';
import ExempleMiniature from '../produce/ExempleMiniature.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import { sections } from './exemples';
import { motif } from './Legendes.svelte';

// Aucun film ne porte cette clé : les réglages d’exemple ne s’enregistrent nulle part.
const demoAtelier = new AtelierFilm('kit');
demoAtelier.lire({
  title: 'La robe volée',
  part: '12',
  episode: '2',
  style: 'ice',
  badge: 'short',
  moment: '',
  idee: 'Cintre géant, lettres en soie déchirée.',
  refs: [],
});
const demoVersions = (['classic', 'ice', 'fire'] as const).map((style, i) => ({
  cle: style,
  nom: `Version ${i + 1}`,
  titre: { ...demoAtelier.cover, style },
}));
let demoVersion = $state<string>('ice');
let demoVue = $state<Vue>('tiktok');
</script>

<section class="{card} grid gap-3" aria-labelledby="kCover">
  <h2 id="kCover" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kCover}</h2>
  {@render motif('Miniature TikTok')}
  {@render motif('Studio de miniatures')}
  {@render motif('Choix de la miniature')}
  <div class="grid max-w-xl grid-cols-3 gap-cartes">
    {#each [1, 2, 3] as n (n)}
      <div class="grid content-start gap-2 text-sm"><b>Proposition {n}</b><span class="block aspect-[9/16] overflow-hidden rounded-md bg-sunk"><ExempleMiniature /></span><Button size="sm" onclick={()=>toast('Exemple du kit')}><Check size={16} aria-hidden="true" />Choisir celle-ci</Button></div>
    {/each}
  </div>
  <p class={hint}>L’affiche en grand, ses versions au-dessus, ses réglages à droite. La coche indique la version affichée.</p>
  <div class="justify-self-start"><ChoixVue bind:vue={demoVue} /></div>
  {#if demoVue === 'comparer'}
    <Comparer versions={demoVersions} attendues={[{ nom: 'Nouvelle version', texte: 'ChatGPT dessine…', active: true }]} choisie={demoVersion} onchoisir={(cle) => (demoVersion = cle)} />
  {:else}
    <div class="grid h-[680px] grid-rows-[auto_minmax(0,1fr)] gap-bloc">
      <Versions versions={demoVersions} choisie={demoVersion} onchoisir={(cle) => (demoVersion = cle)} />
      <Plateau version={demoVersions.find((v) => v.cle === demoVersion) ?? demoVersions[0]} legende="La robe volée"><p class={hint}>Ici, ce qu’on peut faire de cette version.</p></Plateau>
    </div>
  {/if}
  <p class={hint}>Prochaine version : ChatGPT écrira {Object.values(texteEcrit(demoAtelier.cover)).filter(Boolean).join(' et ')}.</p>
  <div class="grid grid-cols-2 items-start gap-sections"><Numerotation atelier={demoAtelier} suite /><IdeeAffiche atelier={demoAtelier} /></div>
</section>
