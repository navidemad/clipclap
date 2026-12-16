<script lang="ts">
import { Dialogues } from '@/lib/dialogues.svelte';
import { toast } from '@/lib/feedback.svelte';
import { repliques } from '@/lib/parse';
import { montageSteps, os } from '@/lib/platform';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production, projects } from '@/lib/production.svelte';
import { Quality } from '@/lib/quality.svelte';
import { problemGroups, remaining, remedies, verdict } from '@/lib/refs';
import { applyRemedy } from '@/lib/remedy';
import { settings } from '@/lib/settings.svelte';
import { stateOf } from '@/lib/states';
import { durationLabel, sceneCount } from '@/lib/text';
import { safe } from '@/lib/util';
import { voiceSample } from '@/lib/voice';
import DialogueCheck from './DialogueCheck.svelte';
import FilmStrip from './FilmStrip.svelte';
import JobActions from './JobActions.svelte';
import MediaProgress from './MediaProgress.svelte';
import MixEditor from './MixEditor.svelte';
import QualityReview from './QualityReview.svelte';
import SubtitleEditor from './SubtitleEditor.svelte';
import TakeHistory from './TakeHistory.svelte';
import Thumb from './Thumb.svelte';
import ThumbnailEditor from './ThumbnailEditor.svelte';
import TikTokPreview from './TikTokPreview.svelte';
import { btn, btnQuiet, btnSm, card, fieldInline } from './ui';
import Button from './ui/Button.svelte';
import StatusBadge from './ui/StatusBadge.svelte';

let { onview }: { onview: (src: string, video: boolean) => void } = $props();

async function findScript(copy: boolean) {
  const script = production.state.script;
  if (!script) return;
  try {
    const command = await window.studio.telechargements.script(script.id, script.relative, copy);
    if (!copy) return;
    if (!command) return toast('Utilise les étapes manuelles ci-dessous.');
    await navigator.clipboard.writeText(command);
    toast('Commande copiée. Colle-la dans le Terminal et appuie sur Entrée.');
  } catch {
    toast('Script introuvable. Prépare à nouveau le montage ou suis les étapes manuelles.');
  }
}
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
let source = $state('');
const previous = $derived(projects.list.filter((item) => item.key.startsWith('pkg:') && item.key !== `pkg:${P?.id}`));
const chars = $derived(J.filter((j) => j.group === 'char'));
const mini = $derived(J.find((j) => j.group === 'mini'));
const timeline = $derived(production.timeline);
const totalDur = $derived(durationLabel(timeline.reduce((a, s) => a + s.dur, 0)));
const counts = $derived.by(() => {
  const c = (f: (j: (typeof J)[number]) => boolean) => {
    const l = J.filter(f);
    return [l.filter((j) => production.ready[j.out]).length, l.length] as const;
  };
  const rows: [string, readonly [number, number]][] = [
    ['Planches', c((j) => j.group === 'char')],
    ['Images de départ', c((j) => j.group === 'scene' && j.kind === 'image')],
    ['Vidéos', c((j) => j.kind === 'video')],
  ];
  if (J.some((j) => j.group === 'mini')) rows.push(['Miniature', c((j) => j.group === 'mini')]);
  return rows.filter(([, [, total]]) => total > 0);
});
const outLabel = $derived(
  `${production.outDir ? production.outDir.name : `Téléchargements/${safe(settings.folder)}`}/${production.folder}`,
);
const active = $derived(Object.values(production.progress));
const left = $derived(remaining(J, production.ready));
// Étapes : 1 planches, 2 scènes + miniature, 3 vidéos ; chacune ne s'ouvre qu'une fois la précédente prête
const has1 = $derived(production.hasStep(1));
const d1 = $derived(production.stepDone(1));
const d2 = $derived(production.stepDone(2));
const d3 = $derived(production.hasStep(3) && production.stepDone(3));
const needsApproval = $derived(production.imagesReady && !production.state.imagesApproved);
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
const next = $derived.by(() => {
  // Un film peut déjà avoir tous ses clips sans planches ni miniature (import manuel).
  if (d3 && montage) return { label: rendu?.film ? 'Recréer le MP4' : 'Créer le MP4', run: () => production.creerFilm(), n: 0 };
  if (d3) return { label: 'Préparer le montage', run: () => production.exportMontage(), n: 0 };
  if (has1 && !d1) return { label: 'Générer les planches', run: () => production.runStep(1), n: 1 };
  if (!d2) return { label: 'Générer les images et la miniature', run: () => production.runStep(2), n: 2 };
  if (needsApproval) return { label: 'Valider les images', run: () => production.approveImages(), n: 2 };
  return { label: 'Générer les vidéos', run: () => production.runStep(3), n: 3 };
});
let historyJob = $state<Job>();
let sel = $state(1);
let tiktok = $state(false);
$effect(() => {
  if (P && !P.scenes.some((s) => s.n === sel)) sel = P.scenes[0]?.n ?? 1;
});
const scene = $derived(timeline.find((s) => s.n === sel));
// Scènes dont la vidéo manque : ce qui rend un montage déjà préparé périmé
const staleScenes = $derived(
  J.filter((j) => j.kind === 'video' && !production.ready[j.out])
    .map((j) => `scène ${j.n}`)
    .join(', '),
);
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
// État d'une tâche dans la frise : symbole et mot, jamais la couleur seule (src/lib/states.ts)
const pill = (id: string) => {
  const j = jobOf(id);
  const s = j ? production.st(j) : undefined;
  return stateOf(!!j, !!j && !!production.ready[j.out], s?.st, s?.pendingResult);
};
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
    ? 'Studio local'
    : problems.length && !production.running
      ? `À régler · ${t}`
      : production.running
        ? `En cours · ${t}`
        : t;
  return () => {
    document.title = 'Studio local';
  };
});
function show(j: Job) {
  if (j.group === 'scene' && j.n) sel = j.n;
  requestAnimationFrame(() => document.getElementById(j.group === 'scene' ? 'detail' : `job-${j.id}`)?.scrollIntoView({ block: 'center' }));
}
</script>

{#snippet sheets()}
  {#if chars.length}
    <section aria-labelledby="tChars" class="grid gap-3">
      <div class="flex flex-wrap items-baseline gap-3">
        <h2 id="tChars" class="text-lg font-semibold">Personnages</h2>
        <p class="text-sm text-fg-muted">Chaque film garde ses propres planches.</p>
      </div>
      {#if !d1}
        <details>
          <summary class="w-fit cursor-pointer text-sm font-semibold text-link">Réutiliser les planches d’un autre film</summary>
          <div class="mt-2 flex flex-wrap items-center gap-3">
            <label class="text-sm">Copier les planches manquantes depuis
              <select class="{fieldInline} max-w-80" bind:value={source}>
                <option value="">Choisis un film</option>
                {#each previous as item (item.key)}
                  <option value={item.key.slice(4)}>{item.title} · {item.origin}</option>
                {/each}
                <option value="legacy">Anciennes planches partagées</option>
              </select>
            </label>
            {#if source && !production.running}
              <button type="button" class="{btn} {btnSm}" onclick={() => production.copySheets(source)}>Copier les planches de même nom</button>
            {/if}
          </div>
        </details>
      {/if}
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {#each chars as j (j.id)}
          <article id="job-{j.id}" class="bg-card border border-border-subtle rounded-card p-4 flex gap-4 items-start">
            <Thumb job={j} {onview} />
            <div class="min-w-0 flex-1 flex flex-col gap-2.5 [overflow-wrap:anywhere]">
              <h3 class="font-semibold">{j.name}</h3>
              <JobActions awaitingResult={!!late} job={j} />
            </div>
          </article>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#if P}
  {#if historyJob}<TakeHistory job={historyJob} onclose={()=>historyJob=undefined}/>{/if}
  <!-- Barre d'état : où en est le film, et la prochaine étape -->
  <section aria-label="Avancement" class="{card} grid gap-4">
    <div class="flex flex-wrap items-center gap-3">
      {#if rendu?.etape}
        <div class="grow rounded-control bg-warning-soft p-3" role="status" aria-live="polite">
          <span class="font-semibold text-warning">Montage · {rendu.progression} %</span>
          <span class="ml-3 text-sm">{rendu.etape}</span>
        </div>
        <button type="button" class={btn} onclick={()=>montage.annuler(rendu?.projet ?? '').catch(e=>production.report(e))}>Arrêter le montage</button>
      {:else if production.progress.montage}
        <p class="text-sm text-fg-muted">Garde le Studio ouvert pendant la préparation des fichiers. Tu lanceras ensuite le montage sur ton ordinateur.</p>
      {:else if production.running}
        <span class="flex items-center gap-2 font-semibold text-warning"><span class="size-2.5 rounded-full bg-warning"></span>{production.statutTravail('pkg:'+production.pkg?.id) ?? 'Production en cours'}</span>
        <span class="min-w-36 flex-1 text-sm text-fg-muted">Tu peux ouvrir un autre film ou fermer la fenêtre. Laisse l’ordinateur allumé.</span>
        <button
          type="button"
          class={btn}
          disabled={production.pausing}
          title={production.pausing ? 'Déjà demandé : la tâche en cours se termine, puis la production s’arrête' : 'La tâche en cours va au bout et son fichier est gardé ; la suite ne démarre pas'}
          onclick={() => production.pauseAfter()}>{production.pausing ? 'Arrêt après cette tâche…' : 'Arrêter après cette tâche'}</button
        >
        <button type="button" class={btn} title="Abandonne aussi la tâche en cours" onclick={() => production.stopAll()}>Arrêter tout de suite</button>
      {:else if late}
        {#if !production.st(late).request}
          <Button disabled={production.running} onclick={() => production.keepPrevious(late.id)}>Oublier l’ancienne demande</Button>
          <span class="text-sm text-fg-muted">{late.label} · Ajoute le fichier à la main si tu l’as déjà reçu.</span>
        {:else}
        <div class="min-w-0 max-w-full"><Button variant="primary" fullWidth title={late.label} onclick={() => production.collectOne(late.id)}><span class="truncate">Récupérer : {late.label}</span></Button></div>
        <span class="text-sm text-fg-muted">Recherche la copie locale avant de redemander une {late.kind === 'image' ? 'image' : 'vidéo'}.</span>
        {/if}
      {:else}
        {#if next.n}
          <span class="text-sm font-semibold">Étape {next.n} sur 3 · {next.n === 3 ? 'Grok Imagine' : 'Codex'}</span>
        {/if}
        <Button variant="primary" onclick={next.run}>{next.label}</Button>
        {#if needsApproval && !d3}
          <span class="text-sm text-fg-muted">Vérifie toutes les images avant de passer aux vidéos.</span>
        {:else if d3 && reviewed.some(c=>c.report?.warnings.length)}
          <span class="text-sm text-fg-muted">Vérifie les alertes avant d’assembler ton film.</span>
        {:else if d3 && left}
          <span class="text-sm text-fg-muted">Tes vidéos sont prêtes à assembler.</span>
        {:else if left}
          <span class="text-sm text-fg-muted">{left}</span>
        {:else}
          <span class="font-semibold text-success">Tout est prêt</span>
          {#if needsApproval}
            <button type="button" class={btnQuiet} onclick={() => production.approveImages()}>Valider les images pour refaire des vidéos</button>
          {/if}
        {/if}
        {#if problems.length === 1}
          {@const problem = problems[0].job}
          <button type="button" class={btnQuiet} onclick={() => show(problem)}>Voir le blocage · {problem.label}</button>
        {/if}
        <span class="grow"></span>
        {#if next.n || (d3 && montage)}
          <!-- Le montage assemble les vidéos : sans elles, l'export ne sert à rien -->
          <button type="button" class={btnQuiet} disabled={!d3} title={d3 ? '' : 'Possible quand toutes les vidéos sont prêtes'} onclick={() => production.exportMontage()}
            >Préparer le montage</button
          >
        {/if}
      {/if}
    </div>
    {#key P.id}
      <DialogueCheck scenes={P.scenes} pending={timeline.some(s=>production.ready['video:'+s.n]&&!s.timing&&repliques(s.vid).length>0)}/>
    {/key}
    {#if clips.some(c=>c.url)}
      {#key P.id}
        <QualityReview {dialogues} clips={reviewed} onscene={n=>{const job=jobOf(`vid:${n}`);if(job) show(job)}} />
      {/key}
    {/if}
    {#if pilot && !production.running && !late}
      {@const clip = production.urls[pilot.out]}
      <div class="flex flex-wrap items-center gap-3">
        {#if clip}
          <button type="button" class={btn} onclick={() => onview(clip, true)}>Écouter la scène {pilot.n}</button>
          <button type="button" class={btnQuiet} onclick={() => pilot && show(pilot)}>Voir la scène pour la refaire</button>
          <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
        {:else}
          <button type="button" class={btn} onclick={() => { if (pilot) { sel = pilot.n ?? sel; production.runOne(pilot.id); } }}>Tester la voix sur la scène {pilot.n}</button>
          <span class="text-sm text-fg-muted">Génère uniquement cette scène de {pilot.duration} s pour vérifier la prononciation.</span>
        {/if}
      </div>
    {/if}

    <div class="grid auto-cols-fr grid-flow-col gap-5">
      {#each counts as [name, [a, b]] (name)}
        <div>
          <div class="flex justify-between text-xs"><span class="text-fg-muted">{name}</span><b class="tabular-nums">{a} sur {b}</b></div>
          <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-sunk" role="progressbar" aria-label={name} aria-valuemin={0} aria-valuemax={b} aria-valuenow={a}>
            <i class="block h-full origin-left bg-success move" style:transform={`scaleX(${b ? a / b : 0})`}></i>
          </div>
        </div>
      {/each}
    </div>
    {#each active as live (live.id)}
      <MediaProgress {live} />
    {/each}
    <p role="status" aria-live="polite" class={production.running && (problems.length || !active.length) ? 'text-sm text-fg-muted' : 'sr-only'}>
      {#if !production.progress.montage && (!active.length || problems.length)}{verdict(production.running, [], problems.length)}{/if}
    </p>
  </section>

  <!-- Région toujours présente : un échec qui arrive pendant la production est annoncé -->
  <div class="contents" aria-live="polite">
  {#if problems.length > 1}
    <details class="rounded-card border border-border-subtle border-l-4 border-l-danger bg-card px-5 py-3" aria-label="À régler">
      <summary class="cursor-pointer text-sm font-semibold text-danger">À régler ({problems.length})</summary>
      <ul class="mt-3 divide-y divide-border-strong">
        {#each problems as { job: j, state: s, waiting } (j.id)}
          {@const fix = s.st === 'err' && s.err ? remedies(s.err, production.service(j), !!production.st(j).request && s.pendingResult)[0] : undefined}
          <li class="flex items-center gap-3 py-3 text-sm first:pt-0 last:pb-0">
            <span class="grid min-w-0 grow gap-1 [overflow-wrap:anywhere]">
              <b>{j.label}{s.st === 'blocked' ? ' · Bloquée' : ''}</b>
              <span class="text-fg-muted">{s.err || 'La tâche a échoué. Relance-la pour réessayer.'}</span>
              {#if waiting.length}
                <span class="text-xs text-fg-muted">En attente · {waiting.map((w) => w.label).join(', ')}</span>
              {/if}
            </span>
            <!-- Le geste qui règle la cause, sur la ligne : pas besoin d'ouvrir la scène pour le trouver -->
            {#if fix}
              <button
                type="button"
                class="{btn} {btnSm} shrink-0"
                disabled={fix.action === 'collect' && production.running}
                title={fix.action === 'collect' && production.running ? 'Une production est en cours : attends la fin, ou clique sur Arrêter' : fix.label}
                onclick={() => applyRemedy(j, fix)}>{fix.short ?? fix.label}</button
              >
            {/if}
            <button type="button" class="{btnQuiet} {btnSm} shrink-0" onclick={() => show(j)}>Voir</button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  </div>

  {#if rendu?.film || rendu?.erreur}
    <section aria-label="Dernier montage" class="{card} grid gap-2" role="status" aria-live="polite">
      {#if rendu.erreur}<p class="text-warning">{rendu.erreur} Tu peux relancer le montage ou préparer les fichiers pour le faire à la main.</p>{/if}
      {#if rendu.film}
        {@const film=rendu.film}
        <div class="flex flex-wrap items-center gap-3">
          <div class="min-w-0 flex-1">
            <h2 class="text-lg font-semibold">Dernier MP4 vérifié</h2>
            <p class="text-sm text-fg-muted [overflow-wrap:anywhere]">{film.relatif} · 720 × 1 280 · 30 images/s</p>
          </div>
          <button type="button" class={btn} onclick={()=>onview('/films/'+film.jeton,true)}>Regarder le film</button>
          <button type="button" class={btnQuiet} onclick={()=>montage.montrer(rendu?.projet ?? '').catch(()=>toast('Film introuvable. Relance le montage.'))}>Montrer le fichier</button>
        </div>
        {#if film.mode==='separes'}<p class="text-warning">Les sous-titres sont sur une piste séparée. TikTok ne les affichera pas.</p>{/if}
      {/if}
    </section>
  {/if}
  {#if production.montageError && d3}
    <p role="alert" class="rounded-control border border-danger bg-danger-soft p-3 text-sm [overflow-wrap:anywhere]">
      <strong>Préparation interrompue.</strong> {production.montageError}
      <span class="block">Une fois le problème réglé, relance « Préparer le montage ».</span>
    </p>
  {:else if production.state.exported && !production.progress.montage}
    <section aria-labelledby="tMontage" class="{card} grid gap-2" role="status">
      <!-- Le titre dit l'état réel : des fichiers de montage périmés ne sont pas « prêts » -->
      <h2 id="tMontage" class="text-lg font-semibold">{d3 ? 'Assemble ton film sur ton ordinateur' : 'Prépare à nouveau le montage'}</h2>
      {#if !d3}<p class="text-sm text-warning"><StatusBadge status="blocked" label="Montage bloqué" /> Vérifie les vidéos modifiées ou manquantes ({staleScenes}). Quand elles sont prêtes, clique sur « Préparer le montage ».</p>{/if}
      {#if d3}
        <p class="text-sm text-fg-muted">Les fichiers sont prêts. Lance le script pour suivre les 4 étapes du montage avec FFmpeg dans {os==='windows'?'la fenêtre de commande':'le Terminal'}.</p>
        <p class="text-xs text-fg-muted">Le script réutilise les plans inchangés. Pour libérer de la place après le montage, tu peux supprimer le dossier .studio-cache du film. Le prochain montage recalculera les plans.</p>
        {#if production.state.script}
          <div class="flex flex-wrap gap-2">
            <button type="button" class={btn} onclick={()=>findScript(false)}>Montrer {os==='windows'?'montage.bat':'montage.sh'} dans son dossier</button>
            {#if os==='mac'}
              <button type="button" class={btn} onclick={()=>findScript(true)}>Copier la commande de montage</button>
            {/if}
          </div>
          {#if os==='mac'}<p class="text-sm">Colle la commande dans le Terminal et appuie sur Entrée. Tu peux aussi suivre ces étapes manuelles.</p>{/if}
        {/if}
        <ol class="list-decimal space-y-2 pl-5 text-sm marker:font-semibold marker:text-link [overflow-wrap:anywhere]">
          {#each montageSteps(production.state.exportFolder ?? outLabel) as step (step)}<li>{step}</li>{/each}
        </ol>
      {/if}
    </section>
  {/if}

  {#if absent.length}
    <div role="alert" class="rounded-lg border border-danger bg-danger-soft px-4 py-3">
      <b>Il manque {absent.length > 1 ? 'des images' : 'une image'} :</b>
      {absent.map(production.refLabel).join(', ')}. Ce package les réutilise sans les recréer. Importe d'abord la partie précédente, ou ajoute l'image avec
      « Remplacer par un fichier » sur une tâche qui en a besoin.
    </div>
  {/if}

  <!-- Les planches sont la première étape : en tête tant qu'il en manque, sous le film ensuite -->
  {#if !d1 && !d3}{@render sheets()}{/if}

  <!-- Deux colonnes : le film à gauche, la scène choisie à droite. Cliquer dans la frise change l'inspecteur
       sans déplacer la page. Les livrables passent sous le film. -->
  <div class="grid grid-cols-[minmax(0,1fr)_336px] items-start gap-5">
      <!-- Au montage, garder le cadre vertical même pour les clips les plus courts. -->
      <section aria-labelledby="tFilm" class="{card} grid min-w-0 grid-cols-1 gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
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
        {@const im = jobOf(`img:${scene.n}`)}
        {@const vi = jobOf(`vid:${scene.n}`)}
        <!-- Inspecteur de la scène : il suit la page tant que la frise est à l'écran -->
        <section id="detail" aria-labelledby="tScene" class="{card} sticky top-4 col-start-2 row-span-2 row-start-1 grid gap-3">
          <header class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="tScene" class="text-lg font-semibold">Scène {scene.n} : {scene.title}</h2>
            <span class="rounded-full bg-sunk px-2.5 py-0.5 text-xs font-bold">{durationLabel(scene.dur)}</span>
          </header>
          {#if alerts.length}
            <div class="grid gap-1 rounded-md bg-warning-soft p-3 text-sm text-warning">
              <strong>À vérifier</strong>
              {#each alerts as alert (alert)}<p>{alert}</p>{/each}
            </div>
          {/if}
          {#if scene.change}<p class="text-sm text-fg-muted">{scene.change}</p>{/if}
          {#each [[im, "Image · Codex"], [vi, 'Vidéo · Grok Imagine']] as const as [j, title] (title)}
            {#if j}
              {@const count=production.takesFor(j.out).length}
              <div class="grid grid-cols-[80px_minmax(0,1fr)] items-start gap-3 rounded-md bg-app p-3 [overflow-wrap:anywhere]">
                <Thumb job={j} {onview} />
                <div class="grid gap-2">
                  <h3 class="text-sm font-semibold">{title}</h3>
                  <JobActions awaitingResult={!!late} job={j} />
                  {#if count}
                    <button class="{btn} {btnSm}" disabled={production.running||!!late} title={late?'Récupère la demande en attente.':production.running?'Attends la fin de la production.':undefined} onclick={()=>historyJob=j}>Voir les prises ({count+Number(!!production.ready[j.out])})</button>
                  {/if}
                  {#if j.kind === 'image' && j.refs.length}<p class="text-xs text-fg-muted">Avec : {j.refs.map(production.refLabel).join(', ')}</p>{/if}
                </div>
              </div>
            {/if}
          {/each}
          {#if vi && production.ready[vi.out] && repliques(scene.vid).length}
          {#key P.id+vi.out+production.st(vi).at}
          <SubtitleEditor {scene}/>
          {/key}
          {/if}
        </section>
      {/if}

    <aside class="col-start-1 grid grid-cols-[minmax(250px,1fr)_minmax(0,1fr)] items-start gap-5 [overflow-wrap:anywhere]" aria-label="Fichiers et miniature">
      {#if production.thumbnail}
        <section id="job-mini" aria-labelledby="tMini" class="grid col-span-2 grid-cols-[7rem_minmax(0,1fr)] items-start gap-3 rounded-card border border-border-subtle bg-card p-4">
          {#if mini}<Thumb job={mini} {onview} />{/if}
          <div class="grid min-w-0 gap-2 {mini ? '' : 'col-span-2'}">
            <h2 id="tMini" class="text-lg font-semibold">Miniature TikTok</h2>
            {#if mini?.thumbnail}
              <p class="text-sm text-fg-muted">Prochaine image · {mini.thumbnail.title}{mini.thumbnail.part ? ` · Partie ${mini.thumbnail.part}` : ''}</p>
            {/if}
            {#if mini?.refs.length}<p class="text-xs text-fg-muted">Avec {mini.refs.map(production.refLabel).join(', ')}</p>{/if}
            {#key P.id}
              <ThumbnailEditor initial={production.thumbnail} sheets={chars} onsave={value=>production.setThumbnail(value)}
                missing={!mini} ready={production.ready.mini}
                reason={production.running ? 'Attends la fin de la production.' : mini && production.awaitingResult(mini) ? 'Récupère d’abord la miniature.' : undefined} />
            {/key}
            {#if mini}
              <JobActions awaitingResult={!!late} job={mini} />
              {#if production.ready.mini && mini.thumbnail && !late && !production.blockedJob(mini)}
                <button type="button" class="{btnQuiet} {btnSm} justify-self-start" disabled={production.running} title={production.running?'Attends la fin de la production.':'Demander une nouvelle image à Codex'} onclick={()=>production.runOne('mini')}>Refaire la miniature</button>
              {/if}
            {/if}
          </div>
        </section>
      {/if}
      <section aria-labelledby="tFiles" class="grid content-start gap-1">
        <h2 id="tFiles" class="px-3 text-xs font-semibold text-fg-muted">Fichiers du film</h2>
        <p class="px-3 text-xs text-fg-muted">Les images restent dans le studio. Clique sur « Télécharger » pour en garder une dans ton dossier.</p>
        <p class="select-text px-3 py-1 font-mono text-xs wrap-anywhere">{outLabel}</p>
        <button type="button" class="{btnQuiet} {btnSm} justify-start" onclick={() => production.chooseOutDir()}
          >{production.outDir ? 'Changer le dossier de sortie' : 'Choisir le dossier de sortie'}</button
        >
        <button type="button" class="{btnQuiet} {btnSm} justify-start" onclick={() => production.saveAll()}>Télécharger tous les fichiers</button>
        <button type="button" class="{btnQuiet} {btnSm} justify-start" disabled={production.running || production.backingUp} title={production.running || production.backingUp ? "Attends la fin de la production ou de la sauvegarde" : undefined} onclick={() => production.backup()}>Sauvegarder le film</button>
        <p role="status" class="px-3 text-xs text-fg-muted">{production.backingUp ? 'Sauvegarde en cours…' : 'Le fichier .studio contient le scénario et les médias prêts. Ouvre-le avec « Importer un package ».'}</p>
      </section>
    </aside>
  </div>
  {#if d1 || d3}{@render sheets()}{/if}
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
