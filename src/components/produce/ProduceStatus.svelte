<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import type { Dialogues } from '@/lib/dialogues.svelte';
import { repliques } from '@/lib/parse';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { type problemGroups, remaining, verdict } from '@/lib/refs';
import { voiceSample } from '@/lib/voice';
import DialogueCheck from '../DialogueCheck.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import MediaProgress from '../MediaProgress.svelte';
import QualityReview from '../QualityReview.svelte';
import { card } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';

// Barre d'état de Produire : où en est le film, et la seule action principale de l'écran.
let {
  children,
  rendu,
  d1,
  d3,
  late,
  problems,
  reviewed,
  dialogues,
  onview,
  onshow,
  onselect,
}: {
  children: Snippet;
  rendu?: EtatMontage;
  d1: boolean;
  d3: boolean;
  /** Demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération */
  late?: Job;
  problems: ReturnType<typeof problemGroups<Job>>;
  reviewed: ComponentProps<typeof QualityReview>['clips'];
  dialogues: Dialogues;
  onview: (src: string, video: boolean) => void;
  onshow: (job: Job) => void;
  onselect: (scene: number) => void;
} = $props();
let confirmation = $state<GenerationDialog>();
const P = $derived(production.pkg);
const J = $derived(production.jobs);
const montage = window.studio?.montage;
const timeline = $derived(production.timeline);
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
const active = $derived(Object.values(production.progress));
const left = $derived(remaining(J, production.ready));
// Étapes : 1 planches, 2 scènes + miniature, 3 vidéos ; chacune ne s'ouvre qu'une fois la précédente prête
const has1 = $derived(production.hasStep(1));
const d2 = $derived(production.stepDone(2));
const needsApproval = $derived(production.imagesReady && !production.state.imagesApproved);
// Une seule action principale : la prochaine étape du film
const next = $derived.by(() => {
  // Un film peut déjà avoir tous ses clips sans planches ni miniature (import manuel).
  if (d3 && montage) return { label: rendu?.film ? 'Recréer le MP4' : 'Créer le MP4', run: () => production.creerFilm(), n: 0 };
  if (d3) return { label: 'Préparer le montage', run: () => production.exportMontage(), n: 0 };
  if (has1 && !d1) return { label: 'Générer les planches', run: () => production.runStep(1), n: 1 };
  if (!d2) return { label: 'Générer les images et la miniature', run: () => production.runStep(2), n: 2 };
  if (needsApproval) return { label: 'Valider les images', run: () => production.approveImages(), n: 2 };
  return { label: 'Générer les vidéos', run: () => production.runStep(3), n: 3 };
});
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
</script>

{#if P}
<!-- Barre d'état : où en est le film, et la prochaine étape -->
<section aria-label="Avancement" class="{card} grid gap-4">
  <div class="flex flex-wrap items-center gap-3">
    {#if rendu?.etape}
      <Notice tone="info" title="Montage · {rendu.progression} %" class="grow"><p>{rendu.etape}</p></Notice>
      <Button onclick={()=>montage.annuler(rendu?.projet ?? '').catch(e=>production.report(e))}>Arrêter le montage</Button>
    {:else if production.progress.montage}
      <p class="text-sm text-fg-muted">Garde le Studio ouvert pendant la préparation des fichiers. Tu lanceras ensuite le montage sur ton ordinateur.</p>
    {:else if production.running}
      <span class="flex items-center gap-2 font-semibold text-info"><span class="size-2.5 rounded-full bg-info"></span>{production.statutTravail('pkg:'+production.pkg?.id) ?? 'Production en cours'}</span>
      <span class="min-w-36 flex-1 text-sm text-fg-muted">Tu peux ouvrir un autre film ou fermer la fenêtre. Laisse l’ordinateur allumé.</span>
      <Button
        disabled={production.pausing}
        title={production.pausing ? 'Déjà demandé : la tâche en cours se termine, puis la production s’arrête' : 'La tâche en cours va au bout et son fichier est gardé ; la suite ne démarre pas'}
        onclick={() => production.pauseAfter()}>{production.pausing ? 'Arrêt après cette tâche…' : 'Arrêter après cette tâche'}</Button>
      <Button title="Abandonne aussi la tâche en cours" onclick={() => production.stopAll()}>Arrêter tout de suite</Button>
    {:else if late}
      {#if !production.st(late).request}
        <Button disabled={production.running} onclick={() => production.keepPrevious(late.id)}>Oublier l’ancienne demande</Button>
        <span class="text-sm text-fg-muted">{late.label} · Ajoute le fichier à la main si tu l’as déjà reçu.</span>
      {:else}
      <div class="min-w-0 max-w-full"><Button variant="primary" fullWidth title={late.label} onclick={() => production.collectOne(late.id)}><span class="truncate">{production.st(late).collectionFailed ? 'Réessayer la récupération' : 'Récupérer'} : {late.label}</span></Button></div>
      {#if production.st(late).collectionFailed}
        {@const task = late}
        {@const reason = production.blockedJob(task)}
        <div class="grid w-full gap-2">
          <Notice tone="warning" title="Récupération impossible">{production.st(task).err} Ta demande est conservée.</Notice>
          <div class="flex flex-wrap gap-2">
            <FileButton size="sm" accept={task.kind === 'video' ? 'video/*' : 'image/*'} onpick={(file) => production.replaceMedia(task.out, file)}>Ajouter le fichier à la main</FileButton>
            <Button size="sm" disabled={!!reason} title={reason} onclick={() => confirmation?.open()}>Nouvelle {task.kind === 'video' ? 'vidéo' : 'image'} · 1 génération de plus</Button>
            {#if reason}
              <Button size="sm" variant="ghost" title="La copie ne sera plus recherchée dans ce film" onclick={()=>production.keepPrevious(task.id)}>Oublier cette demande</Button>
              <p class="text-sm text-fg-muted">{reason}</p>
            {/if}
          </div>
          {#key task}
            <GenerationDialog bind:this={confirmation} label={task.label} video={task.kind === 'video'} pending ready={!!production.ready[task.out]} onconfirm={() => production.runOne(task.id)} />
          {/key}
        </div>
      {:else}
        <span class="text-sm text-fg-muted">Recherche la copie locale avant de redemander une {late.kind === 'image' ? 'image' : 'vidéo'}.</span>
      {/if}
      {/if}
    {:else}
      <Button variant="primary" onclick={next.run}>{next.label}</Button>
      {#if needsApproval && !d3}
        <span class="text-sm text-fg-muted">Vérifie toutes les images avant de passer aux vidéos.</span>
      {:else if d3 && reviewed.some(c=>c.report?.warnings.length)}
        <span role="status" class="text-sm text-fg-muted">Vidéos disponibles. Vérifie les alertes avant le montage.</span>
      {:else if d3 && left}
        <span class="text-sm text-fg-muted">Tes vidéos sont prêtes à assembler.</span>
      {:else if left}
        <span class="text-sm text-fg-muted">{left}</span>
      {:else}
        <span class="font-semibold text-success">Tout est prêt</span>
        {#if needsApproval}
          <Button variant="ghost" onclick={() => production.approveImages()}>Valider les images pour refaire des vidéos</Button>
        {/if}
      {/if}
      <span class="grow"></span>
      {#if d3 && montage}
        <!-- Le montage assemble les vidéos : sans elles, l'export ne sert à rien -->
        <Button variant="ghost" onclick={() => production.exportMontage()}
          >Préparer le montage</Button>
      {/if}
    {/if}
  </div>
  <p role="status" aria-live="polite" class={problems.length || (production.running && !active.length) ? 'text-sm font-semibold' : 'sr-only'}>
    {#if !production.progress.montage && (!active.length || problems.length)}
      {d3 && !production.running && !problems.length ? '' : verdict(production.running, [], problems.length)}
    {/if}
  </p>
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={()=>production.operationError=''}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  {@render children()}
  {#if pilot && !production.running && !late && !problems.length}
    {@const clip = production.urls[pilot.out]}
    <div class="flex flex-wrap items-center gap-3">
      {#if clip}
        <Button onclick={() => onview(clip, true)}>Écouter la scène {pilot.n}</Button>
        <Button variant="ghost" onclick={() => pilot && onshow(pilot)}>Voir la scène pour la refaire</Button>
        <span class="text-sm text-fg-muted">La suite gardera cette vidéo.</span>
      {:else}
        <Button onclick={() => { if (!pilot) return; if (pilot.n) onselect(pilot.n); production.runOne(pilot.id); }}>Tester la voix sur la scène {pilot.n}</Button>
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
  {#key P.id}
    <DialogueCheck scenes={P.scenes} pending={timeline.some(s=>production.ready['video:'+s.n]&&!s.timing&&repliques(s.vid).length>0)}/>
  {/key}
  {#if reviewed.some(c=>c.url)}
    {#key P.id}
      <QualityReview {dialogues} clips={reviewed} onscene={n=>{const job=jobOf(`vid:${n}`);if(job) onshow(job)}} />
    {/key}
  {/if}
</section>
{/if}
