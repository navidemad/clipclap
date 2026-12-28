<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Columns2 from '@lucide/svelte/icons/columns-2';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { tick } from 'svelte';
import type { AtelierFilm } from '@/lib/atelier.svelte';
import { get } from '@/lib/db';
import { production } from '@/lib/production.svelte';
import { badgeText } from '@/lib/thumbnail';
import AvisImage from '../AvisImage.svelte';
import JobActions from '../JobActions.svelte';
import ChoixMiniature from '../produce/ChoixMiniature.svelte';
import Relecture from '../produce/Relecture.svelte';
import Button from '../ui/Button.svelte';
import Comparer from './Comparer.svelte';
import Plateau from './Plateau.svelte';
import ReglagesAffiche from './ReglagesAffiche.svelte';
import Versions from './Versions.svelte';
import type { Attendue, Version, Vue } from './versions';

// L’affiche dessinée par ChatGPT : ses versions, la version choisie en grand, puis les réglages de la prochaine.
let {
  atelier,
  vue = $bindable(),
  late,
  aValider,
  legende,
  onview,
}: {
  atelier: AtelierFilm;
  vue: Vue;
  late: boolean;
  aValider: boolean;
  legende: string;
  onview: (src: string, video: boolean, imageKey?: string) => void;
} = $props();
const mini = $derived(production.producer('mini'));
const propositions = $derived(production.propositions);
const prises = $derived(production.takesFor('mini'));
let urls = $state<Record<string, string>>({});
$effect(() => {
  let actif = true;
  const blobs: string[] = [];
  const lire = (cle: string, url: Promise<string | undefined>) =>
    void url
      .catch(() => undefined)
      .then((u) => {
        if (u?.startsWith('blob:')) blobs.push(u);
        if (actif && u) urls[cle] = u;
        else if (!actif && u?.startsWith('blob:')) URL.revokeObjectURL(u);
      });
  for (const cle of prises) lire(cle, production.takePreview(cle));
  if (production.state.affiche)
    lire(
      'affiche',
      get<Blob>('media', production.full('affiche')).then((b) => b && URL.createObjectURL(b)),
    );
  return () => {
    actif = false;
    for (const u of blobs) URL.revokeObjectURL(u);
  };
});

const premiere = $derived(production.jobs.find((j) => j.group === 'scene' && j.kind === 'image' && production.urls[j.out]));
const versions = $derived.by<Version[]>(() => {
  const serie: Version[] = production.state.affiche
    ? [{ cle: 'affiche', nom: 'Affiche de la série', etat: 'Modèle des épisodes', fond: urls.affiche }]
    : [];
  if (propositions.length) {
    const pretes = propositions.filter((j) => production.ready[j.out]);
    if (pretes.length)
      return pretes.map((j) => ({ cle: j.out, nom: `Proposition ${j.proposition}`, etat: 'À départager', fond: production.urls[j.out] }));
  }
  const retenue: Version[] = production.ready.mini
    ? [{ cle: 'mini', nom: 'Miniature', etat: 'Retenue', fond: production.urls.mini }]
    : // Rien n’est encore dessiné : une suite montre l’affiche de sa série, un premier épisode le titre posé sur le film.
      serie.length
      ? []
      : [
          {
            cle: 'mini',
            nom: 'Exemple',
            etat: 'Pas encore dessinée',
            fond: premiere && production.urls[premiere.out],
            titre: production.thumbnail,
          },
        ];
  return [
    ...retenue,
    ...prises.map((cle, i) => ({ cle, nom: `Version ${prises.length - i}`, etat: 'Écartée', fond: urls[cle] })),
    ...serie,
  ];
});
let demandee = $state('mini');
const version = $derived(versions.find((v) => v.cle === demandee) ?? versions[0]);
const prise = $derived(prises.includes(version.cle) ? version.cle : undefined);
const verrou = $derived(
  production.running
    ? 'Attends la fin de la production.'
    : production.jobs.some((j) => j.group === 'mini' && production.awaitingResult(j))
      ? 'Récupère d’abord la miniature en attente.'
      : undefined,
);
let supprimer = $state('');
let confirmation = $state<HTMLElement>();
async function demander(cle: string) {
  supprimer = cle;
  await tick();
  confirmation?.querySelector<HTMLButtonElement>('button')?.focus();
}
async function retenir(cle: string) {
  if (!(await production.chooseTake('mini', cle))) return;
  demandee = 'mini';
  // Un affichage choisi pendant l’enregistrement reste celui du créateur.
  if (vue === 'comparer') vue = 'tiktok';
}
// L’exemple d’un film sans affiche ne se retient pas : il n’est pas dessiné.
const comparables = $derived(versions.filter((v) => v.cle !== 'affiche' && !v.titre));
// La prochaine affiche a sa place à côté des autres, avant et pendant son dessin.
const attendues = $derived.by<Attendue[]>(() => {
  if (production.progress.mini) return [{ nom: 'Nouvelle version', texte: 'ChatGPT dessine…', active: true }];
  if (!comparables.length) return [{ nom: 'Première version', texte: 'ChatGPT la dessinera ici.' }];
  return comparables.length < 2 ? [{ nom: 'Prochaine version', texte: 'Dessine une autre version pour comparer.' }] : [];
});
</script>

<div class="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_var(--panneau-etroit)] grid-rows-[minmax(0,1fr)] gap-cartes">
  {#if vue === 'comparer' && propositions.length}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <div class="grid min-h-0 content-start gap-bloc overflow-y-auto" role="region" aria-label="Propositions" tabindex="0">
      <ChoixMiniature {late} {onview} onchoisie={() => { demandee = 'mini'; vue = 'tiktok'; }} />
    </div>
  {:else if vue === 'comparer'}
    <Comparer versions={comparables} {attendues} choisie={production.ready.mini ? 'mini' : ''} busy={verrou} onchoisir={retenir} />
  {:else}
    <div class="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-bloc">
      <Versions {versions} choisie={version.cle} onchoisir={(cle) => (demandee = cle)} />
      <Plateau {version} {legende} onfichier={mini && !propositions.length && !verrou ? (f) => production.proposerFichier(mini, f) : undefined}>
        {#if propositions.length}
          <Button size="sm" class="justify-self-start" onclick={() => (vue = 'comparer')}><Columns2 size={16} aria-hidden="true" />Comparer les {propositions.length} propositions</Button>
        {:else if prise}
          {#if supprimer === prise}
            <div bind:this={confirmation} class="grid gap-2" role="alert">
              <p class="text-sm">Supprimer définitivement cette version ?</p>
              <div class="flex flex-wrap gap-2">
                <Button size="sm" onclick={() => (supprimer = '')}>Annuler</Button>
                <Button size="sm" variant="danger" onclick={async () => { await production.deleteTake(prise); supprimer = ''; }}><Trash2 size={16} aria-hidden="true" />Oui, supprimer</Button>
              </div>
            </div>
          {:else}
            <Button class="justify-self-start" disabled={!!verrou} title={verrou} onclick={() => retenir(prise)}><Check size={16} aria-hidden="true" />Retenir cette version</Button>
            <Button size="sm" variant="danger-ghost" class="justify-self-start" disabled={!!verrou} title={verrou} onclick={() => demander(prise)}><Trash2 size={16} aria-hidden="true" />Supprimer cette version</Button>
            <p class="text-xs text-fg-muted">La version retenue restera dans la liste si tu la remplaces.</p>
          {/if}
        {:else if mini && (version.cle === 'mini' || !production.ready.mini)}
          <Relecture groupe="miniatures" />
          <AvisImage job={mini} />
          <JobActions job={mini} awaitingResult={late} forme="boutons" relancer={false} />
        {/if}
        {#if production.thumbnail && badgeText(production.thumbnail) && !production.ready.mini && version.cle === 'mini'}
          <p class="text-sm text-fg-muted">Le titre est posé provisoirement sur une image du film. ChatGPT dessinera une affiche complète.</p>
        {/if}
        <p class="text-xs text-fg-muted">Images créées par IA. Dans TikTok, active « Contenu généré par l’IA ».</p>
      </Plateau>
    </div>
  {/if}
  <ReglagesAffiche {atelier} {verrou} {aValider} />
</div>
