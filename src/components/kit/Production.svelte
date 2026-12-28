<script lang="ts">
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { toast } from '@/lib/feedback.svelte';
import { type Job, production } from '@/lib/production.svelte';
import type { Verification } from '@/lib/verification.svelte';
import AvisImage from '../AvisImage.svelte';
import ConfirmationMagi from '../ConfirmationMagi.svelte';
import RelectureHistoire from '../create/RelectureHistoire.svelte';
import ScenesTropPleines from '../create/ScenesTropPleines.svelte';
import AlerteScene from '../produce/AlerteScene.svelte';
import AttenteIA from '../produce/AttenteIA.svelte';
import ComparerTexte from '../produce/ComparerTexte.svelte';
import EnvoiTelephone from '../produce/EnvoiTelephone.svelte';
import Essai from '../produce/Essai.svelte';
import PromptMagi from '../produce/PromptMagi.svelte';
import PublierTikTok from '../produce/PublierTikTok.svelte';
import RefaireVideo from '../produce/RefaireVideo.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import { motif, name } from './Legendes.svelte';

let { exempleVerification }: { exempleVerification: Verification } = $props();
let refaire = $state<RefaireVideo>();
const videoExemple: Job = {
  id: 'vid:1',
  group: 'scene',
  n: 1,
  lane: 'grok',
  kind: 'video',
  label: 'Vidéo, scène 1',
  prompt: '',
  refs: [],
  out: 'video:1',
  file: '',
  duration: 6,
};
</script>

{@render motif('Scène en animation')}
<p class={hint}>{@render name('SceneAnimation.svelte')} montre la scène choisie à l’étape Animation : la vidéo en grand, puis sa fiche. Une vidéo signalée y montre son alerte, avec le passage à regarder et deux réponses.</p>
<AlerteScene verification={exempleVerification} onlire={(t)=>toast(`Exemple du kit, lecture à ${t} s`)} suivante={2} onrefaire={()=>toast('Exemple du kit, sans génération')}
  clip={{n:1,title:'La robe volée',expected:6,line:'',url:'/affiche.svg',report:{warnings:['L’image change d’un coup vers 1,6 s et 4,4 s. Vérifie les personnages, les objets et le décor.']}}} />
{@render motif('Refaire une vidéo')}
<p class={hint}>{@render name('RefaireVideo.svelte')} est le seul endroit où une vidéo se refait. Chaque choix dit ce qu’il change et quand on paie.</p>
<div class="flex"><Button aria-haspopup="dialog" onclick={() => refaire?.open()}><RefreshCw size={16} aria-hidden="true" />Refaire la vidéo</Button></div>
<RefaireVideo bind:this={refaire} job={videoExemple} verification={exempleVerification} />
{@render motif('Retouche par l’IA')}
<p class={hint}>L’IA ne remplace jamais un texte : le créateur compare, puis accepte ou garde le sien.</p>
<AttenteIA titre="Claude prépare une proposition" depuis={Date.now()} onarreter={()=>toast('Exemple du kit, rien à arrêter')} />
<ComparerTexte auteur="Claude" changements="Inès pose le marteau avant de parler."
  avant="CLIP: INÈS raises a hammer above the crate and speaks." apres="CLIP: INÈS puts the hammer down on the crate and speaks." />
{@render motif('Essai d’une scène')}
<ul class="grid grid-cols-3 gap-controle">
  <Essai essai={{n:1,titre:'La robe volée',duree:6,apprend:['si les voix te plaisent','si le début donne envie de rester'],conseille:true}} job={{ id: 'vid:1', group: 'scene', n: 1, lane: 'grok', kind: 'video', label: 'Vidéo, scène 1', prompt: '', refs: [], out: 'video:1', file: '' }} prix={0.6} onselect={()=>{}} />
</ul>
{@render motif('Consigne vidéo')}
<PromptMagi n={1} />
{@render motif('Publier sur TikTok')}
<PublierTikTok />
{@render motif('Envoi vers le téléphone')}
<div class="w-[420px]"><EnvoiTelephone projet="kit" /></div>
{@render motif('Relecture des images')}
<AvisImage job={{ id: 'img:1', group: 'scene', n: 1, lane: 'gpt', kind: 'image', label: 'Image de départ, scène 1', prompt: '', refs: [], out: 'scene:1', file: '' }}
  demo={{ verdict: 'refaire', raison: 'La plaque est foncée, alors qu’elle est claire dans la scène suivante.', correction: 'La plaque est en bois clair, avec des lettres noires. Garde les poses.' }} />
{@render motif('Relecture de l’histoire')}
<RelectureHistoire auteur="Claude" disabled={false} onappliquer={(r) => toast(`Exemple du kit, ${r.length} retouches choisies`)} relecture={{
  avis: 'La plaque cassée qui devient une pancarte marche très bien. Il reste deux scènes à retoucher.',
  retouches: [
    { titre: 'Scène 5 trop chargée', pourquoi: 'Trois gestes importants dans un seul plan : la vidéo risque de rater.', demande: 'Scène 5, 15 s. Garde seulement la réparation.' },
    { titre: 'Scène 8 : Tino parle en dormant', pourquoi: 'L’image contredit la voix.', demande: 'Scène 8, 6 s. Tino murmure, puis s’endort.' },
  ],
}} />
{@render motif('Scène trop pleine')}
<ScenesTropPleines auteur="Claude" disabled={false} onalleger={() => toast('Exemple du kit, aucune demande envoyée.')} scenes={[{ scene: 3, duree: 10, paroles: 9 }]} />
{@render motif('Prix d’une vidéo payante')}
<div class="flex"><Button onclick={() => { production.aConfirmer = { titre: 'Trois vidéos', moteur: 'wan', definition: '720p', taches: [1, 2, 3].map(n => ({ id: 'vid:'+n, group: 'scene', n, lane: 'grok', kind: 'video', label: 'Vidéo, scène '+n, prompt: '', refs: [], duration: 6, out: 'video:'+n, file: '' })), lancer: () => toast('Exemple, aucune demande envoyée.') }; }}>Voir la confirmation du prix</Button></div>
<ConfirmationMagi />
