<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import {
  ageTexte,
  cleConcept,
  detailSerie,
  etiquetteLangue,
  foisTexte,
  lienVideo,
  nombre,
  pourcent,
  pourMille,
  vitesseTexte,
  vuesTexte,
} from '@/lib/radar';
import type { PistesRadar } from '@/lib/radarAnalyse';
import { radar } from '@/lib/radarEtat.svelte';
import { ampleur, GENRES } from '@/lib/radarLecture';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Accroche from './Accroche.svelte';
import Avertissements from './Avertissements.svelte';
import type { ActionsRadar } from './actions';
import GrandeCourbe from './GrandeCourbe.svelte';
import Preuves from './Preuves.svelte';
import RadarAnalyse from './RadarAnalyse.svelte';
import Sortie from './Sortie.svelte';
import Suivre from './Suivre.svelte';
import TendanceBadge from './TendanceBadge.svelte';

// Tout ce que le Radar sait d'une vidéo, valeurs brutes comprises, pour décider sans quitter le Studio (R06).
let { actions }: { actions: Omit<ActionsRadar, 'onadapter'> & { onadapter: (url: string, pistes?: PistesRadar) => void } } = $props();
let dialog = $state<HTMLDialogElement>();
const l = $derived(radar.toutes.find((x) => x.video === radar.fiche));
// L'âge au jour du relevé, pas à la dernière mesure : une vidéo sortie du relevé continue de vieillir.
const age = $derived(l && radar.data ? (Date.parse(radar.data.date) - Date.parse(l.publication)) / 3600000 : 0);
const points = $derived(l ? (radar.series[l.video] ?? []) : []);
const projet = $derived(l ? actions.projets.get(l.video) : undefined);
const lecture = $derived(l ? radar.lectures[l.video] : undefined);
const date = (t: number | string) =>
  new Date(t).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const pepite = $derived(radar.pepites.find((p) => p.ligne.video === l?.video));
// Les quatre chiffres qui comptent pour choisir ; les autres se déplient, chacun avec sa définition (R06).
const mesures = $derived(
  l
    ? [
        ['Vues', vuesTexte(l.vues)],
        ['Vitesse', vitesseTexte(l)],
        ['Son habitude', foisTexte(l.ecart)],
        ['Partages pour 1 000 vues', pourMille(l.partage)],
      ]
    : [],
);
const details = $derived(
  l
    ? [
        ['Depuis la publication', vitesseTexte({ vitesse: l.moyenne, approx: l.approx }), 'vitesse moyenne depuis sa mise en ligne'],
        ['Élan', foisTexte(l.elan), 'sa dernière vitesse face à la précédente'],
        [
          'Score',
          l.score === null ? '—' : `${l.score} sur 100`,
          'sa place dans le relevé : vitesse, élan, habitude, partages, j’aime, commentaires',
        ],
        ['J’aime', pourcent(l.jaime), 'part des vues'],
        ['Commentaires', pourMille(l.commentaire), 'pour 1 000 vues'],
      ]
    : [],
);
// L'histoire a-t-elle déjà un projet, par une autre vidéo ? Même étiquette ChatGPT : une ressemblance, pas une certitude.
const proche = $derived.by(() => {
  const cle = cleConcept(lecture?.concept ?? '');
  if (!cle || projet) return;
  const autre = radar.toutes.find(
    (x) => x.video !== l?.video && actions.projets.has(x.video) && cleConcept(radar.lectures[x.video]?.concept ?? '') === cle,
  );
  return autre && actions.projets.get(autre.video);
});
$effect(() => {
  if (radar.fiche && dialog && !dialog.open) dialog.showModal();
});
let analyse = $state<RadarAnalyse>();
function adapter(url: string) {
  const pistes = analyse?.choix();
  dialog?.close();
  actions.onadapter(url, pistes);
}
</script>

<Dialog width="wide" heading={l ? `@${l.auteur}` : 'Vidéo du Radar'} aria-labelledby="ficheRadar" bind:element={dialog} onclose={() => (radar.fiche = null)}>
  {#if l}
    <div class="grid gap-4">
      <div class="grid gap-1.5">
        <p class="{hint} tabular-nums">
          {etiquetteLangue(radar.profiles[l.auteur])} · publiée le {date(l.publication)}, il y a {ageTexte(age)}{ampleur(l, lecture) ? ` · ${ampleur(l, lecture)}` : ''}
        </p>
        {#if lecture?.resume}
          <div class="grid gap-1 rounded-card bg-card p-3">
            <p class="font-semibold [overflow-wrap:anywhere]">{lecture.resume}</p>
            <p class={hint}>Résumé de la légende par ChatGPT · {lecture.concept} · {GENRES[lecture.genre]}</p>
            <Avertissements liste={lecture.avertissements} />
          </div>
        {/if}
        <Accroche ligne={l} detail />
        {#if l.legende}<p class="whitespace-pre-line [overflow-wrap:anywhere]">{l.legende}</p>{/if}
        <div class="flex flex-wrap items-center gap-2">
          <Sortie ligne={l} />
          {#if !radar.estSortie.has(l.video)}<TendanceBadge tendance={l.tendance} />{/if}
          {#if !pepite}{#each l.raisons as r (r)}<span class="rounded-full bg-accent/15 px-2 py-0.5 text-xs text-link">{r}</span>{/each}{/if}
        </div>
        {#if pepite}<Preuves liste={pepite.preuves} />{/if}
        {#if proche}
          <p class="flex flex-wrap items-center gap-2 text-sm">Tu as déjà un projet sur une idée proche.<Button size="sm" variant="ghost" onclick={() => { dialog?.close(); actions.onouvrir(proche); }}>Ouvrir ce projet</Button></p>
        {/if}
      </div>
      <dl class="grid grid-cols-4 gap-3">
        {#each mesures as [nom, valeur] (nom)}
          <div class="grid gap-0.5 rounded-card bg-card p-3"><dt class={hint}>{nom}</dt><dd class="text-lg font-semibold tabular-nums">{valeur}</dd></div>
        {/each}
      </dl>
      <details class="text-sm">
        <summary class="cursor-pointer text-link">Voir tous les chiffres</summary>
        <dl class="mt-2 grid gap-1.5">
          {#each details as [nom, valeur, sens] (nom)}
            <div class="flex flex-wrap items-baseline gap-x-2"><dt class="font-semibold">{nom}</dt><dd class="tabular-nums">{valeur} <span class={hint}>{sens}</span></dd></div>
          {/each}
        </dl>
      </details>
      {#if points.length >= 2}
        <GrandeCourbe {points} />
        <details class="text-sm">
          <summary class="cursor-pointer text-link">Voir les {points.length} relevés</summary>
          <table class="mt-2 w-full text-right text-xs tabular-nums">
            <thead class="text-fg-muted"><tr><th scope="col" class="p-2 text-left">Relevé</th><th scope="col" class="p-2">Vues</th><th scope="col" class="p-2">Gain</th><th scope="col" class="p-2">Vitesse</th></tr></thead>
            <tbody>
              {#each detailSerie(points) as d (d.t)}
                <tr class="border-t border-border-subtle"><th scope="row" class="p-2 text-left font-normal">{date(d.t)}</th><td class="p-2">{nombre(d.vues)}</td><td class="p-2">{d.gain === null ? '—' : `+${nombre(d.gain)}`}</td><td class="p-2">{d.vitesse === null ? '—' : `${nombre(d.vitesse)}/h`}</td></tr>
              {/each}
            </tbody>
          </table>
        </details>
      {:else}
        <p class={hint}>Un seul relevé gardé sur cet ordinateur : la courbe apparaîtra au prochain passage de la collecte.</p>
      {/if}
      {#key radar.analyses[l.video]}<RadarAnalyse bind:this={analyse} video={l.video} adapter={!projet} />{/key}
      <div class="flex flex-wrap items-center gap-3">
        {#if projet}
          <Button variant="primary" onclick={() => { dialog?.close(); actions.onouvrir(projet); }}>{projet.startsWith('pkg:') ? 'Ouvrir le projet' : 'Reprendre'}</Button>
        {:else}
          <Button variant="primary" disabled={actions.occupe} title={actions.occupe ? 'Attends la fin de l’opération en cours.' : undefined} onclick={() => adapter(lienVideo(l))}>Adapter cette vidéo</Button>
        {/if}
        <Suivre ligne={l} />
        <a class="inline-flex items-center gap-1.5 text-sm text-link hover:underline" target="_blank" rel="noopener noreferrer" href={lienVideo(l)}>Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>
      </div>
    </div>
  {/if}
</Dialog>
