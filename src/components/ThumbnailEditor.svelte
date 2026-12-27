<script lang="ts">
import { get, put } from '@/lib/db';
import { enregistrer } from '@/lib/platform/fichiers';
import {
  badgeText,
  type Cover,
  coverError,
  coverFilename,
  coverSettings,
  nextCover,
  styles,
  type Thumbnail,
  validCover,
} from '@/lib/thumbnail';
import { localCover, watchOverlay } from '@/lib/thumbnailRender';
import ApercuAffiche from './ApercuAffiche.svelte';
import ChampsAffiche from './ChampsAffiche.svelte';
import OverlayDesigner from './OverlayDesigner.svelte';
import { dialogActions, field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import Switch from './ui/Switch.svelte';

let {
  initial,
  sheets = [],
  scenes = [],
  onsave,
  reason,
  missing,
  ready,
  actuelle,
  serie,
  choix = false,
}: {
  initial?: Thumbnail;
  scenes?: { key: string; label: string }[];
  sheets?: { out: string; name?: string }[];
  onsave?: (value: Thumbnail) => Promise<boolean | undefined>;
  reason?: string;
  missing?: boolean;
  ready?: boolean;
  /** Adresse de la miniature du film. */
  actuelle?: string;
  /** Affiche reprise de l’épisode précédent : son média et le titre qu’elle porte. */
  serie?: { cle: string; titre: string };
  /** Plusieurs affiches restent à départager : l’idée réglée ici est celle de la première. */
  choix?: boolean;
} = $props();

// L’atelier de la barre et l’éditeur du film sont dans la même page : chacun garde son nom.
const titre = $props.id();
let dialog = $state<HTMLDialogElement>();
let cover = $state<Cover>({ title: '', part: '' });
let moment = $state('');
let refs = $state<string[]>([]);
let idee = $state('');
let reprendre = $state(false);
let local = $state(false);
const suite = $derived(!!serie && reprendre);
/** Titre posé par ClipClap sur une image, au lieu de l’affiche dessinée par ChatGPT. */
const simple = $derived(!initial || local);
let writing = $state(false);
let idea = $state('');
let designing = $state(false);
const saving = $derived(writing || designing);
let error = $state('');
let message = $state('');
let opened = $state(false);
let image = $state<Blob>();
let loading = $state(false);
let models = $state<Cover[]>([]);
let preview = $state('');
let renderError = $state('');
const invalid = $derived(coverError(cover));
function apply(c: Cover) {
  cover = coverSettings(c);
  error = message = '';
}
/** Sans film (`initial`), l’atelier n’a pas de bouton : la barre latérale l’ouvre. */
export function open() {
  apply(initial ?? { title: '', part: '1', style: 'ice' });
  moment = initial?.moment ?? '';
  refs = [...(initial?.refs ?? [])];
  idee = initial?.idee ?? '';
  reprendre = !initial?.neuve;
  local = false;
  image = undefined;
  models = [];
  idea = '';
  opened = true;
  dialog?.showModal();
  if (!window.studio) return;
  loading = true;
  void get<Cover[]>('state', '__covers')
    .then((list) => {
      models = list ?? [];
      loading = false;
    })
    .catch(() => (error = 'Séries indisponibles. Ferme et rouvre l’atelier.'));
}

$effect(() => {
  if (!opened || invalid || !simple) return;
  return watchOverlay($state.snapshot(cover), (url, failure) => {
    preview = url;
    renderError = failure;
  });
});

async function save(action: 'model' | 'file' | 'film') {
  error = invalid;
  message = '';
  if (error || saving) return;
  const options = { ...cover, title: cover.title.trim() };
  writing = true;
  try {
    if (action === 'model') {
      if (!window.studio || loading) return;
      const list = [options, ...models.filter((m) => m.title !== options.title)].slice(0, 20);
      await put('state', '__covers', $state.snapshot(list));
      models = list;
      message = 'Série mémorisée. Retrouve-la dans « Mes séries ».';
    } else if (action === 'file') {
      if (!image || !preview) {
        error = 'Choisis une image et attends l’aperçu.';
        return;
      }
      const file = await enregistrer(await localCover(options, image), coverFilename(options), 'uniquify');
      message = file.nom + ' enregistré dans Téléchargements.';
    } else if (onsave) {
      if (sheets.length && !refs.length && !suite) {
        error = 'Choisis au moins un personnage.';
        return;
      }
      const reglages = {
        ...options,
        moment: moment.trim(),
        refs: [...refs],
        idee: idee.trim() || undefined,
        neuve: (!!serie && !reprendre) || undefined,
      };
      if (await onsave(reglages)) dialog?.close();
      else error = 'Réglages non enregistrés. Vérifie le film et réessaie.';
    }
  } catch {
    error =
      action === 'file'
        ? 'Export impossible. Vérifie le dossier Téléchargements.'
        : 'Enregistrement impossible. Vérifie l’espace libre et réessaie.';
  } finally {
    writing = false;
  }
}
</script>

{#snippet calque()}
  {#if window.studio}
    {#key cover.title}<OverlayDesigner bind:idea onchoose={()=>message=''} bind:cover {image} bind:busy={designing} disabled={writing}/>{/key}
  {/if}
{/snippet}
{#snippet styleTitre()}
  <label class={label}>Style du titre
    <select class="{field} text-sm" disabled={saving} value={cover.overlay?'ai':cover.style} onchange={e=>{cover.style=e.currentTarget.value as keyof typeof styles;cover.overlay=undefined}}>
      {#if cover.overlay}<option value="ai" disabled>Calque ChatGPT</option>{/if}
      {#each Object.entries(styles) as [key,name] (key)}<option value={key}>{name}</option>{/each}
    </select>
  </label>
{/snippet}

{#if initial}<Button id="edit-thumbnail" size="sm" class="justify-self-start" aria-haspopup="dialog" disabled={!!reason} title={reason} onclick={open}>
  {missing ? 'Ajouter une miniature TikTok' : 'Régler la miniature'}
</Button>{/if}
<Dialog heading={initial?'Miniature TikTok':'Atelier de miniatures'} locked={designing?"Arrête la création pour fermer":writing?"Enregistrement en cours":undefined} width="gallery"
  bind:element={dialog} aria-labelledby={titre} onclose={()=>{opened=false;image=undefined}} oncancel={e=>{if(saving)e.preventDefault()}}>
  {#if opened}
  <form class="grid gap-4" oninput={()=>{error=message=''}} onsubmit={e=>{e.preventDefault();save(initial?'film':'file')}}>
    <div class="grid grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] items-start gap-sections">
      <ApercuAffiche bind:image {simple} {preview} {scenes} {saving} onerreur={texte=>{error=texte;message=''}}
        vue={suite && serie ? { cle: serie.cle, nom: 'Affiche de la série' } : actuelle ? { url: actuelle, nom: 'Miniature actuelle' } : undefined}>
        {#if initial && image && window.studio}<Button size="sm" disabled={!preview || saving} title="Attends l’aperçu pour exporter" onclick={()=>save('file')}>Exporter en PNG</Button>{/if}
      </ApercuAffiche>
      <div class="grid min-w-0 content-start gap-3">
        <fieldset disabled={saving} class="grid min-w-0 gap-3">
        {#if window.studio && !initial}
        <div class="flex items-end gap-2">
          <label class="{label} min-w-0 grow">Mes séries
            <select class="{field} text-sm" onchange={e=>{apply(models[Number(e.currentTarget.value)]);e.currentTarget.value=''}}>
              <option disabled value="" selected>{models.length?'Reprendre une série':'Aucune série mémorisée'}</option>
              {#each models as model, i (model.title)}<option value={i}>{model.title} · {badgeText(model)}</option>{/each}
            </select>
          </label>
          <Button disabled={loading} title={loading?'Chargement des séries':undefined} onclick={()=>save('model')}>Mémoriser la série</Button>
        </div>
        {/if}
        {#if serie}
          <Switch label="Garder l’affiche de la série" description="Même image et même titre, avec le nouveau numéro. Désactive pour inventer une autre affiche." bind:checked={reprendre} onchange={()=>{if(reprendre)cover.title=serie.titre}} />
        {/if}
        <label class={label}>Titre sur l’image
          <input class="{field} text-sm read-only:text-fg-muted" placeholder="Le secret du lycée" readonly={suite} oninput={()=>cover.overlay=undefined} bind:value={cover.title} />
        </label>
        </fieldset>
        {#if !initial}{@render calque()}{/if}
        <fieldset disabled={saving} class="grid min-w-0 gap-3">
        <div class="grid {initial ? 'grid-cols-3' : 'grid-cols-2'} gap-3">
          {#if !initial}{@render styleTitre()}{/if}
          <label class={label}>Mention
            <select class="{field} text-sm" bind:value={cover.badge} onchange={e=>{if(e.currentTarget.value==='full')cover.part=''}}>
              <option value="long">Partie X</option><option value="short">P.X</option><option value="full">Épisode complet</option>
            </select>
          </label>
          <label class={label}>Épisode
            <input class="{field} text-sm" inputmode="numeric" placeholder="Facultatif" bind:value={cover.episode}/>
          </label>
          <label class={label}>Partie
            <input class="{field} text-sm" inputmode="numeric" placeholder="Facultatif" disabled={cover.badge==='full'} bind:value={cover.part}/>
          </label>
          {#if !initial}
          <Button size="sm" disabled={!validCover(cover)} title={invalid} onclick={()=>apply(nextCover(cover,'episode'))}>Épisode suivant</Button>
          <Button size="sm" disabled={!validCover(cover)} title={invalid} onclick={()=>apply(nextCover(cover,'part'))}>Partie suivante</Button>
          {/if}
        </div>
        {#if initial}
          <ChampsAffiche {sheets} {suite} {choix} bind:moment bind:idee bind:refs />
          <p class={hint}>Enregistrer prépare la prochaine affiche ChatGPT sans la lancer.{ready?' Tu gardes la miniature actuelle.':''}</p>
        {:else}
          <p class={hint}>Sans numéro de partie, seul l’épisode apparaît. Mémoriser actualise la série du même titre parmi les 20 dernières.</p>
          <p class={hint}>Choisis une image pour exporter ta miniature sur cet ordinateur, sans nouvelle demande.</p>
        {/if}
      </fieldset>
      {#if initial}
        <details bind:open={local}>
          <summary class="cursor-pointer text-sm font-semibold">Sans ChatGPT : poser un titre simple sur une image</summary>
          <div class="grid gap-3 pt-3">
            {@render styleTitre()}
            {@render calque()}
            <p class={hint}>Choisis l’image à gauche. L’export ne remplace pas la miniature du film.</p>
          </div>
        </details>
      {/if}
      </div>
    </div>
    {#if cover.title.trim() && invalid && !error}<p class="text-sm text-warning" role="status">{invalid}</p>{/if}
    {#if error || renderError}<p class="text-sm text-danger" role="alert">{error || renderError}</p>{/if}
    {#if message}<p class="text-sm text-success" role="status">{message}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} title={saving?"Enregistrement en cours":undefined} onclick={()=>dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" disabled={saving || (!initial && (!image || !preview))} title={saving?'Enregistrement en cours':initial?undefined:invalid||'Choisis une image et attends l’aperçu'}>{initial?'Enregistrer':'Exporter en PNG'}</Button>
    </div>
  </form>
  {/if}
</Dialog>
