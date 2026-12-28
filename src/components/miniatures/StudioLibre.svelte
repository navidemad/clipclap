<script lang="ts">
import Bookmark from '@lucide/svelte/icons/bookmark';
import Download from '@lucide/svelte/icons/download';
import ImagePlus from '@lucide/svelte/icons/image-plus';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Sparkles from '@lucide/svelte/icons/sparkles';
import Square from '@lucide/svelte/icons/square';
import { onDestroy } from 'svelte';
import { atelierLibre as atelier } from '@/lib/atelier.svelte';
import { badgeText, CALQUES, validCover } from '@/lib/thumbnail';
import MediaProgress from '../MediaProgress.svelte';
import StepHead from '../StepHead.svelte';
import { card, field, label } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import ChoixVue from './ChoixVue.svelte';
import Comparer from './Comparer.svelte';
import Numerotation from './Numerotation.svelte';
import Plateau from './Plateau.svelte';
import Versions from './Versions.svelte';
import type { Attendue, Version, Vue } from './versions';

// Page « Miniatures » de la barre latérale : une image, un titre et une série, sans film ouvert.
// ChatGPT dessine trois titres pour cette image. Le titre simple, posé par ClipClap, sert en attendant.
let vue = $state<Vue>('tiktok');
let fond = $state('');
let probleme = $state('');
void atelier.charger();
onDestroy(() => void atelier.garder());
$effect(() => {
  if (!atelier.image) return;
  const url = URL.createObjectURL(atelier.image);
  fond = url;
  return () => {
    URL.revokeObjectURL(url);
    fond = '';
  };
});
// Un titre provisoire garde les versions comparables avant la première lettre.
const versions = $derived<Version[]>(
  atelier.versions.map(({ cle, nom, cover }) => ({
    cle,
    nom,
    etat: cover.overlay ? 'Dessiné par ChatGPT' : 'Posé par ClipClap',
    fond,
    titre: cover.title.trim() ? cover : { ...cover, title: 'Ton titre' },
  })),
);
const version = $derived(versions.find((v) => v.cle === atelier.choisie) ?? versions[0]);
// Seuls les titres de ChatGPT se comparent, tous sur une rangée. Le titre simple reste au-dessus de l’image.
const comparables = $derived(versions.filter((v) => v.cle !== 'simple'));
const attendues = $derived<Attendue[]>(
  atelier.manquants.map((nom) => ({ nom, texte: atelier.live ? 'ChatGPT dessine…' : 'ChatGPT le dessinera ici.', active: !!atelier.live })),
);
const series = $derived(
  atelier.series.map((serie, i) => ({ cle: String(i), nom: serie.title, etat: badgeText(serie) || undefined, titre: serie })),
);
const illisible = $derived(validCover(atelier.cover) ? undefined : atelier.invalide);
const attente = $derived(atelier.invalide || (atelier.image ? undefined : 'Choisis d’abord une image.'));
// L’étape suivante est mise en avant : dessiner le titre, puis exporter la miniature.
const dessine = $derived(atelier.calques.length > 0 || !!atelier.cover.overlay);
const relance = $derived(atelier.calques.length > 0 && atelier.manquants.length > 0);
function retenir(cle: string) {
  atelier.choisir(cle);
  vue = 'tiktok';
}
</script>

<div class="grid h-fenetre-libre min-h-[640px] grid-rows-[auto_minmax(0,1fr)] gap-cartes">
  <StepHead id="tStudio" path="Miniatures" title="Studio de miniatures" sub="Pour une vidéo montée ailleurs. Ton travail reste ici quand tu quittes la page."><ChoixVue bind:vue /></StepHead>
  <div inert={!atelier.pret} class="grid min-h-0 grid-cols-[minmax(0,1fr)_var(--panneau-etroit)] grid-rows-[minmax(0,1fr)] gap-cartes">
    {#if vue === 'comparer'}
      <Comparer versions={comparables} {attendues} choisie={atelier.choisie} onchoisir={retenir} />
    {:else}
      <div class="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] gap-bloc">
        <Versions {versions} choisie={atelier.choisie} onchoisir={(cle) => atelier.choisir(cle)} />
        <Plateau {version} legende={atelier.cover.title} onfichier={(f) => atelier.choisirImage(f)} onerreur={(t) => (probleme = t)}>
          <p class="text-sm text-fg-muted">{atelier.image ? 'PNG · 1 080 × 1 920' : 'Fond d’exemple. Choisis ton image à droite, ou dépose-la ici.'}</p>
          <div class="flex flex-wrap gap-controle">
            {#if atelier.cover.overlay}
              <Button size="sm" disabled={!!atelier.invalide || atelier.occupe} title={atelier.invalide || 'PNG transparent · 1 080 × 1 920'} onclick={() => atelier.exporter(true)}><Download size={16} aria-hidden="true" />Exporter le titre seul</Button>
            {/if}
            <Button size="sm" disabled={!!atelier.invalide || atelier.occupe} title={atelier.invalide || undefined} onclick={() => atelier.memoriser()}><Bookmark size={16} aria-hidden="true" />Mémoriser la série</Button>
          </div>
          <p class="text-xs text-fg-muted">Mémoriser garde le titre, son dessin et le numéro pour les prochains épisodes. 20 séries au plus.</p>
          {#if series.length}<Versions titre="Mes séries" versions={series} choisie="" onchoisir={(cle) => atelier.reprendre(atelier.series[Number(cle)])} />{/if}
        </Plateau>
      </div>
    {/if}
    <form class="{card} grid min-h-0 grid-rows-[minmax(0,1fr)_auto] gap-bloc" aria-label="Réglages de la miniature" oninput={() => atelier.changer()} onsubmit={(e) => e.preventDefault()}>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier) -->
      <div class="-mx-2 grid min-h-0 content-start gap-sections overflow-y-auto px-2 pb-1" role="region" aria-label="Réglages" tabindex="0">
        <!-- L’image puis le titre : tout ce qu’il faut pour commencer est au même endroit. -->
        <div class="grid gap-bloc">
          <div class="grid gap-2">
            <span class="text-xs font-semibold">Image</span>
            <FileButton fullWidth accept="image/png,image/jpeg,image/webp" onpick={(f) => atelier.choisirImage(f)}><ImagePlus size={16} aria-hidden="true" />{atelier.image ? 'Changer l’image' : 'Choisir une image'}</FileButton>
          </div>
          <Numerotation {atelier} suite />
        </div>
        <label class={label}>Ambiance du titre
          <input class="{field} text-sm" bind:value={atelier.ambiance} placeholder="Ex. Thriller, métal et éclairs" maxlength="400" oninput={(e) => { e.stopPropagation(); atelier.noter(); }} />
        </label>
      </div>
      <div class="grid gap-2 border-t border-border-subtle pt-bloc">
        <div class="grid gap-1 empty:hidden" aria-live="polite">
          {#if atelier.erreur || probleme}<p class="text-sm text-danger" role="alert">{atelier.erreur || probleme}</p>
          {:else if atelier.cover.title.trim() && atelier.invalide}<p class="text-sm text-warning">{atelier.invalide}</p>
          {:else if atelier.message}<p class="text-sm text-success">{atelier.message}</p>{/if}
        </div>
        {#if atelier.live}
          <MediaProgress live={atelier.live} />
          <Button class="w-full" onclick={() => atelier.arreter()}><Square size={16} aria-hidden="true" />Arrêter le dessin</Button>
        {:else}
          {#if relance}
            <Button class="w-full" disabled={!!illisible} title={illisible} onclick={() => atelier.creerCalques(true)}><RefreshCw size={16} aria-hidden="true" />Relancer {atelier.manquants.join(' et ')} · {atelier.manquants.length} demande{atelier.manquants.length > 1 ? 's' : ''}</Button>
          {/if}
          <Button variant={dessine ? 'secondary' : 'primary'} class="w-full" disabled={!!illisible} title={illisible} onclick={() => atelier.creerCalques()}><Sparkles size={16} aria-hidden="true" />Dessiner {CALQUES.length} titres avec ChatGPT</Button>
          <p class="text-xs text-fg-muted">{illisible ?? `${CALQUES.length} demandes, comptées dans ton abonnement, avec le titre${atelier.image ? ', l’ambiance et une copie réduite de l’image' : ' et l’ambiance'}.`}</p>
        {/if}
        <Button variant={dessine ? 'primary' : 'secondary'} class="w-full" disabled={!!attente || atelier.occupe} title={attente ?? (atelier.occupe ? 'Enregistrement en cours' : undefined)} onclick={() => atelier.exporter()}><Download size={16} aria-hidden="true" />Exporter en PNG</Button>
        {#if !illisible && !atelier.image}<p class="text-xs text-fg-muted">Choisis une image pour exporter ta miniature.</p>{/if}
      </div>
    </form>
  </div>
  {#if !atelier.pret && atelier.erreur}<p role="alert" class="text-sm text-danger">{atelier.erreur}</p>{/if}
</div>
