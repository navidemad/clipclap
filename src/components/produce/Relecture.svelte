<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import Square from '@lucide/svelte/icons/square';
import { production } from '@/lib/production.svelte';
import { duGroupe, type Groupe } from '@/lib/relecture';
import { storyWriter, writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import { lesImages, nombreImages } from '@/lib/visuels';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';

// Relecture des planches, des images ou des miniatures par l’IA, avant de payer les vidéos. Elle conseille : rien n’est bloqué ni refait.
// Elle part seule une fois par fichier (App.svelte). Le bouton reste pour une panne, un arrêt ou un groupe incomplet.
// Les deux lignes gardent leur hauteur : l’avis arrive sans déplacer les images sous la souris.
let { groupe = 'images' }: { groupe?: Exclude<Groupe, 'film'> } = $props();
const projet = $derived(production.pkg?.id);
const enCours = $derived.by(() => {
  const lecture = production.relectureImages;
  return lecture?.projet === projet && lecture?.cles.some((c) => duGroupe(groupe, c)) ? lecture : undefined;
});
const erreur = $derived(production.erreurRelecture?.projet === projet ? production.erreurRelecture?.texte : '');
const ia = $derived(writerName(storyWriter()));
const restantes = $derived(production.imagesARelire(groupe));
const relues = $derived(production.jobs.filter((j) => j.kind === 'image' && duGroupe(groupe, j.out) && production.avisDe(j)));
const aRefaire = $derived(relues.filter((j) => production.avisDe(j)?.verdict === 'refaire'));
const nom = $derived(groupe.slice(0, -1));
const nombre = $derived(restantes.length);
// Trois affiches prêtes : l’IA les compare et dit laquelle elle prendrait.
const comparer = $derived(groupe === 'miniatures' && production.propositions.length > 1);
const bouton = $derived(
  `Demander à ${ia} de relire ${
    nombre === 1 && relues.length
      ? `la nouvelle ${nom}`
      : groupe === 'planches'
        ? nombre === 1
          ? 'la planche'
          : `les ${nombre} planches`
        : lesImages(restantes)
  }`,
);
const conseillee = $derived(comparer && production.propositions.find((j) => j.out === production.miniatureConseillee?.preferee));
const bilan = $derived(
  conseillee
    ? `${ia} choisirait la proposition ${conseillee.proposition}. Tu gardes le dernier mot.`
    : aRefaire.length
      ? `${ia} conseille de refaire ${groupe === 'planches' ? `${aRefaire.length} planche${aRefaire.length > 1 ? 's' : ''}` : nombreImages(aRefaire)}${aRefaire.length < relues.length ? ' et de garder le reste' : ''}.`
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
        <p role="status" class="text-sm font-semibold text-info">{ia} {comparer ? 'compare' : 'relit'} {enCours.total > 1 ? `les ${nom}s` : `la ${nom}`} · {enCours.fait} sur {enCours.total}</p>
        <span class="text-xs text-fg-muted tabular-nums">{elapsed(enCours.depuis, now)}</span>
      {:else}
        {#if nombre}
          <Button size="sm" disabled={!!occupe} title={occupe} onclick={() => production.relireImages(groupe)}><Sparkles size={16} aria-hidden="true" />{bouton}</Button>
        {/if}
        {#if relues.length}<p role="status" class="text-sm">{bilan}</p>{/if}
      {/if}
    </div>
    {#if erreur}<p role="alert" class="text-sm text-danger">{erreur}</p>
    {:else}<p class={hint}>{explication}</p>{/if}
  </div>
{/if}
