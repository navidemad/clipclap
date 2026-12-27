<script lang="ts">
import { onMount } from 'svelte';
import {
  bibliotheque,
  type Conseil,
  catalogue,
  horsCatalogue,
  ideesGardees,
  lienSon,
  repere,
  type Son,
  sonsDe,
  suggestions,
} from '@/lib/musiques';
import { musiques } from '@/lib/musiques.svelte';
import { production } from '@/lib/production.svelte';
import { sentenceStart } from '@/lib/text';
import { field, fieldInline, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// La musique du film : une proposition et sa raison, les autres dessous, puis tout le catalogue dans une fenêtre.
// `compact`, à l’export : seulement la musique retenue ou proposée.
let { demo = false, compact = false }: { demo?: boolean; compact?: boolean } = $props();
let dialog = $state<HTMLDialogElement>();
// Page Kit : trois idées déjà reçues.
let exemple = $state(
  bibliotheque({
    idees: {
      demo: ['Elle monte quand la robe réapparaît.', 'Plus douce, pour les aveux.', 'Plus intime.'].map((raison, i) => ({
        id: catalogue[i].id,
        raison,
      })),
    },
  }),
);
const liste = $derived(demo ? exemple : musiques.liste);
const film = $derived(demo ? 'demo' : production.pkg?.id);
let recherche = $state('');
let filtre = $state('');
let erreur = $state('');
let attente = $state(false);
onMount(() => {
  if (!demo) void charger();
});
async function charger() {
  try {
    await musiques.charger();
  } catch {
    erreur = 'Lecture impossible. Ferme la bibliothèque et réessaie.';
  }
}
const sons = $derived(sonsDe(liste));
const choix = $derived(sons.find((s) => film && liste.films[film] === s.id));
const recues = $derived(film ? ideesGardees(liste, film) : []);
const idees = $derived(
  recues.length
    ? recues
    : suggestions(production.pkg?.meta ?? [], production.timeline, liste.favoris, demo ? undefined : production.musiqueRadar),
);
const duFilm = $derived(choix && idees.find((i) => i.son.id === choix.id));
const principale = $derived<Conseil | undefined>(
  choix ? { son: choix, raison: duFilm?.raison ?? '', scene: (film ? liste.reperes[film] : undefined) ?? duFilm?.scene } : idees[0],
);
const autres = $derived(idees.filter((i) => i.son.id !== principale?.son.id));
// La raison vient de l’IA : le scénario l’écrit avec l’histoire, ChatGPT avec sa réponse. Sans elle, l’écran ne dit que l’origine.
const origine = ({ son }: Conseil) =>
  recues.length
    ? 'Proposée par ChatGPT'
    : !demo && son.id === production.musiqueRadar
      ? 'Gardée depuis le Radar'
      : 'Proposée avec ton scénario';
const demande = $derived(!demo && musiques.demande?.film === film);
const refus = $derived(erreur || (musiques.erreur?.film === film ? musiques.erreur?.texte : ''));
const visibles = $derived(
  filtre === 'Conseils'
    ? idees.map((i) => i.son)
    : sons.filter(
        (s) =>
          (!filtre || (filtre === 'Favoris' ? liste.favoris.includes(s.id) : s.ambiance === filtre)) &&
          s.titre.toLowerCase().includes(recherche.trim().toLowerCase()),
      ),
);
async function ouvrir() {
  erreur = '';
  filtre = idees.length ? 'Conseils' : '';
  recherche = '';
  dialog?.showModal();
  attente = true;
  if (!demo) await charger();
  attente = false;
}
async function enregistrer(son: Son, favori: boolean) {
  if (attente) return;
  const id = film;
  const scene = idees.find((i) => i.son.id === son.id)?.scene;
  const modifier = (base: typeof liste) => {
    if (favori) base.favoris = base.favoris.includes(son.id) ? base.favoris.filter((k) => k !== son.id) : [...base.favoris, son.id];
    else if (id) {
      delete base.reperes[id];
      if (base.films[id] === son.id) delete base.films[id];
      else {
        base.films[id] = son.id;
        if (scene != null) base.reperes[id] = scene;
      }
    }
  };
  attente = true;
  erreur = '';
  try {
    if (demo) modifier(exemple);
    else await musiques.modifier(modifier);
  } catch {
    erreur = 'Choix non enregistré. Vérifie l’espace disponible et réessaie.';
  } finally {
    attente = false;
  }
}
</script>

{#snippet lien(son: Son, gras = false)}<a class="text-link underline {gras ? 'text-base font-semibold' : ''}" target="_blank" rel="noopener noreferrer" href={lienSon(son)}>{son.titre}</a>{/snippet}
{#snippet prudence(son: Son)}{#if horsCatalogue(son)}<p class="text-xs text-warning">! Son repris d’une vidéo importée. Vérifie qu’il est disponible pour ton compte.</p>{/if}{/snippet}
{#snippet retenir(son: Son)}<Button size="sm" disabled={attente} onclick={() => enregistrer(son, false)}>{choix ? 'Retirer cette musique' : 'Choisir cette musique'}</Button>{/snippet}

<div class="grid min-w-0 gap-bloc text-sm wrap-anywhere">
  {#if principale}
    {const moment = $derived(repere(production.timeline, principale.scene))}
    <div class="grid justify-items-start gap-2 {compact ? '' : 'rounded-control bg-input p-3'}" role="group" aria-label={choix ? 'Musique du film' : 'Musique proposée'}>
      <p class={hint} aria-live="polite">{choix ? 'Choisie pour ce film' : origine(principale)}</p>
      <p>{@render lien(principale.son, true)}</p>
      {#if principale.raison}<p class="max-w-[70ch]">{sentenceStart(principale.raison)}</p>{/if}
      {#if moment}<p class={hint}>Temps fort · {moment}</p>{/if}
      {@render prudence(principale.son)}
      {#if !compact}{@render retenir(principale.son)}{/if}
    </div>
  {/if}
  {#if autres.length && !compact}
    <ul class="grid" aria-label="Autres musiques proposées">
      {#each autres as idee (idee.son.id)}
        <li class="flex items-center gap-3 border-b border-border-subtle py-2">
          <div class="min-w-0 flex-1">
            <p>{@render lien(idee.son)}</p>
            {#if idee.raison !== principale?.raison}<p class={hint}>{sentenceStart(idee.raison) || origine(idee)}</p>{/if}
            {@render prudence(idee.son)}
          </div>
          <Button size="sm" disabled={attente} aria-label={'Choisir · ' + idee.son.titre} onclick={() => enregistrer(idee.son, false)}>Choisir</Button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if refus}<p role="alert" class="text-danger">{refus}</p>{/if}
  <div class="flex flex-wrap items-center gap-2">
    {#if compact && principale}{@render retenir(principale.son)}{/if}
    {#if !demo && (!compact || !principale)}
      {#if demande}<Button size="sm" onclick={() => musiques.arreter()}>Arrêter</Button><span role="status">ChatGPT choisit trois titres…</span>
      {:else}<Button size="sm" disabled={!!musiques.demande} title={musiques.demande ? 'Attends la réponse demandée pour un autre film.' : undefined}
        onclick={() => { erreur = ''; if (film) void musiques.demander(film, production.timeline); }}>{recues.length ? 'Demander 3 autres idées à ChatGPT' : 'Demander 3 idées à ChatGPT'}</Button>{/if}
    {/if}
    <Button size="sm" variant={compact ? 'secondary' : 'ghost'} aria-haspopup="dialog" onclick={ouvrir}>Explorer les musiques TikTok</Button>
  </div>
  {#if !compact}<p class={hint}>{demo ? '' : 'ChatGPT reçoit les scènes, les répliques et les titres du catalogue et de tes imports. Compte dans ton abonnement. '}La musique s’ajoute dans TikTok : le MP4 garde le son des scènes.</p>{/if}
</div>

<Dialog heading="Musiques TikTok" width="archive" bind:element={dialog} aria-label="Musiques TikTok">
  <div class="grid min-w-0 gap-3 text-sm">
    <p class={hint}>Choisis un titre pour ce film. Le choix est enregistré tout de suite, sans modifier le MP4. Vérifie sa disponibilité dans TikTok avant de publier.</p>
    {#if choix}<p class="break-words">Pour ce film · {@render lien(choix)}</p>{/if}
    <div class="flex items-center gap-2">
      <input type="search" class={field} placeholder="Titre ou artiste" aria-label="Titre ou artiste" bind:value={recherche} oninput={()=>{if(filtre==='Conseils')filtre=''}}/>
      <select class={fieldInline} aria-label="Filtrer les musiques" bind:value={filtre}>
        <option value="">Tous les titres</option>
        <option>Favoris</option>
        {#if idees.length}<option>Conseils</option>{/if}
        {#each [...new Set(sons.map(s=>s.ambiance))] as ambiance (ambiance)}<option>{ambiance}</option>{/each}
      </select>
    </div>
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <div role="region" aria-label="Liste des musiques" tabindex="0" class="h-80 overflow-y-auto">
      {#each visibles as son (son.id)}
        {const favori=$derived(liste.favoris.includes(son.id))}
        <div class="flex items-center gap-2 border-b border-border-subtle py-3">
          <div class="min-w-0 flex-1 break-words">
            {@render lien(son)}
            <p class={hint}>{son.ambiance}</p>
          </div>
          <Button variant="ghost" size="sm" disabled={attente} aria-label={'Favori · '+son.titre} aria-pressed={favori} onclick={()=>enregistrer(son,true)}>{favori?'★ Favori':'☆ Favori'}</Button>
          <Button size="sm" disabled={attente} aria-pressed={choix?.id===son.id} onclick={()=>enregistrer(son,false)}>{choix?.id===son.id?'Retirer':'Choisir'}</Button>
        </div>
      {:else}<p class={hint}>{filtre==='Favoris'?'Aucun favori ici. Ajoute une étoile à un titre ou change ta recherche.':'Aucun titre trouvé. Change ta recherche ou le filtre.'}</p>{/each}
    </div>
    <p class={hint} aria-live="polite">{visibles.length} {visibles.length===1?'titre':'titres'} · Clique sur un titre pour le retrouver sur TikTok.</p>
  </div>
</Dialog>
