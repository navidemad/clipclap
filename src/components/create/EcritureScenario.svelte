<script lang="ts">
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import Check from '@lucide/svelte/icons/check';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import FileText from '@lucide/svelte/icons/file-text';
import Pencil from '@lucide/svelte/icons/pencil';
import { tick } from 'svelte';
import type { WritingProgress } from '@/lib/draft.svelte';
import { packageStep } from '@/lib/packageProgress';
import { type Partie, partiesScenario } from '@/lib/partiesScenario';
import { writerName } from '@/lib/settings.svelte';
import { elapsed } from '@/lib/text';
import TexteDialog from '../TexteDialog.svelte';
import { onglet, segmentGroup } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import PartieScenario from './PartieScenario.svelte';

// Le scénario pendant son écriture : l’étape en cours, puis un onglet par partie. L’onglet ouvert suit l’IA
// tant que le créateur n’en choisit pas un autre et ne remonte pas dans le texte.
let { live, label, onstop, demo = false }: { live: WritingProgress; label: string; onstop: () => void; demo?: boolean } = $props();
let now = $state(Date.now());
$effect(() => {
  const timer = setInterval(() => (now = Date.now()), 1000);
  return () => clearInterval(timer);
});
const auteur = $derived(writerName(live.writer));
const total = $derived(live.package?.total ?? 0);
const recu = $derived(live.package?.recu ?? []);
const etape = $derived(packageStep(live.text, total));
const phase = $derived(live.text ? 'Réponse en direct' : live.phase === 'connecting' ? `Connexion à ${auteur}` : 'Demande envoyée');
const commence = $derived(!!live.text || recu.length > 0);
const parties = $derived(partiesScenario([...recu, live.text], total));
const enCours = $derived(parties.find((p) => p.etat === 'encours') ?? parties[0]);

const etats: Record<Partie['etat'], string> = {
  ecrite: 'écrit',
  encours: 'en cours d’écriture',
  partielle: 'incomplet',
  attendue: 'à venir',
};
/** Onglet gardé par le créateur ; vide, l’écran suit l’écriture. */
let garde = $state<string>();
const choisie = $derived(parties.find((p) => p.id === garde && p.etat !== 'attendue'));
const ouverte = $derived(choisie ?? enCours);
let boite = $state<HTMLDivElement>();
// Où l’écran s’est arrêté de lui-même : plus haut, c’est le créateur qui est remonté.
let pose = { id: '', haut: 0 };
const enBas = (el: HTMLElement) => el.scrollHeight - el.clientHeight - el.scrollTop <= 4;

// Avant de réécrire la page : l’événement de défilement arrive à l’image suivante, souvent après le texte. Si l’IA change
// de partie entre-temps, la position du créateur disparaît avec l’ancienne.
$effect.pre(() => {
  void live.text;
  if (boite && !choisie && pose.id && boite.scrollTop < pose.haut - 4 && !enBas(boite)) garde = pose.id;
});
$effect(() => {
  void live.text;
  const { id } = ouverte;
  if (!boite || choisie) return;
  boite.scrollTop = boite.scrollHeight;
  pose = { id, haut: boite.scrollTop };
});
function defiler() {
  if (!boite || ouverte.id !== enCours.id) return;
  if (!enBas(boite)) garde = ouverte.id;
  else {
    garde = undefined;
    pose = { id: ouverte.id, haut: boite.scrollTop };
  }
}
async function ouvrir(partie: Partie) {
  if (partie.id === enCours.id) return suivre();
  garde = partie.id;
  await tick();
  if (boite) boite.scrollTop = 0;
}
function suivre() {
  pose = { id: '', haut: 0 };
  garde = undefined;
}
let fenetre = $state<TexteDialog>();
// Le texte du moment, figé : une sélection ne saute pas à chaque mot reçu.
const ouvrirTexte = () =>
  fenetre?.open({
    titre: 'Texte complet du scénario',
    aide: `Tout ce que ${auteur} a écrit jusqu’ici, d’un seul bloc. Rouvre cette fenêtre pour lire la suite.`,
    nom: 'Texte complet du scénario',
    texte: [...recu, live.text].filter(Boolean).join('\n\n'),
    copier: 'Copier le texte',
    copie: 'Texte copié',
    long: true,
  });
</script>

<!-- « Scène 1 », puis les numéros seuls : douze scènes tiennent sur une ligne. Un lecteur d’écran entend le nom entier et l’état. -->
{#snippet nom(partie: Partie)}
  {#if partie.etat === 'ecrite'}<Check size={13} class="shrink-0 text-success" aria-hidden="true" />
  {:else if partie.etat === 'encours'}<Pencil size={13} class="shrink-0 text-info" aria-hidden="true" />
  {:else if partie.etat === 'partielle'}<CircleAlert size={13} class="shrink-0 text-warning" aria-hidden="true" />{/if}
  <span aria-hidden="true">{partie.scene && partie.scene > 1 ? partie.scene : partie.nom}</span>
  <span class="sr-only">{partie.nom}, {etats[partie.etat]}</span>
{/snippet}

{#snippet texteComplet()}
  <Button size="sm" variant="ghost" class="shrink-0" aria-haspopup="dialog" onclick={ouvrirTexte}><FileText size={14} aria-hidden="true" />Lire le texte complet</Button>
{/snippet}

<Notice tone="info" title={etape || label}>
  {#if live.package?.retry}<p>{live.package.retry}</p>{/if}
  <span class="sr-only">{phase}</span>
  {#snippet aside()}
    <div class="flex gap-2">
      {#if choisie}<Button size="sm" variant="ghost" onclick={suivre}><ArrowRight size={14} aria-hidden="true" />Revenir au passage en cours</Button>{/if}
      <Button size="sm" onclick={onstop}>Arrêter</Button>
    </div>
  {/snippet}
  {#snippet extra()}
    <p class="text-xs tabular-nums"><span aria-hidden="true">{phase} ·&nbsp;</span>{elapsed(live.since, now)}{#if live.phase === 'legacy' && !live.text}&nbsp;· La réponse s’affichera en une fois.{/if}</p>
  {/snippet}
</Notice>
{#if commence}
  <nav aria-label="Parties du scénario" class="{segmentGroup} flex-wrap justify-self-start">
    {#each parties as partie (partie.id)}
      {#if partie.etat === 'attendue'}
        <span class="{onglet} cursor-default text-fg-subtle">{@render nom(partie)}</span>
      {:else}
        <button type="button" class={onglet} aria-current={partie.id === ouverte.id ? 'step' : undefined} onclick={() => ouvrir(partie)}>
          {@render nom(partie)}
        </button>
      {/if}
    {/each}
  </nav>
  <!-- Le clavier doit pouvoir remonter dans le texte sans déplacer la page. -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div bind:this={boite} onscroll={defiler} role="region" tabindex="0" aria-label="Réponse en cours de {auteur}"
    class="overflow-y-auto rounded-md bg-input px-4 py-3 text-sm leading-relaxed [overflow-wrap:anywhere] {demo ? 'h-80' : 'h-[calc(100dvh-var(--bandeau,0px)-var(--file,0px)-406px)] min-h-64'}">
    <PartieScenario partie={ouverte} action={ouverte.id === 'histoire' ? texteComplet : undefined} />
  </div>
  <TexteDialog bind:this={fenetre} />
{/if}
