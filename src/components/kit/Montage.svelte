<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { sentenceStart } from '@/lib/text';
import BibleSerie from '../create/BibleSerie.svelte';
import DialogueCheck from '../DialogueCheck.svelte';
import MixEditor from '../MixEditor.svelte';
import MusicLibrary from '../MusicLibrary.svelte';
import TakeStrip from '../TakeStrip.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import VoiceTrack from '../VoiceTrack.svelte';
import { FILM, sections } from './exemples';
import { motif, name } from './Legendes.svelte';

let sampleTimes = $state([
  { start: 0.2, end: 2.1 },
  { start: 3.1, end: 5.7 },
]);
let demoTake = $state('b');
</script>

<section class="{card} grid gap-5" aria-labelledby="kEdit">
  <h2 id="kEdit" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kEdit}</h2>
  <div class="grid gap-2">{@render motif('Rythme des dialogues')}
    <DialogueCheck demo scenes={[{n:1,dur:6,vid:'RÉPLIQUE 1 — PAUL : "Reviens ici !"'}]}/>
  </div>
  <div class="grid gap-3">{@render motif('Comparer une variante')}
    <div class="grid grid-cols-2 gap-3"><div class="rounded-control bg-input p-3">Image actuelle</div><div class="rounded-control border border-dashed border-border-strong p-3 text-sm text-fg-muted">Variante</div></div>
    <div class="flex gap-2"><Button onclick={()=>toast('Image actuelle gardée')}>Garder l’image actuelle</Button><Button variant="primary" class="ml-auto" onclick={()=>toast('Exemple sans remplacement')}>Utiliser la variante</Button></div>
  </div>
  <div class="grid gap-3">{@render motif('Historique des prises')}
    <div class="grid grid-cols-2 gap-3"><div class="rounded-control bg-input p-3">✓ Prise retenue</div><div class="rounded-control bg-input p-3">Prise précédente</div></div>
    <TakeStrip takes={['b','a']} urls={{b:'/affiche.svg',a:'/icon128.png'}} selected={demoTake} onchoose={id=>demoTake=id}/>
    <Button variant="danger-ghost" class="justify-self-start" onclick={()=>toast('Exemple sans suppression')}>Supprimer la prise affichée</Button>
  </div>
  <div class="grid gap-2">{@render motif('Histoire du film')}
    <p class="text-fg-muted">{sentenceStart('on découvre que la robe a disparu.')}</p>
    <p class="border-l-2 border-accent bg-card-hover pl-2"><strong>Maëlle</strong> · {FILM[0].line}</p>
    <Button size="sm" class="justify-self-start" aria-haspopup="dialog" onclick={()=>toast('Exemple du kit : la consigne s’ouvre dans une fenêtre')}>Consigne pour l’IA, en anglais</Button>
  </div>
  <div class="grid justify-items-start gap-3">
    {@render motif('Sous-titres et coupe')}
    <p class={hint}>Sans dialogue, le téléphone affiche un exemple de sous-titres. Chaque réglage montre le vrai rendu ({@render name('VignetteSousTitre.svelte')}).</p>
    <div class="w-[420px]"><MixEditor demo/></div>
    {@render motif('Musique du film')}
    <div class="w-[420px]"><MusicLibrary demo/></div>
    <BibleSerie demo locked bible={{nom:'La robe volée',episode:2,personnages:'Maëlle, voix grave',faits:'La robe a disparu.',fin:'La porte se ferme.',secrets:'Inès a la clé.',questions:'Qui a la robe ?',signature:'Lumière du soir'}}/>
    {@render motif('Calage à l’écoute')}
    <VoiceTrack demo duration={6} bind:times={sampleTimes}/>
  </div>
</section>
