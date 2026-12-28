<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import BibleSerie from './create/BibleSerie.svelte';
import ChoixDuree from './create/ChoixDuree.svelte';
import ChoixTon from './create/ChoixTon.svelte';
import EtapeDemande from './create/EtapeDemande.svelte';
import SuiteEcrans from './create/SuiteEcrans.svelte';
import VoiceTrack from './VoiceTrack.svelte';

let sampleTimes = $state([
  { start: 0.2, end: 2.1 },
  { start: 3.1, end: 5.7 },
]);

import FolderOpen from '@lucide/svelte/icons/folder-open';
import Plus from '@lucide/svelte/icons/plus';
import GenerationDialog from './GenerationDialog.svelte';
import ActionMenu from './ui/ActionMenu.svelte';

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

import BandeImages from './BandeImages.svelte';
import DialogueCheck from './DialogueCheck.svelte';
import LigneControle from './LigneControle.svelte';
import MarqueIA from './MarqueIA.svelte';
import MixEditor from './MixEditor.svelte';
import MusicLibrary from './MusicLibrary.svelte';
import Replique from './Replique.svelte';
import SuitesRemplacement from './SuitesRemplacement.svelte';
import TakeStrip from './TakeStrip.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';
import Switch from './ui/Switch.svelte';

// Classes entières : Tailwind ne construit que ce qu’il lit dans le code.
const ECHELLE = ['w-1', 'w-2', 'w-3', 'w-4', 'w-5', 'w-6', 'w-8', 'w-10', 'w-12'];
const ROLES = [
  ['w-controle', 'controle', '8 px', 'dans un contrôle : icône et texte, boutons d’une rangée'],
  ['w-bloc', 'bloc', '12 px', 'dans une carte ou une section'],
  ['w-cartes', 'cartes', '20 px', 'entre cartes et colonnes, marge intérieure d’une carte'],
  ['w-sections', 'sections', '24 px', 'entre sections sans cadre'],
  ['w-page', 'page', '20 px', 'marge de page'],
];
const PANNEAUX = [
  ['w-(--colonne-vignette)', 'colonne-vignette', '72 px, vignette à côté de son texte'],
  ['w-(--panneau-fixe)', 'panneau-fixe', '240 px, menu ou lecteur d’appoint'],
  ['w-(--panneau-etroit)', 'panneau-etroit', '300 à 420 px, liste ou lecture'],
  ['w-(--panneau-large)', 'panneau-large', '336 à 520 px, inspecteur ou réglages'],
];
const sections = {
  kAdapt: 'Adaptation',
  kCover: 'Illustration',
  kBrand: 'Marque',
  kColors: 'Couleurs',
  kType: 'Typographie',
  kSpace: 'Espacements et largeurs',
  kProjects: 'Projets et comptes',
  kControls: 'Commandes',
  kBtn: 'Boutons',
  kField: 'Champs',
  kState: 'États',
  kLoading: 'Ouverture des projets',
  kFilm: 'Le film',
  kPills: 'Pastilles et progression',
  kMore: 'Repliables, dialogue, message',
  kTik: 'Aperçu TikTok',
  kEdit: 'Scénario et montage',
};
const demoStart = Date.now() - 15000;
let exampleSite = $state('ChatGPT');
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
let exampleLog = $state<Entry[]>([
  { at: new Date().setHours(13, 31), text: 'Vidéo, scène 2. Grok n’a pas rendu la vidéo en 15 min.', error: true },
  { at: new Date().setHours(13, 14), text: 'Scénario importé · La Robe Volée' },
]);
const demoRadar = {
  video: '7700000000000000001',
  auteur: 'demo',
  duree: 85,
  legende: 'La fraise se venge (partie 2)',
  vues: 205_200,
  heures: 8,
} as Ligne;
const parties = [1, 2, 3].map((numero) => ({
  numero,
  ligne: {
    ...demoRadar,
    video: String(7700000000000000001n + BigInt(numero)),
    publication: '2026-12-20T10:00:00.000Z',
    vues: 90_000 * numero,
  },
}));
const serieRadar = {
  cle: 'demo',
  nom: 'La revanche de Fraise',
  auteur: 'demo',
  episodes: parties,
  vues: 180_000,
  tenue: { fois: 1.6, age: 24, de: parties[0], a: parties[2] },
  debut: false,
  active: true,
} satisfies Serie;
let keepImages = $state(false);
let moteurChoisi = $state<'grok' | 'wan' | 'magi'>('grok');
let attached = $state(true);
const cleDemo = {
  etat: async () => ({ cle: false }),
  enregistrer: async () => {},
  oublier: async () => {},
  estimer: async () => ({ usd: 0.48 }),
};

import Settings from '@lucide/svelte/icons/settings';
import { AtelierFilm } from '@/lib/atelier.svelte';
import { COULEUR_HORS_CHAMP } from '@/lib/couleurs';
import { type Ecran, parcoursDe } from '@/lib/creation';
import { backupLabel, copyFailure, downloadMediaLabel } from '@/lib/delivery';
import { type Entry, toast } from '@/lib/feedback.svelte';
import type { SerieStudio } from '@/lib/lignesProjets.svelte';
import { defaultMix } from '@/lib/mix';
import { groupesMots } from '@/lib/motsSousTitres';
import { production } from '@/lib/production.svelte';
import { foisTexte, type Ligne, TENDANCES, type Tendance } from '@/lib/radar';
import type { Serie } from '@/lib/radarSeries';
import { conseiller } from '@/lib/recommandation';
import { STATES, type StateKey } from '@/lib/states';
import { type Suites, suites } from '@/lib/suites';
import { siteName } from '@/lib/tabs';
import { deNom, filmDuration, sentenceStart } from '@/lib/text';
import { Verification } from '@/lib/verification.svelte';
import { VisualReview } from '@/lib/visual.svelte';
import AccountGuide from './AccountGuide.svelte';
import Adaptation from './Adaptation.svelte';
import AppVersion from './AppVersion.svelte';
import ARegler from './ARegler.svelte';
import AvisImage from './AvisImage.svelte';
import Brand from './Brand.svelte';
import CarteChoix from './CarteChoix.svelte';
import CarteService from './CarteService.svelte';
import CharacterIdeas from './CharacterIdeas.svelte';
import CleHiggsfield from './CleHiggsfield.svelte';
import ConfidentialiteGrok from './ConfidentialiteGrok.svelte';
import ConfirmationMagi from './ConfirmationMagi.svelte';
import RelectureHistoire from './create/RelectureHistoire.svelte';
import EmptyProjects from './EmptyProjects.svelte';
/* Kit UI du studio : chaque composant et motif de DESIGN.md, rendu avec les vraies classes (ui.ts),
   les vrais jetons (theme.css) et les vrais composants. Sert à vérifier un changement de thème et à
   montrer aux agents ce qu'il faut réutiliser. */
import FilmSteps from './FilmSteps.svelte';
import FilmStrip from './FilmStrip.svelte';
import FriseTemps from './FriseTemps.svelte';
import ImportDialog from './ImportDialog.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';
import MediaProgress from './MediaProgress.svelte';
import ChoixVue from './miniatures/ChoixVue.svelte';
import Comparer from './miniatures/Comparer.svelte';
import IdeeAffiche from './miniatures/IdeeAffiche.svelte';
import Numerotation from './miniatures/Numerotation.svelte';
import Plateau from './miniatures/Plateau.svelte';
import Versions from './miniatures/Versions.svelte';
import type { Vue } from './miniatures/versions';
import Onglets from './Onglets.svelte';
import OuvertureImpossible from './OuvertureImpossible.svelte';
import PhonePreview from './PhonePreview.svelte';
import ProjectCard from './ProjectCard.svelte';
import AlerteScene from './produce/AlerteScene.svelte';
import AttenteIA from './produce/AttenteIA.svelte';
import ComparerTexte from './produce/ComparerTexte.svelte';
import EnvoiTelephone from './produce/EnvoiTelephone.svelte';
import Essai from './produce/Essai.svelte';
import ExempleMiniature from './produce/ExempleMiniature.svelte';
import PromptMagi from './produce/PromptMagi.svelte';
import PropositionControle from './produce/PropositionControle.svelte';
import PublierTikTok from './produce/PublierTikTok.svelte';
import SourceParoles from './produce/SourceParoles.svelte';
import TempsRestant from './produce/TempsRestant.svelte';
import VueImages from './produce/VueImages.svelte';
import QualityReview from './QualityReview.svelte';
import RailFilm from './RailFilm.svelte';
import RailIntitule from './RailIntitule.svelte';
import Accroche from './radar/Accroche.svelte';
import Adapter from './radar/Adapter.svelte';
import Avertissements from './radar/Avertissements.svelte';
import CarteSerie from './radar/CarteSerie.svelte';
import Jauge from './radar/Jauge.svelte';
import Nouvelle from './radar/Nouvelle.svelte';
import Origine from './radar/Origine.svelte';
import Pepite from './radar/Pepite.svelte';
import Sortie from './radar/Sortie.svelte';
import Sparkline from './radar/Sparkline.svelte';
import TendanceBadge from './radar/TendanceBadge.svelte';
import SerieLigne from './SerieLigne.svelte';
import SettingsNav, { type SettingsSection } from './SettingsNav.svelte';
import StepHead from './StepHead.svelte';
import Storyboard from './Storyboard.svelte';
import Toast from './Toast.svelte';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import {
  card,
  carteListe,
  dialogActions,
  field,
  fieldInline,
  hint,
  label,
  lienIcone,
  onglet,
  pastille,
  puce,
  sectionHead,
  segment,
  segmentGroup,
  voletTitre,
} from './ui';
import EditSection from './ui/EditSection.svelte';
import StatusBadge from './ui/StatusBadge.svelte';
import VideoDrop from './VideoDrop.svelte';
import WritingProgress from './WritingProgress.svelte';

const COLORS: [string, string][] = [
  ['app', 'fond de page'],
  ['sunk', 'creux'],
  ['input', 'champ'],
  ['surface', 'surface de navigation'],
  ['card', 'carte'],
  ['card-hover', 'carte survolée'],
  ['raised', 'dialogues'],
  ['border-subtle', 'contour discret'],
  ['border-strong', 'traits'],
  ['border-field', 'contour des champs'],
  ['fg', 'texte'],
  ['fg-muted', 'texte secondaire'],
  ['fg-subtle', 'texte discret'],
  ['link', 'liens, focus'],
  ['accent', 'sélection'],
  ['accent-hover', 'sélection survolée'],
  ['accent-soft', 'sélection douce'],
  ['spark', 'étincelle, contour du style'],
  ['on-accent', 'texte sur accent'],
  ['disabled-bg', 'fond inactif'],
  ['disabled-fg', 'texte inactif'],
  ['success', 'prêt'],
  ['success-soft', 'fond prêt'],
  ['info', 'en cours'],
  ['info-soft', 'fond d’avancement'],
  ['warning', 'à surveiller'],
  ['warning-soft', 'fond à vérifier'],
  ['danger', 'échec'],
  ['danger-soft', 'fond d’alerte'],
  ['danger-fg', 'erreur du journal'],
  ['marque-claude', 'initiales de Claude'],
  ['marque-gpt', 'initiales de ChatGPT'],
  ['marque-grok', 'initiales de Grok'],
  ['marque-wan', 'initiales d’Happy Wan'],
  ['marque-magi', 'initiales de Magi 2'],
];
const hex = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--color-${name}`).trim();
const SIZES: [string, string][] = [
  ['text-xs', '13 px : libellés, aide'],
  ['text-sm', '15 px : corps'],
  ['text-lg', '18 px : titre de section'],
  ['text-xl', '24 px'],
  ['text-2xl', '32 px : titre d’écran'],
];
const exempleVerification = new Verification(new VisualReview(), () => []);
let pick = $state('parfum humanoïde');
let safe = $state(true);
let chromeOn = $state(true);
let importOpen = $state(false);
// Frise d'exemple : le package de démonstration « La Robe Volée »
const FILM: { title: string; n: number; dur: number; img: StateKey; vid: StateKey; line: string }[] = [
  { title: 'La robe disparue', n: 1, dur: 6, img: 'ready', vid: 'ready', line: 'Ma robe ?! Qui a fait ça ?' },
  { title: 'Le témoin', n: 2, dur: 6, img: 'ready', vid: 'err', line: "Je n'ai rien vu." },
  { title: 'La vérité', n: 3, dur: 10, img: 'blocked', vid: 'todo', line: "C'était toi. Depuis le début." },
];
let scene = $state(2);
let demoTake = $state('b');
let demoEcran = $state<Ecran>('ambiance');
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
const demoConseil = conseiller({
  idee: 'Le téléphone de ma sœur affiche un message : elle a menti et trahi son mari. Un seul écran suffit.',
  duree: 45,
});
let longScene = $state(2);
let instant = $state(1.5);
let passage = $state(0);
let settingsSection = $state<SettingsSection>('writing');
const exempleMots = groupesMots([{ vid: 'RÉPLIQUE 1 — MAËLLE : "Qui a fait ça ?"', dur: 2 }], defaultMix.font, () => COULEUR_HORS_CHAMP)[0];
</script>

{#snippet name(text: string)}
  <code class="rounded-sm bg-sunk px-1 text-xs text-fg-muted">{text}</code>
{/snippet}
<!-- Nom du motif, tel que DESIGN.md (section 4) l'appelle : test/design.test.js vérifie qu'aucun ne manque ici -->
{#snippet motif(title: string)}
  <h3 class="text-xs font-semibold text-fg-muted">{title}</h3>
{/snippet}

<div class="mx-auto grid max-w-[1400px] grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] items-start gap-sections px-page pt-8 pb-12">
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <nav aria-label="Sommaire du Kit" tabindex="0" class="sticky top-sous-bandeau grid max-h-[calc(100dvh-2rem)] overflow-y-auto p-1 text-sm">
    <p class="mb-2 px-2 font-semibold">Sommaire</p>
    {#each Object.entries(sections) as [id,title] (id)}
      <a href="#{id}" class="rounded-control px-2 py-1 text-fg-muted hover:bg-card-hover hover:text-fg">{title}</a>
    {/each}
  </nav>
<main class="grid min-w-0 grid-cols-1 gap-6">
  <header class="grid gap-2">
    <h1 class="text-2xl font-semibold tracking-tight text-fg">Kit UI de ClipClap</h1>
    <p class="text-fg-muted">Explore les composants de ClipClap. Les choix que tu fais ici ne modifient pas tes projets.</p>
  </header>

  <section class="{card} grid gap-4" aria-labelledby="kAdapt">
    <div class="flex items-center gap-3">
      <h2 id="kAdapt" tabindex="-1" class="scroll-mt-6 mr-auto text-xl font-semibold">{sections.kAdapt}</h2>
      {@render motif('Conseil')}
    </div>
    <Adaptation conseil={demoConseil.personnage} />
    {@render motif('Écrans de la création')}
    <SuiteEcrans ecrans={parcoursDe({})} ecran={demoEcran} ouverts onaller={(e) => (demoEcran = e)} />
    {@render motif('Vignette de choix')}
    {@render motif('Durée')}
    <ChoixDuree conseil={demoConseil.duree} />
    <ChoixTon libre="Selon ton idée" conseils={demoConseil.tons} />
    {@render motif('Demande')}
    <EtapeDemande chat={false} writer="Claude" writingStatus="" onmodifier={() => {}} />
  </section>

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
    <div class="grid grid-cols-2 items-start gap-sections"><Numerotation atelier={demoAtelier} suite /><IdeeAffiche atelier={demoAtelier} /></div>
  </section>

  <section class="{card} grid gap-4" aria-labelledby="kBrand">
    <h2 id="kBrand" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kBrand}</h2>
    <div class="flex flex-wrap items-end gap-10">
      <Brand />
      {#each [64, 32, 16] as s (s)}
        <span class="grid justify-items-center gap-1 text-xs text-fg-muted"><img src="/logo.svg" alt="" width={s} height={s} />{s} px</span>
      {/each}
    </div>
    <p class="text-sm text-fg-muted">Un écran vertical qui est aussi un personnage, coiffé d’un clap, avec l’étincelle de l’IA. Le clap répond au nom ClipClap. Dégradé ultraviolet → pêche, comme l’action principale.</p>
  </section>

  <section class="{card} grid gap-4" aria-labelledby="kColors">
    <h2 id="kColors" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kColors}</h2>
    <div class="bg-drama rounded-control px-4 py-3 text-center font-semibold text-on-accent">Drama · Action principale</div>
    <div class="grid grid-cols-7 gap-3">
      {#each COLORS as [c, role] (c)}
        <div class="grid gap-1 text-xs">
          <span class="h-12 rounded-md ring-1 ring-border-strong" style:background="var(--color-{c})"></span>
          <b>{c}</b>
          <span class="text-fg-muted">{role}</span>
          <span class="text-fg-muted tabular-nums">{hex(c)}</span>
        </div>
      {/each}
    </div>
  </section>

  <section class="{card} grid gap-3" aria-labelledby="kType">
    <h2 id="kType" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kType}</h2>
    <p class="font-display text-lg font-bold">Unbounded, nom de ClipClap</p>
    {#each SIZES as [cls, desc] (cls)}
      <p class="{cls} flex items-baseline gap-3">Onest : la robe a disparu {@render name(`${cls}, ${desc}`)}</p>
    {/each}
  </section>

  <section class="{card} grid gap-4" aria-labelledby="kSpace">
    <h2 id="kSpace" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kSpace}</h2>
    <div class="flex items-end gap-sections">
      {#each ECHELLE as w (w)}<span class="grid justify-items-center gap-1 text-xs text-fg-muted tabular-nums"><span class="h-8 rounded-xs bg-accent {w}"></span>{Number(w.slice(2)) * 4} px</span>{/each}
    </div>
    <dl class="grid gap-controle text-sm">
      {#each ROLES as [w, nom, valeur, usage] (nom)}
        <div class="flex items-center gap-bloc"><dt class="flex w-60 items-center gap-controle"><span class="h-4 rounded-xs bg-accent {w}"></span>{@render name(nom)} {valeur}</dt><dd class="text-fg-muted">{usage}</dd></div>
      {/each}
    </dl>
    <div class="grid gap-controle text-xs">
      {#each PANNEAUX as [w, nom, usage] (nom)}
        <div class="flex items-center gap-bloc"><span class="h-8 shrink-0 rounded-md border border-border-strong bg-raised {w}"></span>{@render name(nom)}<span class="text-fg-muted">{usage}</span></div>
      {/each}
    </div>
  </section>

  <section class="{card} grid gap-3" aria-labelledby="kProjects">
    <h2 id="kProjects" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kProjects}</h2>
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
    {@render motif('Préparation')}
    <p class={hint}>L’accueil d’un nouveau projet tant qu’un service utile manque. Il montre les cartes des comptes ci-dessous, sans report possible.</p>
    {@render motif('Comptes')}
    <AccountGuide site="gpt" writing demo />
    <ul class="grid grid-cols-3 gap-cartes">
      <CarteService etape={{ cle: 'ecrire', titre: 'Écrire' }} site="claude" choix={['claude', 'gpt']} usage="Adapte l’histoire, puis rédige les scènes et les répliques." etat="ok" quota={[{ reste: 43, heures: 168, fin: Date.now() + 144e6 }, { reste: 6, heures: 5, fin: Date.now() + 72e5 }]} onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
      <CarteService etape={{ cle: 'dessiner', titre: 'Dessiner' }} site="gpt" usage="Dessine les personnages, les images et la miniature." etat="checking" />
      <CarteService etape={{ cle: 'animer', titre: 'Animer' }} site="magi" choix={['grok', 'wan', 'magi']} usage="Anime chaque scène avec le son. Payant à la seconde avec ta clé Higgsfield." etat="panne" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
      <CarteService site="claude" usage="Tu écris avec ChatGPT, donc Claude ne sert pas. Il servirait si tu le choisissais dans « Écrire »." etat="bad" onconnecter={()=>toast('Exemple du kit, sans ouvrir de connexion')} onverifier={()=>toast('Exemple du kit, sans ouvrir de connexion')} />
    </ul>
    {@render motif('Confidentialité de Grok')}
    <div class="max-w-md text-sm"><ConfidentialiteGrok /></div>
    {@render motif('Clé Higgsfield')}
    <CleHiggsfield service={cleDemo} />
    {@render motif('Radar sans accès')}
    <p class={hint}>{@render name('RadarAcces.svelte')} dit sur toute la largeur ce qu’apporte le Radar, puis demande le fichier .radar.</p>
    {@render motif('Scène en animation')}
    <p class={hint}>{@render name('SceneAnimation.svelte')} prend toute la largeur à l’étape Animation. Une vidéo signalée y montre son alerte, avec le passage à regarder et deux réponses.</p>
    <AlerteScene verification={exempleVerification} onlire={(t)=>toast(`Exemple du kit, lecture à ${t} s`)} onretry={()=>toast('Exemple du kit, sans génération')}
      clip={{n:1,title:'La robe volée',expected:6,line:'',url:'/affiche.svg',report:{warnings:['L’image change d’un coup vers 1,6 s et 4,4 s. Vérifie les personnages, les objets et le décor.']}}} />
    {@render motif('Retouche par l’IA')}
    <p class={hint}>L’IA ne remplace jamais un texte : le créateur compare, puis accepte ou garde le sien.</p>
    <AttenteIA titre="Claude prépare une proposition" depuis={Date.now()} onarreter={()=>toast('Exemple du kit, rien à arrêter')} />
    <ComparerTexte auteur="Claude" changements="Inès pose le marteau avant de parler."
      avant="CLIP: INÈS raises a hammer above the crate and speaks." apres="CLIP: INÈS puts the hammer down on the crate and speaks." />
    {@render motif('Essai d’une scène')}
    <ul class="grid grid-cols-3 gap-controle">
      <Essai essai={{n:1,titre:'La robe volée',duree:6,apprend:['si les voix te plaisent','si le début donne envie de rester'],conseille:true}} job={{ id: 'vid:1', group: 'scene', n: 1, lane: 'grok', kind: 'video', label: 'Vidéo, scène 1', prompt: '', refs: [], out: 'video:1', file: '' }} prix={0.6} onselect={()=>{}} />
    </ul>
    {@render motif('Prompt Higgsfield')}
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
    {@render motif('Prix Higgsfield')}
    <div class="flex"><Button onclick={() => { production.aConfirmer = { titre: 'Trois vidéos', moteur: 'wan', definition: '720p', taches: [1, 2, 3].map(n => ({ id: 'vid:'+n, group: 'scene', n, lane: 'grok', kind: 'video', label: 'Vidéo, scène '+n, prompt: '', refs: [], duration: 6, out: 'video:'+n, file: '' })), lancer: () => toast('Exemple, aucune demande envoyée.') }; }}>Voir la confirmation du prix</Button></div>
    <ConfirmationMagi />
    {@render motif('Rail')}
    <p class={hint}>La barre latérale écrit le nom des commandes et l’état des films récents, les productions puis les adaptations. Réduite, elle garde le nom sous chaque icône.</p>
    <div class="flex items-start gap-5">
      {#each [false, true] as reduit (reduit)}
        {const taille = $derived(reduit ? 'rail' : 'ligne')}
        {const icone = $derived(reduit ? 22 : 18)}
        <div class="flex flex-col border-r border-border-subtle bg-sunk py-3 {reduit ? 'w-24 items-center gap-2' : 'w-60 gap-1 px-3'}">
          <Button size={taille} variant="ghost"><FolderOpen size={icone} aria-hidden="true" />Projets</Button>
          {#each [['Productions',[['run','En production','1/3'],['bad','À régler','2/5']]],['Adaptations',[['wait','Adaptation','']]]] as const as [section, films] (section)}
            <div class="w-full">
              <RailIntitule label={section} {reduit} />
              <ul aria-label={reduit ? `${section}, barre réduite` : section} class="grid {reduit ? 'justify-items-center' : 'grid-cols-1'}">
                {#each films as [tone, etat, count] (tone)}
                  <RailFilm project={{key:`draft:rail-${tone}`,title:'La Robe Volée',origin:'Vidéo',status:etat,at:0}} preview={null} {tone} {count} {etat} {reduit} active={tone === 'run'}
                    detail="La Robe Volée · {etat}" onopen={()=>toast('Exemple de film')} />
                {/each}
              </ul>
            </div>
          {/each}
          <Button size={taille} variant="ghost" aria-current="page"><Settings size={icone} aria-hidden="true" />Réglages</Button>
        </div>
      {/each}
    </div>
    <div class="w-60"><SettingsNav current={settingsSection} onselect={v => settingsSection = v} /></div>
  </section>

  <section class="{card} grid gap-3" aria-labelledby="kControls">
    <h2 id="kControls" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kControls}</h2>
    {@render motif('Bouton et interrupteur')}
    <div class="flex flex-wrap items-center gap-2">
      <Button variant="primary">Valider</Button>
      <Button size="sm">Récupérer le résultat</Button>
      <Button>Annuler</Button>
      <Button variant="danger-ghost">Supprimer</Button>
      <Button disabled title="Colle d’abord le texte">Analyser le texte</Button>
      <Button loading>Envoi</Button>
      <Switch label="Joindre les images" bind:checked={attached} />
    </div>
    <div class="grid gap-3 border-t border-border-subtle pt-3">
      {@render motif('Interrupteur avec une aide')}
      <Switch label="Garder les images dans le dossier" description="Toute la ligne est cliquable." bind:checked={keepImages} />
    </div>
    <div class="grid gap-3 border-t border-border-subtle pt-3">
      {@render motif('Carte de choix')}
      <div class="grid w-fit grid-cols-3 gap-4" role="group" aria-label="Exemple de cartes de choix">
        {#each ['grok', 'wan', 'magi'] as const as site (site)}
          <CarteChoix titre={siteName(site)} conseil="Quand la prendre" recommande={site === 'grok'} resume="Ce que ce choix apporte au film." lignes={[['Compte nécessaire', 'Un abonnement'], ['Coût', 'Compris']]} choisi={moteurChoisi === site} onclick={() => (moteurChoisi = site)}>
            {#snippet marque()}<MarqueIA {site} />{/snippet}
          </CarteChoix>
        {/each}
      </div>
    </div>
  </section>

  <div class="grid grid-cols-2 gap-5">
    <section class="{card} grid content-start gap-4" aria-labelledby="kBtn">
      <h2 id="kBtn" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kBtn}</h2>
      {@render motif('Pied de dialogue')}
      <div class={dialogActions}>
        <Button>Annuler</Button>
        <Button variant="primary">Confirmer la génération</Button>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button size="sm">Aperçu TikTok</Button>
        <Button variant="ghost" size="sm">Copier le diagnostic</Button>
        <Button variant="halo" size="sm"><Plus size={16} aria-hidden="true" />Nouveau projet</Button>
        <Button variant="ghost" size="sm" disabled title="Attends la fin de la production">Refaire la miniature</Button>
        <Button disabled title="Possible quand toutes les vidéos sont prêtes">Passer à l’export</Button>
      </div>
      <p class={hint}>{@render name('primary')} une seule par écran · {@render name('secondary')} {@render name('ghost')} {@render name('danger')} {@render name('size="sm"')} ; désactivé = dire pourquoi.</p>
    </section>

    <section class="{card} grid content-start gap-4" aria-labelledby="kField">
      <h2 id="kField" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kField}</h2>
      <label class={label}>Modèle <select class={field} disabled aria-describedby="modelHint"><option>Automatique</option></select></label>
      <p class={hint} id="modelHint">Lecture des modèles en cours…</p>
      <label class={label}>Type de personnage <input class="{field} font-normal" placeholder="ex. parfum humanoïde" /></label>
      <div class="flex items-center gap-3 text-sm">
        <label class="flex items-center gap-2">Langue <select class={fieldInline}><option>français</option><option>anglais</option></select></label>
        <label class="flex items-center gap-2"><input type="checkbox" class="size-5 accent-link" checked /> Les envoyer à ChatGPT</label>
      </div>
      <label class={label}>Précisions <textarea aria-describedby="kHelp" rows="2" class="{field} font-normal"></textarea></label><p id="kHelp" class={hint}>Aide sous le champ, en {@render name('hint')}.</p>
    </section>
  </div>

  <section class="{card} grid gap-4" aria-labelledby="kState">
    <h2 id="kState" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kState}</h2>
    <div class="grid grid-cols-2 gap-4">
      <div class="grid content-start gap-2">
        {@render motif("Étiquette d'état")}
        <div class="flex flex-wrap gap-2">
          {#each Object.values(STATES) as s (s.status)}<StatusBadge status={s.status} />{/each}
        </div>
        {@render motif('Tendance du Radar')}
        <div class="flex flex-wrap gap-2">
          {#each Object.keys(TENDANCES) as t (t)}<TendanceBadge tendance={t as Tendance} />{/each}
        </div>
        {@render motif('Avertissement lu par ChatGPT')}
        <Avertissements liste={['cru', 'sombre', 'sensible']} />
        {@render motif('Accroche du Radar')}
        <Accroche ligne={{ video: '7700000000000000001', auteur: 'demo', accroche: '¡Esta guerra se acaba hoy!' }} />
        {@render motif('Nouveauté du Radar')}
        <Nouvelle video="7700000000000000001" toujours />
        {@render motif('Pépite du Radar')}
        <Pepite video="7700000000000000001" toujours />
        {@render motif('Série du Radar')}
        <div class="max-w-md"><CarteSerie serie={serieRadar} actions={{ projets: new Map(), occupe: false, onadapter: () => {}, onouvrir: () => {} }} /></div>
        {@render motif('Origine d’une vidéo')}
        <Origine ligne={demoRadar} />
        {@render motif('Bouton Adapter du Radar')}
        <div class="flex flex-wrap gap-2">
          {#each [undefined, 'draft:demo', 'pkg:demo'] as projet (projet)}<Adapter ligne={demoRadar} variant="secondary" actions={{ projets: new Map(projet ? [[demoRadar.video, projet]] : []), occupe: false, onadapter: () => {}, onouvrir: () => {} }} />{/each}
        </div>
        {@render motif('Jauge d’habitude')}
        <div class="flex flex-wrap gap-4 text-xs">{#each [0.5, 1, 2.4] as fois (fois)}<span class="flex items-center gap-2"><Jauge {fois} />{foisTexte(fois)}</span>{/each}</div>
        {@render motif('Vidéo sortie du relevé')}
        <Sortie ligne={{ video: '7700000000000000001', releve: '2026-12-20T14:54:00.000Z' }} toujours />
        {@render motif('Courbe du Radar')}
        <div class="flex flex-wrap items-center gap-4">
          <Sparkline points={[[0, 1000], [4, 4000], [8, 9000], [12, 21000]]} />
          <Sparkline points={[[0, 1000], [4, 30000], [8, 36000], [12, 38000]]} />
          <Sparkline points={[[0, 1000]]} />
        </div>
      </div>
      <div class="grid content-start gap-2">
        {@render motif('États partagés')}
        <div class="flex flex-wrap items-center gap-2">
          <StatusBadge status="running" label="ChatGPT génère" size="md" />
          <StatusBadge status="ready" />
          <StatusBadge status="unfound" size="strip" label="Vidéo" />
          <span class="text-xs text-fg-muted">ajoutée à la main</span>
        </div>
        <p class={hint}>Symbole, mot et classes viennent de {@render name('STATES')} ({@render name('src/lib/states.ts')}) : la frise et les cartes disent la même chose.</p>
      </div>
    </div>
    <div class="grid grid-cols-3 gap-4">
      <div class="grid content-start gap-2">
        {@render motif("Bloc d'avancement")}
        <WritingProgress label="ChatGPT poursuit le scénario…" live={{
          writer: 'chatgpt', since: demoStart, phase: 'waiting',
          package: { total: 3, retry: 'Relance automatique 1/6 après 1 scène repérée sur 3. La réponse indique « SUITE ».' },
          text: '## SCÈNE 2 — La boutique — 6 secondes\n### PROMPT IMAGE\nMaëlle entre dans la boutique.'
        }} onstop={() => toast('Exemple de suivi')} />
      </div>
      <div class="grid content-start gap-2">
        {@render motif('Vue des images')}
        <VueImages galerie attente />
        {@render motif('Page Visuels')}
        <p class={hint}>Une vignette choisie, une vignette entière et la miniature pas encore créée. La fiche du visuel choisi s’ouvre à droite.</p>
        <div class="flex flex-wrap gap-4 p-1 text-xs">
          <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md bg-sunk ring-2 ring-link ring-offset-2 ring-offset-app"><img src="/affiche.svg" alt="" class="size-full object-contain" /></span><b>Inès</b></div>
          <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md bg-sunk"><img src="/affiche.svg" alt="" class="size-full object-contain" /></span><b>Scène 1</b></div>
          <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md border-2 border-dashed border-border-strong bg-sunk"><ExempleMiniature /></span><b>Miniature</b></div>
        </div>
        {@render motif('File de production')}
        <section aria-label="Exemple de file de production" class="grid gap-2 border-t border-border-strong bg-surface px-5 py-2">
          <div class="flex flex-wrap items-center gap-3">
            <h3 class="text-sm font-semibold">File de production</h3>
            <p class="text-sm font-semibold">Production partielle : 1 tâche attend ton intervention, le reste continue.</p>
            <span class="grow"></span>
            <Button size="sm" variant="secondary">Activité</Button>
            <Button variant="ghost" size="sm" aria-expanded="true">Replier la file</Button>
          </div>
          <Button size="sm" class="justify-self-start">Arrêter après cette tâche</Button>
        </section>
        {@render motif('Panneau à régler')}
        <Notice tone="warning" title="Vidéo, scène 2 · Résultat en attente">Recherche le résultat sans nouvelle génération.</Notice>
        <Button size="sm" variant="primary">Récupérer la vidéo de la scène 2</Button>
        <details open class="rounded-control border border-danger bg-card px-4 py-3 text-sm">
          <summary class="cursor-pointer font-semibold text-danger">À régler (2)</summary>
          <p>Vidéo, scène 2 · Résultat en attente</p>
          <p>Image, scène 3 · page introuvable.</p>
          <Button size="sm">Réessayer</Button>
        </details>
      </div>
      <div class="grid content-start gap-2">
        {@render motif('Remède')}
        <p class="text-xs text-danger">Zone de texte introuvable : es-tu connecté ?</p>
        <div class="flex flex-wrap gap-2">
          <Button size="sm">Vérifier ChatGPT</Button>
          <Button size="sm">Voir le compte ChatGPT</Button>
        </div>
      </div>
    </div>
    <div class="grid grid-cols-2 gap-4">
      <div class="grid content-start gap-2">
        {@render motif('Alerte')}
        <Notice tone="danger" title="Il manque une image">
          <p>Planche {deNom('Inès')}. Importe d'abord la partie précédente, ou ajoute l'image avec « Remplacer par un fichier ».</p>
        </Notice>
        <Notice tone="warning" title="À vérifier"><p>La réplique dépasse la durée de la scène.</p></Notice>
        {@render motif('Ouverture impossible')}
        <OuvertureImpossible failure="Le moteur ne répond pas." onrestore={async () => {}} projets={{ secours: async () => new Date(2026, 11, 26, 14, 5).getTime(), restaurer: async () => {} }} />
      </div>
      <div class="grid content-start gap-2">
        {@render motif('Ligne de journal')}
        <TroubleshootingLog entries={exampleLog} onclear={async (rows) => {exampleLog = exampleLog.filter(e => !rows.includes(e));}} />
      </div>
      <div class="col-span-2 grid content-start gap-2">
        {@render motif('Mise à jour')}
        <p class={hint}>Tout en bas de la barre latérale, large puis réduite.</p>
        <div class="flex items-start gap-sections">
          {#each [{ actuelle: '0.6.2', etat: 'a-jour', verifiee: 0 }, { actuelle: '0.6.2', etat: 'prete', version: '0.7.0' }] as const as etat (etat.etat)}
            <div class="w-60 bg-sunk py-3"><AppVersion {etat} onverifier={() => {}} oninstaller={() => toast('Exemple : ClipClap redémarrerait.')} /></div>
          {/each}
          <div class="w-24 bg-sunk py-3"><AppVersion reduit etat={{ actuelle: '0.6.2', etat: 'prete', version: '0.7.0' }} onverifier={() => {}} oninstaller={() => toast('Exemple : ClipClap redémarrerait.')} /></div>
        </div>
      </div>
    </div>
  </section>

  <section class="{card} grid gap-4" aria-labelledby="kLoading">
    <h2 id="kLoading" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kLoading}</h2>
    <div class="grid gap-3 rounded-card border border-border-subtle bg-app p-4">
      <LoadingSkeleton part="header" />
      <div class="min-w-0 flex-1 p-6"><LoadingSkeleton part="main" /></div>
    </div>
  </section>

  <section class="{card} grid gap-4" aria-labelledby="kFilm">
    <h2 id="kFilm" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kFilm}</h2>
    <div class="grid justify-items-start gap-4 [&>*:first-child]:justify-self-stretch">
      <div class="grid content-start gap-2">
        {@render motif('Frise du film')}
        <!-- Une frise assez longue pour montrer la navigation. -->
        <FilmStrip shots={[...FILM,...Array.from({length:6},(_,i)=>({...FILM[0],n:i+4,img:i===0?'run' as const:FILM[0].img}))]} bind:selected={longScene} />
        {@render motif('Frise du montage')}
        <p class={hint}>Au montage, les scènes sont à l’échelle de leur durée. Clique ou glisse pour déplacer la lecture.</p>
        <FriseTemps demo shots={FILM.map((shot,i)=>({...shot,vid:'ready' as const,image:'/affiche.svg',warning:i===1}))} cues={[{start:0.5,end:4,text:FILM[0].line}]} bind:selected={scene} temps={instant} onaller={t=>instant=t}/>
      </div>
      <div class="grid w-full min-w-0 grid-cols-1 content-start gap-2">
        {@render motif('Contrôle qualité')}
        <QualityReview clips={FILM.map(s=>({...s, title:'La robe volée',expected:s.dur,url:'/affiche.svg#'+s.n, dialogue:{heard:s.n===2?'Je n’ai rien entendu.':s.line,warning:s.n===2?'Dialogue différent du texte prévu. Réécoute la scène.':undefined}, report:{first:'/affiche.svg',last:'/affiche.svg',warnings:s.n===2?['Écran noir pendant au moins 1 s.']:[]}}))} onscene={n=>scene=n}/>
        {@render motif('À vérifier')}
        <div>
          {#each [{ton:'attention',texte:'1 dialogue à écouter'},{ton:'cours',texte:'Vidéos et raccords · analyse en cours'},{ton:'ok',texte:'Sous-titres calés sur les voix'}] as const as controle (controle.ton)}
            <LigneControle {controle}>{#snippet action(description)}<Button size="sm" aria-describedby={description} onclick={()=>toast('Exemple du kit')}>Voir</Button>{/snippet}</LigneControle>
          {/each}
          <ul aria-label="Exemple de proposition">
            <PropositionControle verification={exempleVerification} calages={[]} onscene={n=>scene=n} clip={{n:2,title:'La robe volée',expected:6,line:'',url:'/affiche.svg',report:{warnings:[],first:'/affiche.svg'}}}
              proposition={{cle:'video:2',nature:'video',n:2,titre:'Scène 2 · La robe volée',constats:['Vers 2,0 s · Deux badges apparaissent.'],conseil:'Refaire la vidéo en ajoutant à la consigne : « Un seul badge sur la veste. »',correction:'Un seul badge sur la veste.',sure:true}}/>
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
        {@render motif('Fichiers du film')}
        <div class="flex flex-wrap gap-2">
          <Button size="sm" onclick={()=>toast(copyFailure(''))}>{downloadMediaLabel}</Button>
          <Button size="sm" onclick={()=>toast('Exemple de sauvegarde sans écriture sur le disque')}>{backupLabel}</Button>
        </div>
        {@render motif('Étapes du film')}
        <div class="w-full"><FilmSteps current={5} reached={5} counts={{4:'2/2',5:'1/3',7:'0/3'}} onreview={(index)=>toast('Étape '+(index+1))} /></div>
        <div class="w-full"><FilmSteps current={5} reached={8} counts={{4:'2/2',5:'3/3',7:'3/3'}} onreview={(index)=>toast('Étape '+(index+1))} /></div>
        {@render motif('Onglets d’étape')}
        <Onglets current={5} reached={5} counts={{4:'2/2',5:'1/3'}} onreview={(index)=>toast('Onglet '+(index+1))} />
        <div class="{segmentGroup} justify-self-start"><span class={onglet}>Personnages</span><span class={onglet} aria-current="step">Scénario</span></div>
        {@render motif('Bande d’images')}
        <BandeImages label="Exemple de bande">
          {#snippet entete()}<span class={hint}>Molette, flèches du clavier ou boutons</span>{/snippet}
          {#each [1, 2, 3, 4, 5, 6] as n (n)}<figure class="grid w-34 gap-1 text-xs"><img src="/affiche.svg" alt="" class="aspect-[9/16] w-full rounded-md bg-sunk object-contain" /><figcaption>Scène {n}</figcaption></figure>{/each}
        </BandeImages>
        {@render motif('Storyboard')}
        <p class={hint}>{@render name('StoryboardDialog.svelte')} : image, répliques et bande des scènes, dans une grande fenêtre.</p>
        {@render motif('Réplique')}
        <Replique nom="Maëlle" texte="Qui a pris ma robe ?" couleur="var(--color-accent)" />
        <Replique nom="" texte="Une voix que ClipClap n’a pas reconnue." />
        {@render motif('Répliques de la source')}
        <div class="w-full"><SourceParoles brouillon={{transcript:'Qui a pris ma robe ?\nPas moi.',tsource:'Sous-titres TikTok (fr)',sourceCues:[{start:0,end:3,text:'Qui a pris ma robe ?'},{start:65,end:67,text:'Pas moi.'}]}} instant={passage} onaller={(s)=>passage=s} /></div>
        {@render motif('En-tête d’étape')}
        <div class="w-full">
          <StepHead path="Visuels · Images" title="Génère les images de départ" sub="Il reste 3 images de départ, 3 vidéos et la miniature.">
            <Button variant="primary" onclick={()=>toast('Exemple du kit')}>Générer 3 images et la miniature</Button>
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
    <div class="grid grid-cols-[auto_auto_minmax(0,1fr)] items-start gap-6">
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
        {@render motif('Zone de dépôt')}
        <VideoDrop onfile={() => toast('Exemple du kit, sans importer la vidéo')} />
      </div>
    </div>
  </section>

  <div class="grid grid-cols-2 gap-5">
    <section class="{card} grid content-start gap-4" aria-labelledby="kPills">
      <h2 id="kPills" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kPills}</h2>
      {@render motif('Pastille de choix')}
      <CharacterIdeas value={pick} onpick={(idea) => pick = idea} />
      <div class="flex gap-controle"><button type="button" class={puce} aria-pressed={!!pick} onclick={() => pick = pick ? '' : 'fruit humanoïde'}><ChevronDown size={14} aria-hidden="true" />Fruit choisi</button></div>
      <div class="flex items-start gap-8">
        <div class="grid gap-2">
          {@render motif("Pastille d'origine")}
          <span class="{pastille} bg-success-soft text-success">Sous-titres TikTok</span>
        </div>
        <div class="grid gap-2">
          {@render motif('Pastille de durée')}
          <span class="{pastille} bg-sunk tabular-nums">6 s</span>
        </div>
        <div class="grid gap-2">
          {@render motif('Lien avec icône')}
          <button type="button" class="{lienIcone} text-xs text-link" onclick={()=>toast('Exemple du kit')}><ChevronDown size={14} aria-hidden="true" />Voir la suite</button>
        </div>
      </div>
      {@render motif("Compteur d'avancement")}
      <div class="flex gap-cartes text-xs text-fg-muted">
        <span class="inline-flex items-center gap-1" role="progressbar" aria-label="Planches" aria-valuemin={0} aria-valuemax={2} aria-valuenow={2} aria-valuetext="2 sur 2"><Check size={14} class="text-success" aria-hidden="true" />Planches<b class="tabular-nums text-fg">2/2</b></span>
        <span class="inline-flex items-center gap-1" role="progressbar" aria-label="Vidéos" aria-valuemin={0} aria-valuemax={3} aria-valuenow={1} aria-valuetext="1 sur 3">Vidéos<b class="tabular-nums text-fg">1/3</b></span>
      </div>
      <div class="flex items-center gap-3">
        <Notice tone="info" title="Montage · 70 %" class="grow"><p>Assemblage des images et du son</p></Notice>
        <Button>Arrêter le montage</Button>
      </div>
      <MediaProgress live={{ id: 'source', title: 'Transcription locale · français · Qwen3-ASR 1.7B', stage: 'Chargement du modèle Qwen3-ASR', since: demoStart }} detail="42 Mo lus" />
      <MediaProgress live={{ id: 'vid:2', title: 'Scène 2 sur 3 · Vidéo', stage: 'Demande envoyée à Happy Wan', habituel: 240000, limite: 900000, references: 2, since: demoStart }} />
      <MediaProgress live={{ id: 'montage', title: 'Préparation du montage', stage: 'Copie du fichier 2 sur 6 · 02-scene.webm', since: demoStart }} />
      {@render motif('Temps restant')}
      <TempsRestant recus={0} departs={[demoStart]} aVenir={8} video />
      <TempsRestant recus={4} departs={[demoStart]} aVenir={4} mesure={240000} video />
    </section>

    <section class="{card} grid content-start gap-4" aria-labelledby="kMore">
      <h2 id="kMore" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kMore}</h2>
      {@render motif('Volet de l’inspecteur')}
      <details class="group rounded-md bg-app p-2">
        <summary class={voletTitre}><span class="grow font-semibold">Sous-titres · calés sur la voix</span><ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" /></summary>
        <p class="mt-2 text-sm">Contenu déplié.</p>
      </details>
      {@render motif('Section repliable')}
      <EditSection title="Ce qui est dit" summary="Ma robe ?! Qui a fait ça ?"><p class="text-sm">Contenu déplié.</p></EditSection>
      <div class="flex gap-8">
        <div class="grid gap-2">
          {@render motif('Dialogue')}
          <p class={hint}>Fermer ou Échap te ramène au bouton d’ouverture.</p>
          <Button onclick={() => importOpen = true}>Ouvrir un dialogue</Button>
        </div>
        <div class="grid gap-2">
          {@render motif('Message éphémère')}
          <Button onclick={() => toast('Importé : 3 scènes, 2 personnages')}>Afficher un message</Button>
        </div>
      </div>
    </section>
  </div>

  <section class="{card} grid gap-4" aria-labelledby="kTik">
    <div class="flex items-baseline gap-3">
      <h2 id="kTik" tabindex="-1" class="scroll-mt-6 grow text-lg font-semibold">{sections.kTik}</h2>
      <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={safe} /> Zones recouvertes</label>
      <label class="flex items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={chromeOn} /> Interface</label>
    </div>
    <div class="flex items-start gap-6">
      <PhonePreview subtitle="Ma robe ?! Qui a fait ça ?" groupe={exempleMots} temps={0.5} caption="La Robe Volée : elle découvre qui a volé sa robe le jour J" {safe} chrome={chromeOn}>
        <Storyboard scene={{n:1,title:'La robe disparue',change:'Maëlle découvre le cintre vide.'}} />
      </PhonePreview>
      <div class="grid max-w-[60ch] gap-2 text-sm text-fg-muted">
        <p>{@render name('FilmPlayer.svelte')} enchaîne les scènes au montage, dans l’habillage de TikTok, qu’un interrupteur masque. Un clic sur l’image lit ou arrête ({@render name('BoutonLecture.svelte')}). Après l’export, {@render name('FilmExporte.svelte')} lit le vrai MP4 au même endroit.</p>
        <p>{@render name('PhonePreview.svelte')} : le film dans un téléphone, avec les onglets, la colonne d'actions, la légende, la barre de recherche et la barre de navigation, placés d’après des captures de TikTok. Les sous-titres reprennent la police, la taille, la marge et le mot coloré du montage ({@render name('SUB_STYLE')} dans montage.ts).</p>
        <p>{@render name('TikTokPreview.svelte')} : le dialogue de Produire qui lit le film scène après scène. La miniature a sa page, « Studio de miniatures ».</p>
        <p>Icônes et boîtier génériques, ni logo ni nom de marque. Sans l’interface, la vidéo entière apparaît, bords compris. Les zones rouges sont approximatives : ce que l’application recouvre, et les bords qu’un téléphone allongé rogne.</p>
      </div>
    </div>
  </section>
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
      <details class="text-fg-muted"><summary>Consignes pour l’IA</summary>Maëlle · question choquée</details>
    </div>
    <div class="grid justify-items-start gap-3">
      {@render motif('Musique et sous-titres')}
      <p class={hint}>Sans dialogue, le téléphone affiche un exemple de sous-titres. Chaque réglage montre le vrai rendu ({@render name('VignetteSousTitre.svelte')}).</p>
      <div class="w-[420px]"><MixEditor demo/></div>
      {@render motif('Musique du film')}
      <div class="w-[420px]"><MusicLibrary demo/></div>
      <BibleSerie demo locked bible={{nom:'La robe volée',episode:2,personnages:'Maëlle, voix grave',faits:'La robe a disparu.',fin:'La porte se ferme.',secrets:'Inès a la clé.',questions:'Qui a la robe ?',signature:'Lumière du soir'}}/>
      {@render motif('Calage à l’écoute')}
      <VoiceTrack demo duration={6} bind:times={sampleTimes}/>
    </div>
  </section>
</main>
</div>

<ImportDialog bind:open={importOpen} onimport={async () => {toast('Exemple du kit, sans enregistrer le film'); return true;}} />
<Toast />
