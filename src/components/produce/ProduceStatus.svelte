<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { qualitySummary } from '@/lib/quality';
import { discardLabel, imageBatchLabel, type problemGroups, recoveryLabel, remaining, verdict } from '@/lib/refs';
import { voiceSample } from '@/lib/voice';
import DiscardDialog from '../DiscardDialog.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import MediaProgress from '../MediaProgress.svelte';
import QualityReview from '../QualityReview.svelte';
import { sectionHead } from '../ui';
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
  onquality,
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
  onquality: () => void;
  onview: (src: string, video: boolean) => void;
  onshow: (job: Job) => void;
  onselect: (scene: number) => void;
} = $props();
let discard = $state<DiscardDialog>();
let confirmation = $state<GenerationDialog>();
const P = $derived(production.pkg);
// Le titre dit ce que la section attend de toi : un geste, de la patience ou la suite.
const heading = $derived(
  late || problems.length
    ? 'À faire maintenant'
    : production.progress.montage || rendu?.etape
      ? 'Suivi du montage'
      : production.running
        ? 'Suivi de la production'
        : 'Prochaine étape',
);
const J = $derived(production.jobs);
const montage = window.studio?.montage;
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
  if (!d2) return { label: imageBatchLabel(J, production.ready), run: () => production.runStep(2), n: 2 };
  if (needsApproval) return { label: 'Valider les images', run: () => production.approveImages(), n: 2 };
  return { label: 'Générer les vidéos', run: () => production.runStep(3), n: 3 };
});
// Le moteur reprend uniquement les fichiers manquants de l’étape lancée.
const retries = $derived(
  next.n && !(next.n === 2 && d2)
    ? J.filter((j) => production.steps[next.n].f(j) && !production.ready[j.out] && production.st(j).st === 'err')
    : [],
);
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const { pending, flagged, total } = $derived(qualitySummary(reviewed));
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
</script>

{#if P}
<section aria-label="Avancement" class="grid gap-4">
  <h2 class="{sectionHead} text-lg font-semibold">{heading}</h2>
  <p role="status" aria-live="polite" class={problems.length || (production.running && !active.length) ? 'text-sm font-semibold' : 'sr-only'}>
    {#if !production.progress.montage && (!active.length || problems.length)}
      {#if d3 && !production.running && !problems.length}
        {#if pending}Analyse en cours · {total - pending} sur {total}{:else if flagged}{flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier. Tu peux monter malgré les alertes.{/if}
      {:else}{verdict(production.running, [], problems.length)}{/if}
    {/if}
  </p>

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
        disabled={production.pausing} aria-describedby={production.pausing ? 'pauseHint' : undefined}
        title={production.pausing ? 'Déjà demandé : la tâche en cours se termine, puis la production s’arrête' : 'La tâche en cours va au bout et son fichier est gardé ; la suite ne démarre pas'}
        onclick={() => production.pauseAfter()}>{production.pausing ? 'Arrêt après cette tâche…' : 'Arrêter après cette tâche'}</Button>
      {#if production.pausing}<span id="pauseHint" class="text-sm text-fg-muted">Arrêt demandé. Le Studio termine la tâche en cours.</span>{/if}
      <Button title="Abandonne aussi la tâche en cours" onclick={() => production.stopAll()}>Arrêter tout de suite</Button>
    {:else if late}
      {@const task = late}
      {@const state = production.st(task)}
      {@const failed = state.collectionFailed}
      {@const images = production.missingImages(task)}
      {@const missing = images[0]}
      {@const reason = production.blockedJob(task)}
      {@const video = task.kind === 'video'}
      <div class="grid w-full gap-3">
        {#if failed}
          <Notice tone="warning" title="{task.label} · Résultat introuvable">
            <p>Le résultat peut encore arriver. Réessaie dans quelques minutes, sans nouvelle génération.</p>
            {#if state.lastCollection}<p class="text-xs">Dernière recherche · {new Date(state.lastCollection).toLocaleString('fr-FR', {dateStyle:'short',timeStyle:'short'})}</p>{/if}
          </Notice>
        {:else if !state.request}
          <Notice tone="warning" title={task.label}>ClipClap ne peut plus rechercher cette ancienne demande.</Notice>
        {:else}
          <Notice tone="warning" title="{task.label} · Résultat en attente">
            {state.err || 'ClipClap n’a pas encore reçu le fichier.'}
          </Notice>
        {/if}
        <p class="text-sm">Pour éviter un double envoi, ClipClap suspend les autres générations du film. {state.request ? 'Rechercher ou ajouter le fichier ne consomme aucune génération.' : 'Si tu as reçu le fichier, ajoute-le ici.'}</p>
        <div class="flex flex-wrap items-center gap-3">
          {#if state.request}
            <div class="min-w-0 max-w-full"><Button fullWidth id="recover-{task.id}" variant="primary" title={task.label} onclick={() => production.collectOne(task.id)}><span class="truncate">{recoveryLabel(task.kind,failed)}{failed ? '' : video ? ' de la scène ' + task.n : ' · '+ task.label}</span></Button></div>
          {/if}
          <FileButton accept={video ? 'video/*' : 'image/*'} onpick={(file) => production.replaceMedia(task.out, file)}>Ajouter le fichier à la main</FileButton>
          <Button size="sm" variant="danger-ghost" aria-haspopup="dialog" onclick={()=>discard?.open()}>{discardLabel(task.kind)}</Button>
        </div>
        {#key task}
          <DiscardDialog bind:this={discard} job={task} onrelease={()=>{if(missing && J.includes(missing)) onshow(missing)}}/>
        {/key}
        {#if failed && state.request}
          <details class="border-t border-border-subtle pt-3">
            <summary class="cursor-pointer text-sm text-link">Refaire cette {video?'vidéo':'image'} · 1 génération de plus</summary>
            <div class="mt-3 grid justify-items-start gap-3">
              {#if images.length}
                <div class="grid gap-1 text-sm">
                  <p>{video ? 'Pour refaire cette vidéo, prépare toutes les images du film.' : 'Prépare les planches avant de lancer les images.'}</p>
                  <p class="text-fg-muted">À ajouter au film · {#each images as image,i (image.id)}{i ? ' · ' : ''}<b>{image.label}</b>{/each}.{video && !production.state.imagesApproved ? ' Pense ensuite à valider les images.' : ''}</p>
                </div>
              {/if}
              {#if missing}
                <p class="text-sm">Tu peux ajouter « {missing.label} » à la main. Pour lancer une génération, récupère le résultat en attente ou abandonne sa recherche.</p>
                <div class="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="ghost" onclick={() => onshow(missing)}>Voir l’image à ajouter</Button>
                  <FileButton size="sm" accept="image/*" onpick={file=>production.replaceMedia(missing.out,file)}>Ajouter l’image manquante</FileButton>
                </div>
              {:else}
                {#if video && production.imagesReady && !production.state.imagesApproved}
                  <Button size="sm" onclick={() => production.approveImages()}>Valider les images</Button>
                {/if}
                {#if reason}<p id="retryReason" class="text-sm">{reason}</p>{/if}
                <Button disabled={!!reason} aria-describedby={reason ? 'retryReason' : undefined} title={reason} onclick={() => confirmation?.open()}>Nouvelle {video ? 'vidéo' : 'image'} · 1 génération de plus</Button>
              {/if}
            </div>
          </details>
          {#key task}
            <GenerationDialog bind:this={confirmation} label={task.label} {video} pending ready={!!production.ready[task.out]} onconfirm={() => production.runOne(task.id)} />
          {/key}
        {/if}
      </div>
    {:else}
      <Button variant="primary" aria-describedby={retries.length ? "stepRetry" : undefined} onclick={next.run}>{next.label}</Button>
      {#if retries.length}
        <p id="stepRetry" class="text-sm">Cette étape relance aussi {#if retries.length === 1}« {retries[0].label} »{:else}les {retries.length} tâches en échec, dont « {retries[0].label} »{/if}.</p>
      {/if}
      {#if needsApproval && !d3}
        <span class="text-sm text-fg-muted">Vérifie toutes les images avant de passer aux vidéos.</span>
      {:else if d3 && pending}
        <span class="text-sm text-fg-muted">Analyse en cours · {total - pending} sur {total}</span>
        <Button size="sm" aria-haspopup="dialog" onclick={onquality}>Voir le contrôle qualité</Button>
      {:else if d3 && flagged}
        <span class="text-sm text-fg-muted">Tu peux monter malgré les alertes.</span>
        <Button size="sm" aria-haspopup="dialog" onclick={onquality}>Contrôle qualité · {flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier</Button>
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
  {@render children()}
  {#if production.operationError}
    <Notice tone="danger">{production.operationError}
      {#snippet aside()}<Button size="sm" onclick={()=>production.operationError=''}>Fermer</Button>{/snippet}
    </Notice>
  {/if}
  {#if production.state.copyMissing}
    <p class="flex flex-wrap items-center gap-2 text-sm">
      <span class="text-warning">Copie à terminer</span>
      <a href="#tFiles" class="text-link underline">Voir les fichiers du film</a>
    </p>
  {/if}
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

  <div class="grid auto-cols-fr grid-flow-col gap-5 border-t border-border-subtle pt-4">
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
</section>
{/if}
