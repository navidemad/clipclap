<script lang="ts">
import { Dialogues } from '@/lib/dialogues.svelte';
import { repliques } from '@/lib/parse';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { Quality } from '@/lib/quality.svelte';
import { problemGroups } from '@/lib/refs';
import { settings } from '@/lib/settings.svelte';
import { stateOf } from '@/lib/states';
import { durationLabel, sceneCount } from '@/lib/text';
import { safe } from '@/lib/util';
import DialogueCheck from './DialogueCheck.svelte';
import FilmStrip from './FilmStrip.svelte';
import MixEditor from './MixEditor.svelte';
import Deliverables from './produce/Deliverables.svelte';
import MontagePanel from './produce/MontagePanel.svelte';
import ProblemList from './produce/ProblemList.svelte';
import ProduceStatus from './produce/ProduceStatus.svelte';
import SceneInspector from './produce/SceneInspector.svelte';
import SheetList from './produce/SheetList.svelte';
import QualityReview from './QualityReview.svelte';
import TakeHistory from './TakeHistory.svelte';
import TikTokPreview from './TikTokPreview.svelte';
import { sectionHead } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Écran Produire : il assemble les blocs de produce/ et garde ce qu'ils partagent (scène choisie,
// contrôle qualité, problèmes). Chaque bloc lit `production` pour le reste.
let { onview }: { onview: (src: string, video: boolean) => void } = $props();

const P = $derived(production.pkg);
const J = $derived(production.jobs);
const montage = window.studio?.montage;
let rendu = $state<EtatMontage>();
$effect(() => {
  const id = P?.id;
  if (!id || !montage) return;
  let init = true;
  const retirer = montage.ecouter((e) => {
    if (e.projet === id) {
      init = false;
      rendu = e;
    }
  });
  void montage
    .etat(id)
    .then((e) => {
      if (init) rendu = e;
    })
    .catch((e) => production.report(e));
  return () => {
    init = false;
    retirer();
  };
});
const chars = $derived(J.filter((j) => j.group === 'char'));
const mini = $derived(J.find((j) => j.group === 'mini'));
const timeline = $derived(production.timeline);
const totalDur = $derived(durationLabel(timeline.reduce((a, s) => a + s.dur, 0)));
const outLabel = $derived(
  `${production.outDir ? production.outDir.name : `Téléchargements/${safe(settings.folder)}`}/${production.folder}`,
);
const d1 = $derived(production.stepDone(1));
const d3 = $derived(production.hasStep(3) && production.stepDone(3));
let absent = $state<string[]>([]);
$effect(() => {
  void production.ready;
  production
    .absent()
    .then((a) => (absent = a))
    .catch((e) => production.report(e));
});
// Une seule action principale : la prochaine étape du film
// Une demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération
const late = $derived(J.find((j) => production.awaitingResult(j)));
let historyJob = $state<Job>();
// App recrée la vue par film. La sélection manuelle reste prioritaire après une récupération.
let sel = $derived(late?.n ?? P?.scenes[0]?.n ?? 1);
let tiktok = $state(false);
$effect(() => {
  if (P && !P.scenes.some((s) => s.n === sel)) sel = P.scenes[0]?.n ?? 1;
});
const scene = $derived(timeline.find((s) => s.n === sel));
const jobOf = (id: string) => J.find((j) => j.id === id);
// État d'une tâche dans la frise : symbole et mot, jamais la couleur seule (src/lib/states.ts)
const pill = (id: string) => {
  const j = jobOf(id);
  const s = j ? production.st(j) : undefined;
  return stateOf(!!j, !!j && !!production.ready[j.out], s?.st, s?.pendingResult, s?.collectionFailed);
};
let review = $state<QualityReview>();
const quality = new Quality();
const dialogues = new Dialogues();
const clips = $derived(
  (P?.scenes ?? []).map((s) => ({
    n: s.n,
    title: s.title,
    expected: s.dur,
    line: repliques(s.vid).join(' '),
    url: production.ready[`video:${s.n}`] ? production.urls[`video:${s.n}`] : undefined,
  })),
);
$effect(() => quality.watch(clips));
$effect(() => dialogues.watch(clips));
const reviewed = $derived(
  clips.map((c) => {
    const report = c.url ? quality.reports[c.url] : undefined;
    const dialogue = c.url ? dialogues.results[c.url] : undefined;
    return {
      ...c,
      dialogue,
      report: report && dialogue?.warning ? { ...report, warnings: [...report.warnings, dialogue.warning] } : report,
    };
  }),
);
const alerts = $derived(reviewed.find((c) => c.n === sel)?.report?.warnings ?? []);
const shots = $derived(
  timeline.map((sc, i) => ({
    warning: !!reviewed[i]?.report?.warnings.length,
    n: sc.n,
    dur: sc.dur,
    img: pill(`img:${sc.n}`),
    vid: pill(`vid:${sc.n}`),
    image: production.ready[`scene:${sc.n}`] ? production.urls[`scene:${sc.n}`] : undefined,
    clip: production.ready[`video:${sc.n}`] ? production.urls[`video:${sc.n}`] : undefined,
    line: repliques(sc.vid).join(' '),
  })),
);
// Tâches en échec ou bloquées, une ligne par cause : celles qui attendent une tâche en échec sont rangées sous elle
const problems = $derived(
  problemGroups(J, production.ready, production.st).filter(({ job }) => production.progress[job.lane]?.id !== job.id),
);
// L'onglet du studio est souvent en arrière-plan pendant une production : son titre dit s'il faut revenir
$effect(() => {
  const t = P?.title || '';
  document.title = !t
    ? 'ClipClap'
    : problems.length && !production.running
      ? `À régler · ${t}`
      : production.running
        ? `En cours · ${t}`
        : t;
  return () => {
    document.title = 'ClipClap';
  };
});
function show(j: Job) {
  if (j.group === 'scene' && j.n) sel = j.n;
  requestAnimationFrame(() => {
    const target = document.getElementById(j.group === 'scene' ? 'detail' : `job-${j.id}`);
    target?.scrollIntoView({ block: 'center' });
    const action = document.getElementById(`action-${j.id}`) ?? document.getElementById(`thumb-${j.id}`);
    action?.scrollIntoView({ block: 'nearest' });
    action?.focus({ preventScroll: true });
  });
}
</script>

{#if P}
  {#if historyJob}<TakeHistory job={historyJob} onclose={()=>historyJob=undefined}/>{/if}
  <ProduceStatus {rendu} {d1} {d3} {late} {problems} {reviewed} onquality={() => review?.open()} {onview} onshow={show} onselect={(n) => (sel = n)}>
    <ProblemList {problems} late={production.running ? undefined : late} onshow={show} />
  </ProduceStatus>
  {#key P.id}<MontagePanel {rendu} {d3} {outLabel} {onview} />{/key}

  {#if absent.length}
    <Notice tone="danger" title="Il manque {absent.length > 1 ? 'des images' : 'une image'}">
      <p>{absent.map(production.refLabel).join(', ')}. Ce scénario les réutilise sans les recréer. Importe d'abord la partie précédente, ou ajoute l'image avec
      « Remplacer par un fichier » sur une tâche qui en a besoin.</p>
    </Notice>
  {/if}

  <!-- Les planches sont la première étape : en tête tant qu'il en manque, sous le film ensuite -->
  {#if !d1 && !d3}<SheetList {chars} reuse={!d1} late={!!late} {onview} />{/if}

  <!-- Deux colonnes : le film à gauche, la scène choisie à droite. Cliquer dans la frise change l'inspecteur
       sans déplacer la page. Les livrables passent sous le film. -->
  <div class="grid grid-cols-[minmax(0,1fr)_336px] items-start gap-5">
      <!-- Au montage, garder le cadre vertical même pour les clips les plus courts. -->
      <section aria-labelledby="tFilm" class="grid min-w-0 grid-cols-1 gap-3">
        <div class={sectionHead}>
          <h2 id="tFilm" tabindex="-1" class="scroll-mt-8 text-lg font-semibold">Le film</h2>
          <span class="grow text-sm text-fg-muted">{sceneCount(timeline.length)}, {totalDur}</span>
          <Button variant="secondary" size={d3 ? 'md' : 'sm'} onclick={() => (tiktok = true)}>Aperçu TikTok</Button>
        </div>
        <FilmStrip {shots} montage={d3} bind:selected={sel} />
        <div class="flex flex-wrap items-center gap-3">
          {#key P.id}<MixEditor/>{/key}
          <span class="text-xs text-fg-muted">{production.mix.music && production.mix.volume ? 'Musique à '+production.mix.volume+' %' : 'Sans musique ajoutée'} · {production.mix.yellow?'Texte jaune':'Texte blanc'}</span>
        </div>
      </section>

      {#if scene}
        {#key scene.n}
          <SceneInspector {scene} {alerts} late={!!late} {onview} onhistory={(j) => (historyJob = j)} />
        {/key}
      {/if}

    <section class="col-start-1 grid min-w-0 gap-3" aria-labelledby="tFinish">
      <h2 id="tFinish" class="{sectionHead} text-lg font-semibold">Finitions</h2>
  {#key P.id}
    <DialogueCheck scenes={P.scenes} pending={timeline.some(s=>production.ready['video:'+s.n]&&!s.timing&&repliques(s.vid).length>0)}/>
  {/key}
  {#if reviewed.some(c=>c.url)}
    {#key P.id}
      <QualityReview bind:this={review} {dialogues} clips={reviewed}
        onretry={production.running || production.blockedReason(3) || rendu?.etape || production.progress.montage ? undefined : n => production.runOne(`vid:${n}`)}
        onscene={n=>{const job=jobOf(`vid:${n}`);if(job) show(job)}} />
    {/key}
    {#if reviewed.some(c=>c.url && c.line)}
      <p class="text-xs text-fg-muted">Pour le calage et la vérification des dialogues, ClipClap écoute le français sur ton ordinateur. La première écoute télécharge le modèle.</p>
    {/if}
  {/if}
    </section>
    <Deliverables {chars} {mini} late={!!late} {outLabel} {onview} />
  </div>
  {#if d1 || d3}<SheetList {chars} reuse={!d1} late={!!late} {onview} />{/if}
{/if}

<TikTokPreview
  bind:open={tiktok}
  onscene={(n) => {
    sel = n;
    requestAnimationFrame(() => {
      const detail = document.getElementById('detail');
      detail?.scrollIntoView({ block: 'center' });
      detail?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    });
  }}
/>
