<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import { lesImages, nombreImages } from '@/lib/visuels';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Relecture des planches ou des images par l’IA, avant de payer les vidéos. Elle conseille : rien n’est bloqué ni refait.
let { planches = false }: { planches?: boolean } = $props();
const projet = $derived(production.pkg?.id);
const enCours = $derived(production.relectureImages?.projet === projet ? production.relectureImages : undefined);
const erreur = $derived(production.erreurRelecture?.projet === projet ? production.erreurRelecture?.texte : '');
const ia = $derived(writerName(storyWriter()));
const restantes = $derived(production.imagesARelire(planches));
const relues = $derived(production.jobs.filter((j) => j.kind === 'image' && (j.group === 'char') === planches && production.avisDe(j)));
const aRefaire = $derived(relues.filter((j) => production.avisDe(j)?.verdict === 'refaire'));
const nom = $derived(planches ? 'planche' : 'image');
const nombre = $derived(restantes.length);
const miniature = $derived(restantes.some((j) => j.group === 'mini'));
const bouton = $derived(
  `Demander à ${ia} de relire ${
    nombre === 1 && relues.length
      ? `la nouvelle ${restantes[0].group === 'mini' ? 'miniature' : nom}`
      : planches
        ? nombre === 1
          ? 'la planche'
          : `les ${nombre} planches`
        : lesImages(restantes)
  }`,
);
const bilan = $derived(
  aRefaire.length
    ? `${ia} conseille de refaire ${planches ? `${aRefaire.length} planche${aRefaire.length > 1 ? 's' : ''}` : nombreImages(aRefaire)}${aRefaire.length < relues.length ? ' et de garder le reste' : ''}.`
    : `${ia} conseille de tout garder.`,
);
const occupe = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : production.relectureImages
      ? 'Attends la fin de la relecture en cours.'
      : undefined,
);
let now = $state(Date.now());
$effect(() => {
  if (!enCours) return;
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

{#if enCours}
  <Notice tone="info" title="{ia} relit les images">
    <p>{enCours.fait} sur {enCours.total} relues{!planches && miniature ? ', miniature comprise' : ''}. Tu peux continuer à les regarder.</p>
    {#snippet aside()}<Button size="sm" onclick={() => production.arreterRelecture()}><Square size={16} aria-hidden="true" />Arrêter</Button>{/snippet}
    {#snippet extra()}<p class="text-xs tabular-nums">{elapsed(enCours.depuis, now)}</p>{/snippet}
  </Notice>
{:else if nombre || relues.length}
  <div class="grid gap-1">
    <div class="flex flex-wrap items-center gap-3">
      {#if nombre}
        <Button size="sm" disabled={!!occupe} title={occupe} onclick={() => production.relireImages(planches)}><Sparkles size={16} aria-hidden="true" />{bouton}</Button>
      {/if}
      {#if relues.length}<p role="status" class="text-sm">{bilan}</p>{/if}
    </div>
    {#if erreur}<p role="alert" class="text-sm text-danger">{erreur}</p>{/if}
    {#if nombre && !relues.length}
      <p class={hint}>{ia} te répond sous chaque {nom} : à garder ou à refaire, et pourquoi. La demande compte dans ton abonnement {ia} et ne refait rien.</p>
    {/if}
  </div>
{/if}
