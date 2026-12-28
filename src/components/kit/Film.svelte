<script lang="ts">
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import { backupLabel, copyFailure, downloadMediaLabel } from '@/lib/delivery';
import { toast } from '@/lib/feedback.svelte';
import { libelleRetour, ongletsDuFilm, stepOf } from '@/lib/filmSteps';
import { filmDuration } from '@/lib/text';
import type { Verification } from '@/lib/verification.svelte';
import BandeImages from '../BandeImages.svelte';
import EtatControle from '../EtatControle.svelte';
import FilmSteps from '../FilmSteps.svelte';
import FilmStrip from '../FilmStrip.svelte';
import FriseTemps from '../FriseTemps.svelte';
import Onglets from '../Onglets.svelte';
import ListeScenes from '../produce/ListeScenes.svelte';
import PropositionControle from '../produce/PropositionControle.svelte';
import SourceParoles from '../produce/SourceParoles.svelte';
import Replique from '../Replique.svelte';
import StepHead from '../StepHead.svelte';
import { card, carteListe, hint, onglet, pastille, sectionHead, segment, segmentGroup } from '../ui';
import ActionMenu from '../ui/ActionMenu.svelte';
import Button from '../ui/Button.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';
import VideoDrop from '../VideoDrop.svelte';
import { FILM, sections } from './exemples';
import { motif, name } from './Legendes.svelte';

let { exempleVerification }: { exempleVerification: Verification } = $props();
let exampleSite = $state('ChatGPT');
let scene = $state(2);
let longScene = $state(2);
let instant = $state(1.5);
let passage = $state(0);
</script>

<section class="{card} grid gap-4" aria-labelledby="kFilm">
  <h2 id="kFilm" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kFilm}</h2>
  <div class="grid justify-items-start gap-4 [&>*:first-child]:justify-self-stretch">
    <div class="grid content-start gap-2">
      {@render motif('Frise du film')}
      <!-- Une frise assez longue pour montrer la navigation. -->
      <FilmStrip shots={[...FILM,...Array.from({length:6},(_,i)=>({...FILM[0],n:i+4,img:i===0?'run' as const:FILM[0].img}))]} bind:selected={longScene} />
      {@render motif('Liste des scènes')}
      <p class={hint}>{@render name('ListeScenes.svelte')} remplace la frise à l’étape Animation : l’état de chaque vidéo s’y lit en toutes lettres.</p>
      <div class="w-(--panneau-etroit)"><ListeScenes shots={FILM.map((shot,i)=>({...shot,image:'/affiche.svg',warning:i===1}))} bind:selected={scene} onpreview={()=>toast('Aperçu TikTok')} /></div>
      {@render motif('Frise du montage')}
      <p class={hint}>Au montage, les scènes sont à l’échelle de leur durée. Clique ou glisse pour déplacer la lecture.</p>
      <FriseTemps demo shots={FILM.map((shot,i)=>({...shot,vid:'ready' as const,image:'/affiche.svg',warning:i===1}))} cues={[{start:0.5,end:4,text:FILM[0].line}]} bind:selected={scene} temps={instant} onaller={t=>instant=t}/>
    </div>
    <div class="grid w-full min-w-0 grid-cols-1 content-start gap-2">
      {@render motif('À vérifier')}
      <div>
        {#each [{ton:'attention',texte:'2 points à voir'},{ton:'cours',texte:'Vérification en cours'},{ton:'ok',texte:'Rien à vérifier'}] as const as controle (controle.ton)}
          <EtatControle {controle} />
        {/each}
        <ul aria-label="Exemple de proposition">
          <PropositionControle verification={exempleVerification} calages={[]} onscene={n=>scene=n} clip={{n:2,title:'La robe volée',expected:6,line:'',url:'/affiche.svg',report:{warnings:[],first:'/affiche.svg'}}}
            proposition={{cle:'video:2',nature:'video',n:2,titre:'Scène 2 · La robe volée',constats:['Vers 2,0 s · Deux badges apparaissent.'],correction:'Un seul badge sur la veste.',sure:true}}/>
        </ul>
      </div>
      {@render motif('Section')}
      <div class="grid max-w-[720px] gap-3">
        <div class={sectionHead}><span class="text-lg font-semibold">Le film</span><span class="grow text-sm text-fg-muted">3 scènes · {filmDuration(22,18,1,3)}</span><Button size="sm" onclick={()=>toast('Aperçu TikTok')}>Aperçu TikTok</Button></div>
        <p class="text-sm text-fg-muted">Le contenu suit sans cadre. Les cartes restent pour ce qui se manipule.</p>
      </div>
      {@render motif('Carte de liste')}
      <article class="{carteListe} flex gap-bloc text-sm">
        <span class="block aspect-[9/16] w-(--colonne-vignette) shrink-0 overflow-hidden rounded-md bg-sunk"><img src="/affiche.svg" alt="" class="size-full object-contain" /></span>
        <span class="grid content-start gap-1"><b>Inès</b><span class="text-fg-muted">Citron vert, la témoin jalouse</span></span>
      </article>
      {@render motif('Copier et sauvegarder')}
      <div class="flex flex-wrap gap-2">
        <Button size="sm" onclick={()=>toast(copyFailure(''))}>{downloadMediaLabel}</Button>
        <Button size="sm" onclick={()=>toast('Exemple de sauvegarde sans écriture sur le disque')}>{backupLabel}</Button>
      </div>
      {@render motif('Étapes du film')}
      <div class="w-full bg-card px-cartes py-1"><FilmSteps current={5} reached={5} counts={{4:'2/2',5:'1/3',6:'0/1',7:'0/3'}} onreview={(index)=>toast('Étape '+(index+1))} /></div>
      <div class="w-full bg-card px-cartes py-1"><FilmSteps current={5} reached={8} counts={{4:'2/2',5:'3/3',6:'1/1',7:'3/3'}} onreview={(index)=>toast('Étape '+(index+1))} /></div>
      {@render motif('Onglets d’étape')}
      <div class="w-full bg-partie px-cartes"><Onglets etape="Visuels" onglets={ongletsDuFilm(5, 5, { counts: {4:'2/2',5:'1/3',6:'0/1'} })} onaller={(cle)=>toast('Onglet '+cle)} /></div>
      <div class="w-full bg-partie px-cartes"><Onglets etape="Montage" onglets={ongletsDuFilm(9, 9, { aVerifier: 8 })} onaller={(cle)=>toast('Onglet '+cle)} /></div>
      {@render motif('Onglets dans une carte')}
      <div class="{segmentGroup} justify-self-start"><span class={onglet}>Histoire</span><span class={onglet} aria-current="step">Scène 1</span></div>
      {@render motif('Retour au travail')}
      <div class="flex flex-wrap gap-controle">
        {#each [libelleRetour(stepOf('Images'), true), libelleRetour(stepOf('Vidéos')), libelleRetour(stepOf('Montage'))] as retour (retour)}<Button size="sm" onclick={()=>toast('Exemple du kit')}><ArrowLeft size={16} aria-hidden="true" />{retour}</Button>{/each}
      </div>
      {@render motif('Bande d’images')}
      <BandeImages label="Exemple de bande" precision="miniature comprise">
        {#snippet entete()}<span class={hint}>Molette, flèches du clavier ou boutons</span>{/snippet}
        {#each [1, 2, 3, 4, 5, 6, 7, 8, 9] as n (n)}<figure class="grid w-34 gap-1 text-xs"><img src="/affiche.svg" alt="" class="aspect-[9/16] w-full rounded-md bg-sunk object-contain" /><figcaption>Scène {n}</figcaption></figure>{/each}
      </BandeImages>
      {@render motif('Storyboard')}
      <p class={hint}>{@render name('StoryboardDialog.svelte')} : image, répliques et bande des scènes, dans une grande fenêtre.</p>
      {@render motif('Réplique')}
      <Replique nom="Maëlle" texte="Qui a pris ma robe ?" couleur="var(--color-accent)" />
      <Replique seule nom="Maëlle" texte="La même, une fois son personnage choisi." couleur="var(--color-accent)" />
      <Replique nom="" texte="Une voix que ClipClap n’a pas reconnue." />
      {@render motif('Répliques de la source')}
      <div class="w-full"><SourceParoles brouillon={{transcript:'Qui a pris ma robe ?\nPas moi.',tsource:'Sous-titres TikTok (fr)',sourceCues:[{start:0,end:3,text:'Qui a pris ma robe ?'},{start:65,end:67,text:'Pas moi.'}]}} instant={passage} onaller={(s)=>passage=s} /></div>
      {@render motif('En-tête d’étape')}
      <div class="w-full">
        <StepHead title="Génère les images de départ" sub="4 générations sur ChatGPT · Durée variable selon le service.">
          <Button size="sm" variant="primary" onclick={()=>toast('Exemple du kit')}>Générer 3 images</Button>
          {#snippet rappel()}<span class="font-semibold text-warning">Copie à terminer</span>{/snippet}
        </StepHead>
      </div>
      {@render motif('Sélecteur segmenté')}
      <div class="justify-self-start">
        <div class={segmentGroup} role="group" aria-label="Service">
          {#each ['Claude', 'ChatGPT', 'Grok'] as site (site)}
            <button type="button" class={segment} aria-pressed={exampleSite === site} onclick={() => exampleSite = site}>{site}</button>
          {/each}
        </div>
      </div>
    </div>
  </div>
  <div class="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] items-start gap-6">
    <div class="grid content-start gap-2">
      {@render motif('Vignette 9:16')}
      <div class="flex gap-3">
        <div class="grid aspect-[9/16] w-24 place-items-center rounded-md border-2 border-dashed border-border-strong bg-sunk text-center text-xs text-fg-muted">Image<br />à venir</div>
        <div class="relative aspect-[9/16] w-24 overflow-hidden rounded-md bg-linear-to-b from-link to-sunk">
          <span class="absolute bottom-2 left-2 {pastille} bg-sunk/85 text-fg">Voir</span>
        </div>
      </div>
      <p class={hint}>{@render name('Thumb.svelte')}</p>
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Menu « ⋯ »')}
      <div class="flex items-center gap-2">
        <Button size="sm">Générer</Button>
        <ActionMenu label="Image de départ, scène 1">
          {#each ['Télécharger','Comparer une variante','Copier la consigne','Remplacer par un fichier'] as action (action)}
            <button type="button" role="menuitem" tabindex="-1" class="rounded-sm px-3 py-2 text-left text-xs hover:bg-card-hover" onclick={()=>toast('Exemple du kit')}>{action}</button>
          {/each}
        </ActionMenu>
      </div>
      {@render motif('Actions d’un visuel')}
      <div class="grid w-64 gap-2">
        {#each ['Refaire','Télécharger'] as action (action)}<Button size="sm" onclick={()=>toast('Exemple du kit')}>{action}</Button>{/each}
      </div>
      <p class={hint}>{@render name('JobActions.svelte')} : le menu sous une vignette, des boutons à côté d’un grand visuel.</p>
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Carte d’une planche')}
      <div class="{carteListe} grid w-64 gap-bloc">
        <div class="relative mt-bloc">
          <img src="/affiche.svg" alt="" class="aspect-[9/16] w-full rounded-lg border border-dashed border-border-strong bg-input object-contain" />
          <div class="absolute inset-x-0 top-0 flex -translate-y-1/2 justify-center"><span class="flex rounded-full bg-card"><StatusBadge status="ready" /></span></div>
        </div>
        <div class="grid gap-1"><b class="font-semibold">Maëlle</b><p class="text-xs text-fg-muted">Framboise, la mariée trahie, adulte, femme</p></div>
        <div class="grid gap-controle">
          {#each ['Refaire','Télécharger'] as action (action)}<Button size="sm" align="start" fullWidth onclick={()=>toast('Exemple du kit')}>{action}</Button>{/each}
        </div>
      </div>
      <p class={hint}>{@render name('SheetList.svelte')} : l’état sur le bord de l’image, la description toujours là, un bouton par ligne.</p>
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Zone de dépôt')}
      <VideoDrop onfile={() => toast('Exemple du kit, sans importer la vidéo')} />
    </div>
  </div>
</section>
