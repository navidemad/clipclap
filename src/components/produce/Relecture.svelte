<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import { lesImages, nombreImages } from '@/lib/visuels';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';

// Relecture des planches ou des images par l’IA, avant de payer les vidéos. Elle conseille : rien n’est bloqué ni refait.
// Elle part seule une fois par fichier (App.svelte). Le bouton reste pour une panne, un arrêt ou un groupe incomplet.
// Les deux lignes gardent leur hauteur : l’avis arrive sans déplacer les images sous la souris.
let { planches = false }: { planches?: boolean } = $props();
const projet = $derived(production.pkg?.id);
const enCours = $derived.by(() => {
  const lecture = production.relectureImages;
  return lecture?.projet === projet && lecture?.cles.some((c) => c.startsWith('char:')) === planches ? lecture : undefined;
});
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
const explication = $derived(
  enCours
    ? production.running
      ? 'Les avis s’afficheront à la fin de la production en cours.'
      : `Tu peux continuer à les regarder. La demande compte dans ton abonnement ${ia} et ne refait rien.`
    : relues.length
      ? `L’avis est sous chaque ${nom}. Rien n’est refait sans ton clic.`
      : `${ia} te répond sous chaque ${nom} : à garder ou à refaire, et pourquoi. La demande compte dans ton abonnement ${ia} et ne refait rien.`,
);
let now = $state(Date.now());
$effect(() => {
  if (!enCours) return;
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
</script>

{#if enCours || nombre || relues.length}
  <div class="grid gap-1">
    <div class="flex min-h-8 flex-wrap items-center gap-3">
      {#if enCours}
        <Button size="sm" onclick={() => production.arreterRelecture()}><Square size={16} aria-hidden="true" />Arrêter</Button>
        <p role="status" class="text-sm font-semibold text-info">{ia} relit les {nom}s{!planches && miniature ? ' et la miniature' : ''} · {enCours.fait} sur {enCours.total}</p>
        <span class="text-xs text-fg-muted tabular-nums">{elapsed(enCours.depuis, now)}</span>
      {:else}
        {#if nombre}
          <Button size="sm" disabled={!!occupe} title={occupe} onclick={() => production.relireImages(planches)}><Sparkles size={16} aria-hidden="true" />{bouton}</Button>
        {/if}
        {#if relues.length}<p role="status" class="text-sm">{bilan}</p>{/if}
      {/if}
    </div>
    {#if erreur}<p role="alert" class="text-sm text-danger">{erreur}</p>
    {:else}<p class={hint}>{explication}</p>{/if}
  </div>
{/if}
