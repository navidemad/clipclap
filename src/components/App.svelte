<script lang="ts">
import { onMount, tick } from 'svelte';
import type { FilmFiles } from '@/lib/backup';
import { openDB } from '@/lib/db';
import { draft } from '@/lib/draft.svelte';
import { loadActivity, reportIssue, toast } from '@/lib/feedback.svelte';
import { stepCounts } from '@/lib/filmSteps';
import { lignes, type SerieStudio } from '@/lib/lignesProjets.svelte';
import { suivreBureau, suivreNavigation } from '@/lib/ouvertureBureau';
import { preparation } from '@/lib/preparation.svelte';
import { loadProjects, NOM_FIXE, type Project, production, projects } from '@/lib/production.svelte';
import { rail } from '@/lib/rail.svelte';
import { cleSerie } from '@/lib/serie';
import { loadSettings } from '@/lib/settings.svelte';
import { finishRestore } from '@/lib/studioTransfer';
import { cleanTitle } from '@/lib/text';
import Bandeau from './Bandeau.svelte';
import CreateView from './CreateView.svelte';
import ImportDialog from './ImportDialog.svelte';
import LoadingSkeleton from './LoadingSkeleton.svelte';
import StudioLibre from './miniatures/StudioLibre.svelte';
import Onglets from './Onglets.svelte';
import OuvertureImpossible from './OuvertureImpossible.svelte';
import ProduceView from './ProduceView.svelte';
import type { ActionProjet } from './ProjectCard.svelte';
import ProjectEdit from './ProjectEdit.svelte';
import ProjectStatus from './ProjectStatus.svelte';
import ProjectsView from './ProjectsView.svelte';
import Rail, { type View } from './Rail.svelte';
import RadarView from './radar/RadarView.svelte';
import SerieView from './SerieView.svelte';
import SettingsPage, { titreDePage } from './SettingsPage.svelte';
import StudioTransfer from './StudioTransfer.svelte';
import Toast from './Toast.svelte';
import Viewer from './Viewer.svelte';

let view = $state<View>('create');
let ready = $state(false);
let restored = $state('');
let failure = $state('');
/** Série affichée, par sa clé */
let cle = $state('');
let edition = $state<ProjectEdit>();
let importFilm = $state<ImportDialog>();
let transfert = $state<StudioTransfer>();
let importOpen = $state(false);
let imageKey = $state<string>();
let viewSrc = $state<string | null>(null);
let viewVideo = $state(false);
onMount(() => production.suivre());
onMount(() => void demarrer());
async function demarrer(confirmation = '') {
  failure = '';
  try {
    await openDB();
    restored = (await finishRestore()) || confirmation;
    await loadSettings();
    await rail.charger();
    await production.loadOutDir();
    await preparation.charger();
    // Les versions ≤ 0.3 pouvaient garder un metaprompt de remplacement : on l'efface, il ne serait plus jamais envoyé
    await window.studio.stockage.retirer(['metaprompt', 'cal_grok']);
    await draft.migrateOld();
    await loadProjects();
    await loadActivity();
    ready = true;
  } catch (e) {
    failure = String((e as Error).message || e);
  }
}

$effect(() => {
  if (ready) preparation.retenir(production.conn);
});

const current = $derived(
  view === 'prod' && production.pkg ? `pkg:${production.pkg.id}` : view === 'create' && draft.d.id ? `draft:${draft.d.id}` : '',
);
const project = $derived(projects.list.find((p) => p.key === current));
const projectTitle = $derived(project?.title);
let createView: CreateView | undefined = $state();
let produceView = $state<ProduceView>();
function reviewStep(index: number) {
  if (view === 'create') return createView?.goToStep(index);
  // Un film importé n’a aucun lien garanti avec le brouillon ouvert en mémoire.
  produceView?.goToStep(index);
}
const serie = $derived(lignes.series.find((s) => s.cle === cle));
const pages: Partial<Record<View, string>> = { projects: 'Projets', help: 'Debug', miniatures: 'Studio de miniatures' };
const pageTitle = $derived(
  view === 'create' && createView?.prepare()
    ? 'Préparation'
    : view === 'create' || view === 'prod'
      ? projectTitle
      : view === 'serie'
        ? `Série ${serie?.nom ?? ''}`
        : (pages[view] ?? titreDePage(view)),
);

const title = $derived(
  pageTitle ||
    (view === 'prod'
      ? production.pkg?.title || 'Film sans titre'
      : cleanTitle(draft.d.idea ?? draft.d.desc, draft.d.url, draft.d.author) || (draft.videoUrl ? 'Vidéo importée' : 'Nouveau projet')),
);
const steps = $derived(ready && ((view === 'create' && !createView?.prepare()) || (view === 'prod' && !!production.pkg)));
// Le brouillon et le film ouverts peuvent être deux projets différents.
const reached = $derived(view === 'create' ? (createView?.reached() ?? 0) : (produceView?.reached() ?? 4));
const step = $derived(view === 'create' ? (createView?.current() ?? reached) : (produceView?.current() ?? reached));
// Le bandeau rouvre une étape là où le travail en est : au montage, l’export accessible n’est pas encore commencé.
const travail = $derived(view === 'prod' ? (produceView?.travail() ?? reached) : reached);

// Le défilement appartient au projet et à la vue. Changer de scène ou écrire dans le brouillon garde la position.
$effect(() => {
  if (view === 'create') void draft.d;
  window.scrollTo(0, 0);
  if (view === 'prod' && production.pkg?.id) {
    const focus = () => document.querySelector('h1')?.focus({ preventScroll: true });
    const modal = document.querySelector('dialog[open]');
    if (!modal) return focus();
    modal.addEventListener('close', focus, { once: true });
    return () => modal.removeEventListener('close', focus);
  }
});
let bandeau = $state(0);
$effect(() => suivreNavigation<View>((v) => (view = v)));
// Le sélecteur, le dépôt et l’ouverture depuis le bureau partagent la même vérification.
async function openStudio(file: File) {
  view = 'files';
  await tick();
  await transfert?.start(file);
}
$effect(() => {
  const bureau = window.studio?.bureau;
  if (ready && bureau) return suivreBureau(bureau, { importer: (fichier) => importFilm?.readFile(fichier), retrouver });
});
async function retrouver(cle: string) {
  const libre = await production.libre();
  if (document.querySelector('dialog[open]') || !libre || (cle.startsWith('draft:') && draft.busy && current !== cle))
    return reportIssue('Termine l’opération en cours puis retrouve ton film dans la liste des projets.');
  if (!projects.list.some((p) => p.key === cle)) await loadProjects();
  if (!projects.list.some((p) => p.key === cle)) return reportIssue('Ce projet a été supprimé.');
  if (cle !== current) await openProject(cle);
}

async function removeProject(key: string) {
  const active = key === current;
  if (draft.busy || !(await production.removeProject(key))) return false;
  if (key === `draft:${draft.d.id}`) draft.reset();
  if (active) view = 'create';
  return true;
}
async function agir(p: Project, action: ActionProjet) {
  if (action === 'rename') return edition?.renommer(p);
  if (action === 'delete') return edition?.supprimer(p);
  if (action === 'publier' || action === 'depublier') {
    await production.marquerPublie(p.key, action === 'publier');
    return;
  }
  if (action === 'draft') return p.brouillon && openProject(p.brouillon);
  if (action === 'episode' ? await draft.nextEpisode(p) : !production.running && (await draft.variant(p))) view = 'create';
}
async function openProject(key: string) {
  if (key.startsWith('pkg:')) {
    await production.open(key.slice(4));
    view = 'prod';
  } else if (key.startsWith('draft:')) {
    // `draft.open` ne remplace pas un brouillon au travail : sans message, l’écran montrerait l’autre projet.
    if (draft.busy && key !== `draft:${draft.d.id}`)
      return reportIssue('Termine l’opération en cours puis retrouve ton projet dans la liste des projets.');
    await draft.open(key.slice(6));
    view = 'create';
  }
}
async function importText(text: string, files?: FilmFiles) {
  const id = await production.importText(text, 'fichier', undefined, files);
  if (!id) return false;
  const active = production.pkg?.id === id;
  if (active) view = 'prod';
  try {
    await loadProjects();
    if (!active) toast('Scénario enregistré. Ouvre-le dans Projets pour continuer.');
  } catch {
    reportIssue('Scénario enregistré. Redémarre ClipClap pour actualiser les projets.');
  }
  return true;
}
function newProject() {
  draft.reset();
  view = 'create';
  // Sans préparation à faire, la première façon de commencer prend elle-même le focus.
  void tick().then(() => document.getElementById('tPreparation')?.focus());
}
function adapter(url: string, contexte: Parameters<typeof draft.fetchTikTok>[2]) {
  newProject();
  // Une vidéo récupérée ouvrirait un film que les comptes ne peuvent pas encore produire.
  if (preparation.bloque) return toast('Prépare d’abord tes comptes. La vidéo reste dans le Radar.');
  void draft.fetchTikTok(url, true, contexte);
}
function onbeforeunload(e: BeforeUnloadEvent) {
  if (production.running && (!window.studio?.travaux || production.progress.montage)) e.preventDefault();
}
</script>

<svelte:window {onbeforeunload} onfocus={() => void preparation.auRetour()} ondragover={(e) => e.preventDefault()} ondrop={(e) => e.preventDefault()} />
<a href="#main" class="absolute top-2 left-2 z-50 -translate-y-20 rounded-md bg-link px-3 py-2 text-on-accent focus:translate-y-0">Aller au contenu</a>
<div class="flex min-h-screen bg-app">
  {#if ready}
    <Rail {view} {current} onnav={(v) => (view = v)} onnew={newProject} onopen={openProject} />
  {/if}
  <main id="main" tabindex="-1" class="flex min-w-0 flex-1 flex-col {view === 'prod' ? '' : 'pb-3'}" style:--bandeau="{bandeau}px">
    <Bandeau title={ready ? title : 'ClipClap'} film={ready && !!current} onrename={ready && project ? () => edition?.renommer(project) : undefined} nomFixe={project?.publie ? NOM_FIXE.film : undefined}
      ondossier={ready && view === 'prod' && production.pkg ? () => production.ouvrirDossier() : undefined} reached={travail} counts={view === 'prod' && production.pkg ? stepCounts(production.jobs, production.ready) : undefined} step={steps ? step : undefined} onreview={reviewStep} bind:height={bandeau} aRegler={ready && view === 'prod' && production.pkg ? production.problemes.length : 0} onaregler={() => produceView?.showProblems()} loading={!ready && !failure} />
    <div class="mt-3 w-full gap-cartes px-page {view === 'prod' ? 'flex grow flex-col' : 'grid grid-cols-1'}">
      <ProjectStatus {ready} {failure} bind:restored />
      {#if steps && (view === 'prod' ? produceView?.onglets() !== false : reached >= 2)}<Onglets current={step} {reached} counts={view === 'prod' && production.pkg ? stepCounts(production.jobs, production.ready) : undefined} onreview={reviewStep} />{/if}
      {#if failure}
        <OuvertureImpossible {failure} onrestore={demarrer} />
      {:else if ready}
        {#if view === 'create'}
          {#key draft.d}
            <CreateView bind:this={createView} ondone={() => (view = 'prod')} />
          {/key}
        {:else if view === 'prod'}
          {#key production.pkg?.id}
          <ProduceView bind:this={produceView} {title}
            onview={(src, video,key) => {
              imageKey=key;
              viewVideo = video;
              viewSrc = src;
            }}
          />
          {/key}
        {:else if view === 'projects'}
          <ProjectsView onnew={newProject} onopen={openProject} onserie={(nom) => { cle = cleSerie(nom); view = 'serie'; }} onaction={agir} />
        {:else if view === 'serie'}
          <SerieView {serie} onback={() => (view = 'projects')} onopen={openProject} onrename={(s: SerieStudio) => edition?.renommerSerie(s)} onaction={agir} />
        {:else if view === 'radar'}
          <RadarView onadapter={adapter} onouvrir={openProject} />
        {:else if view === 'miniatures'}
          <StudioLibre />
        {:else}
          <SettingsPage {view} onselect={v => view = v}>
            <StudioTransfer bind:this={transfert} onfilm={file => importFilm?.readFile(file)} onimport={() => (importOpen = true)} />
          </SettingsPage>
        {/if}
      {:else}
        <LoadingSkeleton part="main" />
      {/if}
    </div>
  </main>
</div>
{#if ready}
  <ProjectEdit bind:this={edition} onremove={removeProject} onserie={(nom) => (cle = cleSerie(nom))} />
  <ImportDialog bind:this={importFilm} bind:open={importOpen} onimport={importText} onstudio={openStudio} />
{/if}
<Viewer {imageKey} bind:src={viewSrc} video={viewVideo} />
<Toast />
