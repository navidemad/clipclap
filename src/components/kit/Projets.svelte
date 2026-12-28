<script lang="ts">
import { toast } from '@/lib/feedback.svelte';
import { type SerieStudio } from '@/lib/lignesProjets.svelte';
import { type Suites, suites } from '@/lib/suites';
import ARegler from '../ARegler.svelte';
import AvantSuppression from '../AvantSuppression.svelte';
import EmptyProjects from '../EmptyProjects.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import ProjectCard from '../ProjectCard.svelte';
import SerieLigne from '../SerieLigne.svelte';
import SuitesRemplacement from '../SuitesRemplacement.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import { motif, name } from './Legendes.svelte';

let generation: GenerationDialog;
const suitesDemo = suites(
  'char:INES',
  [
    { group: 'scene', kind: 'image', n: 1, out: 'scene:1', refs: ['char:INES'] },
    { group: 'scene', kind: 'video', n: 1, out: 'video:1', refs: ['scene:1'] },
  ],
  { 'scene:1': true, 'video:1': true },
) as Suites;
let batch: GenerationDialog;
const serieDemo: SerieStudio = {
  cle: 'kit',
  nom: 'Le garage de Tino',
  episodes: [1, 2, 3].map((episode) => {
    const status = episode === 3 ? 'Adaptation · proposition à relire' : 'Film prêt';
    const p = {
      key: `draft:serie-${episode}`,
      title: `Épisode ${episode}`,
      origin: 'Vidéo',
      status,
      at: episode,
      serie: { episode },
      publie: episode === 1 ? 1 : undefined,
    };
    return { p, loaded: false, avancement: status, status };
  }),
};
</script>

{@render motif('Projet')}
<ul class="flex gap-cartes">
  <ProjectCard project={{key:'draft:kit',title:'La Robe Volée',origin:'Vidéo',status:'Production · 1 vidéo sur 3',cout:'1,20 $US + abonnements',at:0}} status="Production · 1 vidéo sur 3"
    onopen={()=>toast('Exemple de projet')} onaction={()=>toast('Exemple du kit, sans modifier tes projets')} />
  <ProjectCard project={{key:'draft:kit-publie',title:'Le garage de Tino',origin:'Vidéo',status:'Film prêt',publie:new Date(2026, 11, 27).getTime(),at:0}} status="Film prêt"
    onopen={()=>toast('Exemple de projet')} onaction={()=>toast('Exemple du kit, sans modifier tes projets')} />
</ul>
{@render motif('Série')}
<p class={hint}>« Relier à une autre vidéo » et « Changer l’ordre » ouvrent {@render name('RelierVideos.svelte')}.</p>
<SerieLigne serie={serieDemo} onopen={()=>toast('Exemple de série')} onrename={()=>toast('Exemple du kit, sans modifier tes projets')} onordre={()=>toast('Exemple du kit, sans modifier tes projets')} onaction={()=>toast('Exemple du kit, sans modifier tes projets')} />
{@render motif('Avant une suppression')}
<div class="max-w-lg"><AvantSuppression nom="Le garage de Tino" detail={{
  supprime: ['Le projet : son scénario, ses réglages et son avancement.', 'Les images et les vidéos gardées dans ClipClap.'],
  reste: ['Le MP4 du film et les fichiers déjà copiés.'],
  dossier: 'Téléchargements/Studio/Le garage de Tino',
  film: 'kit',
}} /></div>
{@render motif('Projets à venir')}
<div class="w-64 bg-surface p-3"><EmptyProjects /></div>
{@render motif('Nouvelle génération')}
<div><Button onclick={()=>generation.open()}>Refaire la vidéo</Button></div>
<div><Button onclick={()=>batch.open()}>Générer les images et la miniature</Button> <span class={hint}>13 générations sur ChatGPT · Durée variable selon le service.</span></div>
<GenerationDialog bind:this={batch} parallele anticiper count={13} label="Générer les images et la miniature" video={false} ready={false} pending={false} onconfirm={()=>toast('Exemple, aucune demande envoyée.')} />
<GenerationDialog bind:this={generation} label="Vidéo, scène 2" video ready pending={false} onconfirm={()=>toast('Exemple, aucune demande envoyée.')} />
{@render motif('Conséquences d’un remplacement')}
<p class={hint}>Avant une génération, un fichier ajouté, une prise ou une variante, quand le film dépend de l’image.</p>
<div class="grid max-w-md gap-2 text-sm"><SuitesRemplacement suite={suitesDemo} /></div>
{@render motif('Badge à régler')}
<div class="flex"><ARegler count={2} onopen={()=>toast('Exemple du kit : ClipClap ouvre la première tâche à régler')} /></div>
{@render motif('Infobulle')}
<p class={hint}>Survole « Comptes » dans le rail de ClipClap pour lire ce qu’il reste à relier.</p>
