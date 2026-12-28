<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import { prixDollars } from '@/lib/bilan';
import type { Essai } from '@/lib/essais';
import { prixEnviron } from '@/lib/estimation';
import { type Job, production } from '@/lib/production.svelte';
import { estHiggsfield } from '@/lib/tabs';
import { durationLabel } from '@/lib/text';
import GenerationDialog from '../GenerationDialog.svelte';
import { carteListe, pastille } from '../ui';
import Button from '../ui/Button.svelte';

// Une vidéo à essayer : ce qu’elle apprend, sa durée, ce qu’elle coûte. Rien ne part sans la confirmation habituelle.
let {
  essai,
  job,
  prix,
  principal = false,
  onselect,
}: {
  essai: Essai;
  job: Job /** En dollars, une fois demandé à Higgsfield. */;
  prix?: number;
  principal?: boolean;
  onselect: (n: number) => void;
} = $props();
let dialog = $state<GenerationDialog>();
const image = $derived(production.ready[`scene:${essai.n}`] ? production.urls[`scene:${essai.n}`] : undefined);
// Avant la réponse d’Higgsfield, l’ordre de grandeur. Le prix exact se confirme toujours dans sa fenêtre.
const montant = $derived(prix === undefined ? prixEnviron(essai.duree) : prixDollars(prix));
const cout = $derived(
  !estHiggsfield(production.site(job))
    ? `1 génération sur ${production.service(job)}`
    : prix === undefined
      ? `${montant || 'payant'} avec ${production.service(job)}`
      : `${prixDollars(prix)} avec ${production.service(job)}`,
);
function lancer() {
  if (!job.n || production.running || production.ready[job.out] || production.awaitingResult(job) || !production.jobs.includes(job)) return;
  onselect(job.n);
  void production.runOne(job.id);
}
</script>

<li class="{carteListe} grid grid-cols-[var(--colonne-vignette)_minmax(0,1fr)] items-start gap-bloc">
  <div class="aspect-[9/16] overflow-hidden rounded-md bg-sunk">{#if image}<img src={image} alt="" class="size-full object-cover object-top" />{/if}</div>
  <div class="grid content-start gap-2 wrap-anywhere">
    <div class="flex flex-wrap items-center gap-2">
      <h3 class="font-semibold">Scène {essai.n} · {essai.titre}</h3>
      {#if essai.conseille}<span class="{pastille} bg-accent-soft text-link">Conseillé</span>{/if}
    </div>
    <p class="text-fg-muted">Tu sauras :</p>
    <ul class="grid gap-1">
      {#each essai.apprend as point (point)}<li class="flex items-start gap-2"><Check size={16} class="mt-0.5 shrink-0 text-link" aria-hidden="true" />{point}</li>{/each}
    </ul>
    <p class="text-fg-muted tabular-nums">{durationLabel(essai.duree)} · {cout}</p>
    <Button size={principal ? 'md' : 'sm'} variant={principal ? 'primary' : 'secondary'} class="justify-self-start" aria-haspopup="dialog" onclick={() => dialog?.open()}><Clapperboard size={16} aria-hidden="true" />Tester la scène {essai.n}{principal && montant ? ` · ${montant}` : ''}</Button>
  </div>
  <GenerationDialog bind:this={dialog} label={job.label} video pending={false} ready={false} onconfirm={lancer} />
</li>
