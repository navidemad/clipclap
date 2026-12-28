<script lang="ts">
import Pencil from '@lucide/svelte/icons/pencil';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { propositionsVideos } from '@/lib/controles';
import { prixEnviron } from '@/lib/estimation';
import { type Job, production } from '@/lib/production.svelte';
import type { Reviewed } from '@/lib/quality';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { estHiggsfield } from '@/lib/tabs';
import type { Verification } from '@/lib/verification.svelte';
import Correction from '../Correction.svelte';
import GenerationDialog from '../GenerationDialog.svelte';
import { carteListe, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';

// Refaire une vidéo déjà reçue, à un seul endroit : ce que chaque choix change, et quand on paie.
// Aucun choix ne commande quoi que ce soit : la confirmation habituelle suit toujours.
let {
  job,
  clip,
  verification,
  onretry,
}: {
  job: Job;
  clip?: Reviewed;
  verification: Verification /** Absent quand aucune vidéo ne peut être demandée. */;
  onretry?: (n: number) => void;
} = $props();
const id = $props.id();
let dialog = $state<HTMLDialogElement>();
let correction = $state<Correction>();
let conseillee = $state<GenerationDialog>();
let identique = $state<GenerationDialog>();
let erreur = $state('');
const n = $derived(job.n ?? 0);
const proposition = $derived(clip && propositionsVideos([clip])[0]);
const higgsfield = $derived(estHiggsfield(production.prochainMoteur));
const auteur = $derived(writerName(storyWriter()));
const prepare = $derived(verification.preparation === n);
const bloque = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : verification.preparation !== undefined
      ? 'Attends la fin de l’opération en cours.'
      : onretry
        ? undefined
        : production.blockedReason(3) || 'Attends la fin du montage.',
);
const cout = $derived(
  higgsfield
    ? `Une nouvelle vidéo coûte ${prixEnviron(job.duration ?? 0)}. Le prix exact s’affiche avant tout envoi.`
    : `Chaque nouvelle vidéo compte pour 1 génération sur ${production.service(job)}. ClipClap demande ton accord avant.`,
);
export function open() {
  erreur = '';
  dialog?.showModal();
}
function choisir(suite?: { open: () => void }) {
  dialog?.close();
  suite?.open();
}
// La consigne se réécrit d’abord, sinon la vidéo refaite aurait le même défaut. La fenêtre reste ouverte pendant ce temps,
// et dit un refus. Avec un abonnement, l’accord se demande avant d’y toucher.
async function corriger() {
  erreur = '';
  const refus = await verification
    .preparer(n, proposition?.correction ?? '')
    .catch(() => 'Consigne non enregistrée. Attends la fin de l’opération en cours, puis réessaie.');
  if (refus) {
    erreur = refus;
    dialog?.showModal();
    return;
  }
  dialog?.close();
  onretry?.(n);
}
</script>

{#snippet choix(titre: string, change: string, paie: string)}
  <div class="grid content-start gap-1">
    <h3 class="font-semibold">{titre}</h3>
    <p class="wrap-anywhere">{change}</p>
    <p class={hint}>{paie}</p>
  </div>
{/snippet}

<Dialog heading="Refaire la vidéo · Scène {n}" width="review" bind:element={dialog} aria-labelledby={id}>
  <div class="grid gap-bloc text-sm">
    <p>{cout} La vidéo actuelle reste dans les prises.</p>
    {#if bloque && !prepare}<p class="text-warning">! {bloque}</p>{/if}
    <ul class="grid gap-controle">
      {#if proposition}
        <li class="{carteListe} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-bloc">
          {@render choix('Avec la correction conseillée', `« ${proposition.correction} »`, higgsfield ? `${auteur} réécrit d’abord la consigne avec ton abonnement.` : 'La correction s’ajoute à la consigne.')}
          <Button variant="primary" disabled={!!bloque} title={bloque} onclick={() => (higgsfield ? corriger() : choisir(conseillee))}><RefreshCw size={16} aria-hidden="true" />Refaire avec cette correction</Button>
        </li>
      {/if}
      <li class="{carteListe} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-bloc">
        {@render choix('Avec le changement que je décris', 'Choisis un défaut ou écris ce que tu veux. L’IA te propose une correction, que tu acceptes ou non.', 'Cette demande passe par ton abonnement. Aucune vidéo ne part à cette étape.')}
        <Button disabled={!!bloque || !job.prompt} title={bloque} onclick={() => choisir(correction)}><Pencil size={16} aria-hidden="true" />Décrire le changement</Button>
      </li>
      <li class="{carteListe} grid grid-cols-[minmax(0,1fr)_auto] items-center gap-bloc">
        {@render choix('Sans rien changer', 'La même consigne donne une autre vidéo. Un défaut peut revenir.', 'À choisir si le résultat tient surtout de la chance.')}
        <Button disabled={!!bloque} title={bloque} onclick={() => choisir(identique)}><RefreshCw size={16} aria-hidden="true" />Refaire telle quelle</Button>
      </li>
    </ul>
    <p role="status" class="empty:hidden text-info">{prepare ? 'Préparation de la nouvelle vidéo. Le prix s’affichera ensuite.' : ''}</p>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
  </div>
</Dialog>
{#key job}
  <Correction bind:this={correction} bouton={false} {job} onrefaire={() => identique?.open()} />
  <GenerationDialog bind:this={conseillee} label={job.label} video ready pending={false} onconfirm={corriger} />
  <GenerationDialog bind:this={identique} label={job.label} video ready pending={false} onconfirm={() => onretry?.(n)} />
{/key}
