<script lang="ts">
import type { ComponentProps, Snippet } from 'svelte';
import type { EtatMontage } from '@/lib/platform/montage';
import { type Job, production } from '@/lib/production.svelte';
import { qualitySummary } from '@/lib/quality';
import { discardLabel, imageBatchLabel, type problemGroups, recoveryLabel, remaining, verdict } from '@/lib/refs';
import { serviceMessage } from '@/lib/tabs';
import { voiceSample } from '@/lib/voice';
import AccountGuide from '../AccountGuide.svelte';
import DiscardDialog from '../DiscardDialog.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import ImageReview from '../ImageReview.svelte';
import QualityReview from '../QualityReview.svelte';
import StepHead from '../StepHead.svelte';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';
import Lot from './Lot.svelte';

let {
  children,
  head,
  gallery = false,
  onmontage,
  rendu,
  d1,
  d3,
  late,
  problems,
  reviewed,
  onview,
  onshow,
  onselect,
}: {
  children: Snippet;
  head: { path: string; title: string };
  gallery?: boolean;
  onmontage?: () => void;
  rendu?: EtatMontage;
  d1: boolean;
  d3: boolean;
  /** Demande partie sans résultat reçu : la retrouver passe avant toute nouvelle génération */
  late?: Job;
  problems: ReturnType<typeof problemGroups<Job>>;
  reviewed: ComponentProps<typeof QualityReview>['clips'];
  onview: (src: string, video: boolean, imageKey?: string) => void;
  onshow: (job: Job) => void;
  onselect: (scene: number) => void;
} = $props();
let discard = $state<DiscardDialog>();
let confirmation = $state<GenerationDialog>();
const P = $derived(production.pkg);
const heading = $derived(
  late || problems.length
    ? 'À faire maintenant'
    : production.progress.montage || rendu?.etape
      ? 'Suivi du montage'
      : production.running
        ? 'Suivi de la production'
        : head.title,
);
const J = $derived(production.jobs);
const montage = window.studio?.montage;
const active = $derived(Object.values(production.progress));
const left = $derived(remaining(J, production.ready));
// Étapes : 1 planches, 2 scènes + miniature, 3 vidéos ; chacune ne s'ouvre qu'une fois la précédente prête
const has1 = $derived(production.hasStep(1));
const d2 = $derived(production.stepDone(2));
let review = $state<ImageReview>();
const openReview = () => review?.open();
const needsApproval = $derived(production.imagesReady && !production.state.imagesApproved);
const next = $derived.by(() => {
  // Un film peut déjà avoir tous ses clips sans planches ni miniature (import manuel).
  if (d3 && onmontage) return { label: 'Retour au montage', run: onmontage, n: 0 };
  const film = rendu?.film;
  if (d3 && film && !rendu?.erreur) return { label: 'Regarder le film', run: () => onview('/films/' + film.jeton, true), n: 0 };
  if (d3 && montage) return { label: film ? 'Recréer le MP4' : 'Créer le MP4', run: () => production.creerFilm(), n: 0 };
  if (d3) return { label: 'Exporter les fichiers pour un montage manuel', run: () => production.exportMontage(), n: 0 };
  if (has1 && !d1) return { label: 'Générer les planches', run: () => production.runStep(1), n: 1 };
  if (!d2) return { label: imageBatchLabel(J, production.ready), run: () => production.runStep(2), n: 2 };
  if (needsApproval && gallery) {
    const count = J.filter((j) => j.kind === 'image' && j.group !== 'char').length;
    return {
      label: count === 1 ? 'Valider cette image' : count ? 'Valider ces ' + count + ' images' : 'Valider les références',
      run: () => production.approveImages(),
      n: 2,
    };
  }
  if (needsApproval) return { label: 'Valider les images', run: openReview, n: 2 };
  const count = J.filter((j) => j.kind === 'video' && !production.ready[j.out]).length;
  return {
    label: count === 1 ? 'Générer la dernière vidéo' : 'Générer les ' + count + ' vidéos restantes',
    run: () => production.runStep(3),
    n: 3,
  };
});
// Le moteur reprend uniquement les fichiers manquants de l’étape lancée.
const batch = $derived(next.n && !(next.n === 2 && d2) ? J.filter((j) => production.steps[next.n].f(j) && !production.ready[j.out]) : []);
const confirmBatch = $derived(batch.length >= 3 || (next.n === 3 && batch.length > 0));
const retries = $derived(batch.filter((j) => production.st(j).st === 'err'));
let approval = $state<GenerationDialog>();
const jobOf = (id: string) => J.find((j) => j.id === id);
const sample = $derived(next.n === 3 && P ? voiceSample(P.scenes, production.ready) : undefined);
const { pending, flagged, total } = $derived(qualitySummary(reviewed));
const focusAfterRelease = (missing?: Job) => () => {
  if (missing && production.jobs.includes(missing)) onshow(missing);
};
const pilot = $derived(sample ? jobOf(`vid:${sample}`) : undefined);
</script>

{#if P}
<section aria-label="Avancement" class="grid gap-2">
  <StepHead path={head.path} title={heading}>{#if !rendu?.etape && !production.progress.montage && !production.running && !late}{@render primary()}{/if}</StepHead>
  <p role="status" aria-live="polite" class={problems.length || (production.running && !active.length) ? 'text-sm font-semibold' : 'sr-only'}>
    {#if !production.progress.montage && (!active.length || problems.length)}
      {#if d3 && !production.running && !problems.length}
        {#if pending}Analyse en cours · {total - pending} sur {total}{:else if flagged}{flagged} vidéo{flagged > 1 ? 's' : ''} à vérifier.{/if}
      {:else if next.n && !needsApproval && !production.running && !problems.length && production.conn[next.n===3?'grok':'gpt']!=='ok'}Vérifie le compte avant de lancer ce lot.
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
            {serviceMessage(state.err ?? '') || 'ClipClap n’a pas encore reçu le fichier.'}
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
          <DiscardDialog bind:this={discard} job={task} onrelease={focusAfterRelease(missing)}/>
        {/key}
        {#if failed && state.request}
          <details class="border-t border-border-subtle pt-3">
            <summary class="cursor-pointer text-sm text-link">Refaire cette {video?'vidéo':'image'} · 1 génération de plus</summary>
            <div class="mt-3 grid justify-items-start gap-3">
              <ol class="grid list-decimal gap-2 pl-5 text-sm">
                <li>Recherche le résultat ou ajoute ton fichier. Si tu abandonnes la recherche, tu pourras lancer les autres générations.</li>
                {#if missing}
                  <li>Prépare {video ? 'toutes les images du film' : 'les planches'} · {#each images as image,i (image.id)}{i ? ' · ' : ''}<b>{image.label}</b>{/each}.
                    <div class="mt-2 flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="ghost" onclick={() => onshow(missing)}>Voir l’image à ajouter</Button>
                      <FileButton size="sm" accept="image/*" onpick={file=>production.replaceMedia(missing.out,file)}>Ajouter · {missing.label}</FileButton>
                    </div>
                  </li>
                {/if}
                {#if video && !production.state.imagesApproved}
                  <li>Une fois toutes les images prêtes, clique sur « Valider les images » en haut de la page avant de refaire la vidéo.</li>
                {/if}
              </ol>
              {#if !missing}
                {#if video && production.imagesReady && !production.state.imagesApproved}
                  <Button size="sm" onclick={openReview}>Valider les images</Button>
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
      {#if next.n && !needsApproval && !problems.length}
        <div class="w-full"><AccountGuide site={next.n===3?'grok':'gpt'} target="nextStep" /></div>
      {/if}
      {#if batch.length}
        <p id="stepRetry" class="text-sm">{batch.length} génération{batch.length>1?'s':''} sur {production.service(batch[0])} · Durée variable selon le service.
          {#if retries.length}Cette étape relance aussi {#if retries.length === 1}« {retries[0].label} »{:else}les {retries.length} tâches en échec, dont « {retries[0].label} »{/if}.{/if}
        </p>
        {#if confirmBatch}
          {#key batch.map(j=>j.id).join(',')}
            <GenerationDialog bind:this={approval} kept={next.n===3?J.filter(j=>j.kind==='video'&&production.ready[j.out]).map(j=>j.n).join(', '):''} count={batch.length} label={next.label} video={next.n===3} pending={false} ready={false} onconfirm={next.run}/>
          {/key}
        {/if}
      {/if}
      {#if needsApproval && !d3}
        <span class="text-sm text-fg-muted">Cette validation ne lance aucune vidéo.</span>
      {:else if d3 && pending}
        <span class="text-sm text-fg-muted">Analyse en cours · {total - pending} sur {total}</span>
      {:else if d3 && flagged}
        <span class="text-sm text-fg-muted">Vérifie les dialogues et les raccords.</span>
      {:else if d3 && left}
        <span class="text-sm text-fg-muted">Tes vidéos sont prêtes à assembler.</span>
      {:else if left}
        <span class="text-sm text-fg-muted">{left}</span>
      {:else}
        <span class="font-semibold text-success">Tout est prêt</span>
        {#if needsApproval}
          <Button variant="ghost" onclick={openReview}>Valider les images pour refaire des vidéos</Button>
        {/if}
      {/if}
      <span class="grow"></span>
      {#if d3 && montage && !onmontage}
        {#if rendu?.film && !rendu.erreur}<Button onclick={()=>production.creerFilm()}>Recréer le MP4</Button>{/if}
        {#if !production.state.exported || production.montageError}<details class="text-sm">
          <summary class="cursor-pointer text-link">Montage manuel · SRT et scripts</summary>
          <Button variant="ghost" size="sm" onclick={() => production.exportMontage()}>Exporter les fichiers pour un montage manuel</Button>
        </details>{/if}
      {/if}
    {/if}
  </div>
  {#snippet primary()}<Button id="nextStep" variant="primary" aria-haspopup={confirmBatch || next.run===openReview?'dialog':undefined} aria-describedby={batch.length ? "stepRetry" : undefined} onclick={()=>confirmBatch?approval?.open():next.run()}>{next.label}</Button>{/snippet}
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
  <Lot proposer={next.n===3 && !late && !problems.length} pilot={!late&&!problems.length?pilot:undefined} {onview} {onshow} {onselect} counts={!d3||!!onmontage}/>
</section>
{#if needsApproval}
  <ImageReview bind:this={review} {onview} />
{/if}
{/if}
