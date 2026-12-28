<script lang="ts">
import AudioLines from '@lucide/svelte/icons/audio-lines';
import Captions from '@lucide/svelte/icons/captions';
import Check from '@lucide/svelte/icons/check';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import type { Proposition } from '@/lib/controles';
import { differences } from '@/lib/dialogues.svelte';
import { type Job, production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { avisGarde } from '@/lib/relecture';
import type { Timing } from '@/lib/timing';
import { coutReprise, type Verification } from '@/lib/verification.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';

// Un problème, ce qui changerait, et deux réponses : refaire ou garder tel quel. Refaire une prise passe toujours par sa confirmation.
let {
  proposition,
  clip,
  calages,
  verification,
  onscene,
  onretry,
}: {
  proposition: Proposition;
  clip?: Reviewed;
  calages: { n: number; times: Timing[] }[];
  verification: Verification;
  onscene: (n: number) => void;
  /** Absent quand aucune vidéo ne peut être demandée. */
  onretry?: (n: number) => void;
} = $props();
const { cle, nature, n } = $derived(proposition);
let confirmation = $state<GenerationDialog>();
let erreur = $state('');
let occupe = $state(false);
const image = $derived<Job | undefined>(nature === 'image' ? production.producer(cle) : undefined);
const vignette = $derived(nature === 'image' ? production.urls[cle] : clip?.report?.first);
const prepare = $derived(n !== undefined && verification.preparation === n);
const attente = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : occupe || verification.preparation !== undefined
      ? 'Attends la fin de l’opération en cours.'
      : undefined,
);
const bloque = $derived(
  attente ??
    (image
      ? production.blockedJob(image)
      : nature === 'video' && !onretry
        ? (production.blockedReason(3) ?? 'Attends la fin du montage.')
        : undefined),
);
const geste = $derived({ video: 'Refaire la vidéo', image: 'Refaire l’image', calage: 'Caler les sous-titres' }[nature]);
const cout = $derived(
  image ? `1 génération sur ${production.service(image)}` : nature === 'video' && n !== undefined ? coutReprise(n) : '',
);
async function agir(faire: () => Promise<string | undefined>) {
  occupe = true;
  erreur = '';
  try {
    erreur = (await faire()) ?? '';
  } catch {
    erreur = 'Non enregistré. Attends la fin de l’opération en cours, puis réessaie.';
  } finally {
    occupe = false;
  }
}
const refaire = () =>
  agir(async () => {
    if (n === undefined) return;
    const refus = await verification.preparer(n, proposition.correction);
    if (refus) return refus;
    if (!onretry) return 'La vidéo ne peut pas être demandée maintenant. Réessaie dans un instant.';
    onretry(n);
  });
const caler = () =>
  agir(async () => {
    for (const { n, times } of calages) await production.setTiming(n, times);
    return undefined;
  });
const garder = () =>
  agir(async () => {
    const avis = production.state.avis ?? {};
    const cles = nature === 'calage' ? calages.map((c) => [`calage:${c.n}`, `video:${c.n}`]) : [[cle, cle]];
    for (const [garde, media] of cles) {
      const url = production.urls[media];
      if (url) await production.noterAvis(garde, avisGarde(url, avis[garde]));
    }
    if (clip?.url) production.dialogues.accept(clip.url);
    return undefined;
  });
</script>

{#snippet mots(texte: string, autre: string)}
  {#each differences(texte, autre) as { part, changed }, i (i)}{#if changed}<mark class="bg-transparent text-warning underline">{part}</mark>{:else}{part}{/if}{/each}
{/snippet}

<li class="grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-bloc border-b border-border-subtle py-3 text-sm">
  {#if vignette && n !== undefined}
    <button type="button" class="block aspect-[9/16] w-full overflow-hidden rounded-md bg-sunk" aria-label="Voir la scène {n}" onclick={() => onscene(n)}>
      <img src={vignette} alt="" class="size-full object-cover" />
    </button>
  {:else}
    <span class="grid aspect-square w-full place-items-center rounded-md bg-sunk text-fg-muted"><Captions size={24} aria-hidden="true" /></span>
  {/if}
  <div class="grid min-w-0 gap-2 wrap-anywhere">
    <h3 class="font-semibold">{proposition.titre}</h3>
    {#each proposition.constats as constat (constat)}<p class="text-warning">! {constat}</p>{/each}
    {#if clip?.dialogue?.warning && clip.url}
      {#if clip.dialogue.heard}
        <p class="text-xs"><strong>Prévu</strong> · {@render mots(clip.line, clip.dialogue.heard)}</p>
        <p class="text-xs"><strong>Entendu</strong> · {@render mots(clip.dialogue.heard, clip.line)}</p>
      {/if}
      <audio class="h-10 w-full" aria-label="Écouter la scène {n}" controls preload="none" src={clip.url}></audio>
    {/if}
    {#if nature === 'calage'}<p>Le texte se cale sur la voix, sans changer un mot.</p>
    {:else if proposition.correction}<p><strong>Ce qui change</strong> · «&nbsp;{proposition.correction}&nbsp;»</p>{/if}
    {#if image && production.takesFor(cle).length}<p class={hint}>Tu l’as déjà refaite. Si elle te plaît, garde-la.</p>{/if}
    {#if cout}<p class={hint}>{cout}</p>{/if}
    <div class="flex flex-wrap items-center gap-controle">
      <Button size="sm" disabled={!!bloque} title={bloque || undefined} aria-label="{geste} · {proposition.titre}"
        aria-haspopup={nature === 'calage' ? undefined : 'dialog'} onclick={() => (nature === 'calage' ? caler() : confirmation?.open())}>{#if nature === 'calage'}<AudioLines size={16} aria-hidden="true" />{:else}<RefreshCw size={16} aria-hidden="true" />{/if}{geste}</Button>
      <Button size="sm" variant="ghost" disabled={!!attente} title={attente} aria-label="Garder tel quel · {proposition.titre}" onclick={garder}><Check size={16} aria-hidden="true" />Garder tel quel</Button>
    </div>
    <p role="status" class={prepare ? 'text-info' : 'sr-only'}>{#if prepare}{production.ecritureMagi ? 'L’IA réécrit la consigne vidéo. Le prix s’affichera ensuite.' : 'Préparation…'}{/if}</p>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
  </div>
  {#if image}
    <GenerationDialog bind:this={confirmation} label={image.label} video={false} pending={false} ready suite={production.suites(image)}
      onconfirm={() => production.refaireSelonAvis(image)} />
  {:else if nature === 'video'}
    <GenerationDialog bind:this={confirmation} label="Vidéo, scène {n}" video ready pending={false} onconfirm={refaire} />
  {/if}
</li>
