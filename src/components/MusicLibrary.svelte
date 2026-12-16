<script lang="ts">
import {
  bibliotheque,
  type Conseil,
  catalogue,
  lienSon,
  lireMusiques,
  modifierMusiques,
  recommander,
  type Son,
  sonImporte,
} from '@/lib/musiques';
import { production } from '@/lib/production.svelte';
import { field, fieldInline, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

let { demo = false }: { demo?: boolean } = $props();
let dialog = $state<HTMLDialogElement>();
let liste = $state(bibliotheque());
let recherche = $state('');
let filtre = $state('');
let erreur = $state('');
let attente = $state(false);
let demande = $state<AbortController>();
let avis = $state<Conseil[]>([]);
const film = $derived(demo ? 'demo' : production.pkg?.id);
const sons = $derived([...liste.imports.map(sonImporte), ...catalogue]);
const choix = $derived(sons.find((s) => film && liste.films[film] === s.id));
const visibles = $derived(
  filtre === 'Conseils'
    ? avis.map((a) => a.son)
    : sons.filter(
        (s) =>
          (!filtre || (filtre === 'Favoris' ? liste.favoris.includes(s.id) : s.ambiance === filtre)) &&
          s.titre.toLowerCase().includes(recherche.trim().toLowerCase()),
      ),
);
export async function ouvrir() {
  erreur = '';
  filtre = '';
  recherche = '';
  avis = [];
  dialog?.showModal();
  attente = true;
  try {
    if (!demo) liste = await lireMusiques();
  } catch {
    erreur = 'Lecture impossible. Ferme la bibliothèque et réessaie.';
  } finally {
    attente = false;
  }
}
async function enregistrer(son: Son, favori: boolean) {
  const id = film;
  const modifier = (base: typeof liste) => {
    if (favori) base.favoris = base.favoris.includes(son.id) ? base.favoris.filter((k) => k !== son.id) : [...base.favoris, son.id];
    else if (id) {
      if (base.films[id] === son.id) delete base.films[id];
      else base.films[id] = son.id;
    }
  };
  attente = true;
  erreur = '';
  try {
    if (demo) modifier(liste);
    else liste = await modifierMusiques(modifier);
  } catch {
    erreur = 'Choix non enregistré. Vérifie l’espace disponible et réessaie.';
  } finally {
    attente = false;
  }
}
async function conseiller() {
  const controle = new AbortController();
  demande = controle;
  erreur = '';
  try {
    const result = await recommander(production.timeline, [...catalogue, ...liste.imports.slice(0, 50).map(sonImporte)], controle.signal);
    if (!controle.signal.aborted) {
      avis = result;
      filtre = 'Conseils';
      recherche = '';
    }
  } catch {
    if (!controle.signal.aborted) erreur = 'Conseils indisponibles. Vérifie le compte ChatGPT et réessaie.';
  } finally {
    if (demande === controle) demande = undefined;
  }
}
function arreter() {
  demande?.abort();
  demande = undefined;
}
</script>


<Dialog heading="Musiques TikTok" width="archive" bind:element={dialog} aria-label="Musiques TikTok" onclose={arreter}>
  <div class="grid min-w-0 gap-3 text-sm">
    <p class={hint}>Garde un titre pour l’ajouter dans TikTok à la publication. Seul un fichier MP3 ou WAV ajouté au montage sera mixé dans le film.</p>
    {#if choix}<p class="break-words">Pour ce film · <a class="text-link underline" target="_blank" rel="noopener noreferrer" href={lienSon(choix)}>{choix.titre}</a></p>{/if}
    <div class="flex items-center gap-2">
      <input type="search" class={field} placeholder="Titre ou artiste" aria-label="Titre ou artiste" bind:value={recherche} oninput={()=>{if(filtre==='Conseils')filtre=''}}/>
      <select class={fieldInline} aria-label="Filtrer les musiques" bind:value={filtre}>
        <option value="">Tous les titres</option>
        <option>Favoris</option>
        {#if avis.length}<option>Conseils</option>{/if}
        {#each [...new Set(sons.map(s=>s.ambiance))] as ambiance (ambiance)}<option>{ambiance}</option>{/each}
      </select>
    </div>
    {#if !demo}
      <div class="flex items-center gap-3">
        {#if demande}<Button size="sm" onclick={arreter}>Arrêter</Button><span aria-live="polite">ChatGPT choisit trois titres…</span>
        {:else}<Button size="sm" onclick={conseiller}>Demander 3 idées à ChatGPT</Button><p class={hint}>Envoie le catalogue, les 50 derniers sons importés (titres et artistes), les scènes et les répliques à ChatGPT.</p>{/if}
      </div>
    {/if}
    {#if erreur}<p role="alert" class="text-danger">{erreur}</p>{/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
    <div role="region" aria-label="Liste des musiques" tabindex="0" class="h-80 overflow-y-auto">
      {#each visibles as son (son.id)}
        {@const favori=liste.favoris.includes(son.id)}
        {@const conseil=filtre==='Conseils'&&avis.find(a=>a.son.id===son.id)}
        <div class="flex items-center gap-2 border-b border-border-subtle py-3">
          <div class="min-w-0 flex-1 break-words">
            <a href={lienSon(son)} target="_blank" rel="noopener noreferrer" class="text-link underline">{son.titre}</a>
            <p class={hint}>{son.ambiance}{#if conseil} · Temps fort en scène {conseil.scene} · {conseil.raison}{/if}</p>
          </div>
          <Button variant="ghost" size="sm" disabled={attente} aria-label={'Favori · '+son.titre} aria-pressed={favori} onclick={()=>enregistrer(son,true)}>{favori?'★ Favori':'☆ Favori'}</Button>
          <Button size="sm" disabled={attente} aria-pressed={choix?.id===son.id} onclick={()=>enregistrer(son,false)}>{choix?.id===son.id?'Retirer':'Choisir'}</Button>
        </div>
      {:else}<p class={hint}>{filtre==='Favoris'?'Aucun favori ici. Ajoute une étoile à un titre ou change ta recherche.':'Aucun titre trouvé. Change ta recherche ou le filtre.'}</p>{/each}
    </div>
    <p class={hint} aria-live="polite">{visibles.length} {visibles.length===1?'titre':'titres'} · Clique sur un titre pour le retrouver sur TikTok.</p>
  </div>
</Dialog>
