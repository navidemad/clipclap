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
import OverlayDesigner from './OverlayDesigner.svelte';
import { dialogActions, field, hint, label } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import FileButton from './ui/FileButton.svelte';

let {
  initial,
  sheets = [],
  scenes = [],
  onsave,
  reason,
  missing,
  ready,
}: {
  initial?: Thumbnail;
  scenes?: { key: string; label: string }[];
  sheets?: { out: string; name?: string }[];
  onsave?: (value: Thumbnail) => Promise<boolean | undefined>;
  reason?: string;
  missing?: boolean;
  ready?: boolean;
} = $props();

// L’atelier de la barre et l’éditeur du film sont dans la même page : chacun garde son nom.
const titre = $props.id();
let dialog = $state<HTMLDialogElement>();
let cover = $state<Cover>({ title: '', part: '' });
let moment = $state('');
let refs = $state<string[]>([]);
let writing = $state(false);
let idea = $state('');
let designing = $state(false);
const saving = $derived(writing || designing);
let error = $state('');
let message = $state('');
let profile = $state(false);
let opened = $state(false);
let image = $state<Blob>();
let background = $state('');
let selected = $state('');
$effect(() => {
  if (!image) return;
  const url = URL.createObjectURL(image);
  background = url;
  return () => {
    URL.revokeObjectURL(url);
    background = '';
  };
});
async function chooseScene(key: string) {
  selected = key;
  image = undefined;
  if (!key) return;
  try {
    const blob = await get<Blob>('media', key);
    if (!blob) throw new Error();
    if (selected === key && opened) image = blob;
  } catch {
    if (selected === key) error = 'Image indisponible. Choisis une autre scène.';
  }
}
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
  image = undefined;
  selected = '';
  profile = false;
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
  if (!opened || invalid) return;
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
      if (sheets.length && !refs.length) {
        error = 'Choisis au moins un personnage.';
        return;
      }
      if (await onsave({ ...options, moment: moment.trim(), refs: [...refs] })) dialog?.close();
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

{#if initial}<Button id="edit-thumbnail" size="sm" class="justify-self-start" aria-haspopup="dialog" disabled={!!reason} title={reason} onclick={open}>
  {missing ? 'Ajouter une miniature TikTok' : 'Régler la miniature'}
</Button>{/if}
<Dialog heading={initial?'Miniature TikTok':'Atelier de miniatures'} locked={designing?"Arrête la création pour fermer":writing?"Enregistrement en cours":undefined} width="gallery"
  bind:element={dialog} aria-labelledby={titre} onclose={()=>{opened=false;image=undefined}} oncancel={e=>{if(saving)e.preventDefault()}}>
  {#if opened}
  <form class="grid gap-4" oninput={()=>{error=message=''}} onsubmit={e=>{e.preventDefault();save(initial?'film':'file')}}>
    <div class="grid grid-cols-[var(--panneau-fixe)_minmax(0,1fr)] items-start gap-sections">
      <div class="grid justify-items-center gap-3">
        <div class="relative aspect-[9/16] w-full overflow-hidden rounded-card bg-sunk">
          <div class="absolute inset-0" style:clip-path={profile?'inset(12.5% 0)':'none'}>
              <img src={background || '/affiche.svg'} alt="" class="size-full object-cover" onerror={()=>{image=undefined;error='Image illisible. Choisis une autre image.'}}/>
              {#if preview}<img src={preview} alt="Aperçu de la miniature" class="absolute inset-0 size-full object-cover"/>{/if}
          </div>
        </div>
        <label class="flex min-h-8 items-center gap-2 text-sm"><input type="checkbox" class="size-5 accent-link" bind:checked={profile} />Cadrage du profil · 3:4</label>
        <p class={hint}>{image?'PNG · 1 080 × 1 920':'Fond d’exemple · 9:16'}</p>
        {#if scenes.length}
          <select class="{field} text-sm" aria-label="Image du film" value={selected} disabled={saving} onchange={e=>chooseScene(e.currentTarget.value)}>
            <option value="">Choisir une scène</option>
            {#each scenes as scene (scene.key)}<option value={scene.key}>{scene.label}</option>{/each}
          </select>
        {/if}
        <FileButton disabled={saving} title={saving?'Enregistrement en cours':undefined} size="sm" accept="image/png,image/jpeg,image/webp" onpick={file=>{selected='';image=file;message=error=''}}>{image?'Changer l’image':'Choisir une image'}</FileButton>
        {#if initial && image && window.studio}<Button size="sm" disabled={!preview || saving} title="Attends l’aperçu pour exporter" onclick={()=>save('file')}>Exporter en PNG</Button>{/if}
      </div>
      <div class="grid min-w-0 content-start gap-3">
        <fieldset disabled={saving} class="grid min-w-0 gap-3">
        {#if window.studio}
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
        <label class={label}>Titre sur l’image
          <input class="{field} text-sm" placeholder="Le secret du lycée" oninput={()=>cover.overlay=undefined} bind:value={cover.title} />
        </label>
        </fieldset>
        {#if window.studio}
          {#key cover.title}<OverlayDesigner bind:idea onchoose={()=>message=''} bind:cover {image} bind:busy={designing} disabled={writing}/>{/key}
        {/if}
        <fieldset disabled={saving} class="grid min-w-0 gap-3">
        <div class="grid grid-cols-2 gap-3">
          <label class={label}>Style du titre
            <select class="{field} text-sm" value={cover.overlay?'ai':cover.style} onchange={e=>{cover.style=e.currentTarget.value as keyof typeof styles;cover.overlay=undefined}}>
              {#if cover.overlay}<option value="ai" disabled>Calque ChatGPT</option>{/if}
              {#each Object.entries(styles) as [key,name] (key)}<option value={key}>{name}</option>{/each}
            </select>
          </label>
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
          <Button size="sm" disabled={!validCover(cover)} title={invalid} onclick={()=>apply(nextCover(cover,'episode'))}>Épisode suivant</Button>
          <Button size="sm" disabled={!validCover(cover)} title={invalid} onclick={()=>apply(nextCover(cover,'part'))}>Partie suivante</Button>
        </div>
        <p class={hint}>Sans numéro de partie, seul l’épisode apparaît. Mémoriser actualise la série du même titre parmi les 20 dernières.</p>
        {#if initial}
          <label class={label}>Moment à illustrer
            <textarea class="{field} text-sm font-normal" rows="3" placeholder="Décris l’action, l’émotion et l’objet qui intrigue." bind:value={moment}></textarea>
          </label>
          {#if sheets.length}
            <fieldset class="grid gap-1">
              <legend class="text-xs font-semibold">Personnages à montrer</legend>
              <div class="flex flex-wrap gap-x-4">
                {#each sheets as sheet (sheet.out)}
                  <label class="flex min-h-8 items-center gap-2 text-sm">
                    <input type="checkbox" class="size-5 accent-link" bind:group={refs} value={sheet.out} disabled={refs.length>=2&&!refs.includes(sheet.out)} />
                    {sheet.name}
                  </label>
                {/each}
              </div>
              <p class={hint}>ClipClap joint une ou deux planches à la demande.</p>
            </fieldset>
          {/if}
          <p class={hint}>L’image choisie sert uniquement à l’export PNG. Enregistrer prépare la prochaine illustration ChatGPT sans la lancer.{ready?' Tu gardes la miniature actuelle.':''}</p>
        {:else}
          <p class={hint}>Choisis une image pour exporter ta miniature sur cet ordinateur, sans nouvelle demande.</p>
        {/if}
      </fieldset>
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
