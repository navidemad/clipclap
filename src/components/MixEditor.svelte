<script lang="ts">
import { onMount, tick } from 'svelte';
import { COULEUR_HORS_CHAMP } from '@/lib/couleurs';
import { checkTrack, defaultMix, fontChoices, type Mix, marginVChoices, outlineChoices } from '@/lib/mix';
import { groupeA, groupesMots } from '@/lib/motsSousTitres';
import { norm, parlant, subtitleCues } from '@/lib/parse';
import { production } from '@/lib/production.svelte';
import DirectionMusicale from './DirectionMusicale.svelte';
import MusicLibrary from './MusicLibrary.svelte';
import PhonePreview from './PhonePreview.svelte';
import { card, fieldInline, hint } from './ui';
import Button from './ui/Button.svelte';
import FileButton from './ui/FileButton.svelte';

// Musique et sous-titres du film, sans dialogue (DESIGN.md, « Musique et sous-titres ») : dans Produire, le panneau
// prend la colonne de l’inspecteur (`inspecteur`) ; au Montage, la colonne du milieu. Le film reste visible.
let { demo = false, inspecteur = false, onclose = () => {} }: { demo?: boolean; inspecteur?: boolean; onclose?: () => void } = $props();
let panel = $state<HTMLElement>();
const cues = $derived(subtitleCues(production.timeline));
let example = $state(-1);
const line = $derived.by(() => {
  const longest = cues[example] ?? cues.reduce((a, b) => (a.text.length >= b.text.length ? a : b), cues[0]);
  if (longest) return { subtitle: longest.text, image: production.urls['scene:' + production.timeline[longest.scene].n], cue: longest };
  return { subtitle: 'Exemple de sous-titres', image: production.urls['scene:1'] };
});

let draft = $state<Mix>({ ...defaultMix });
// Le téléphone rejoue la réplique choisie, au rythme du film.
const parlants = $derived.by(() => {
  const dits = new Set(
    cues
      .map((c) => parlant(c.qui, production.pkg?.chars ?? [])?.name)
      .filter(Boolean)
      .map((n) => norm(n)),
  );
  return production.couleursAvec(draft).filter((c) => dits.has(c.cle));
});
const groupes = $derived.by(() => {
  if (!draft.mots) return [];
  if (line.cue) {
    const { start, end } = line.cue;
    return production.groupes(production.timeline, draft).filter((g) => g.start >= start - 0.001 && g.end <= end + 0.001);
  }
  return groupesMots([{ vid: `RÉPLIQUE 1 — EXEMPLE : "${line.subtitle}"`, dur: 2.4 }], draft.font, () => COULEUR_HORS_CHAMP);
});
let temps = $state(0);
$effect(() => {
  const debut = groupes[0]?.start ?? 0;
  const fin = groupes[groupes.length - 1]?.end ?? 0;
  temps = debut;
  if (!groupes.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const depart = performance.now();
  const horloge = setInterval(() => {
    temps = debut + (((performance.now() - depart) / 1000) % (fin - debut));
  }, 50);
  return () => clearInterval(horloge);
});
let busy = $state(false);
let track = $state<Blob>();
let error = $state('');
let preview = $state('');
let player = $state<HTMLAudioElement>();
const wait = $derived(busy ? 'Attends la fin de l’enregistrement ou de la lecture du fichier.' : undefined);
$effect(() => {
  if (!track) return;
  const url = URL.createObjectURL(track);
  preview = url;
  return () => URL.revokeObjectURL(url);
});
$effect(() => {
  if (player) player.volume = draft.volume / 100;
});
// Fermer rend le focus au bouton d’ouverture, qui réapparaît à la place du panneau.
async function fermer() {
  if (busy) return;
  onclose();
  await tick();
  document.getElementById('ouvrirMixage')?.focus();
}
onMount(async () => {
  if (!demo) panel?.querySelector<HTMLElement>('h3')?.focus();
  draft = { ...production.mix };
  if (draft.music) {
    busy = true;
    try {
      track = await production.track();
    } catch {
      error = 'Musique introuvable. Choisis un fichier ou retire la musique.';
    } finally {
      busy = false;
    }
  }
});
async function choose(file?: File) {
  if (!file) return;
  busy = true;
  error = '';
  try {
    draft.music = await checkTrack(file);
    track = file;
  } catch {
    error = 'Musique illisible. Choisis un fichier MP3 ou WAV.';
  } finally {
    busy = false;
  }
}
async function save() {
  if (busy) return;
  busy = true;
  try {
    if (!demo && !(await production.setMix(draft, track))) error = 'Réglages non enregistrés. Vérifie la musique et l’espace disponible.';
  } finally {
    busy = false;
  }
  if (!error && !demo) await fermer();
}
</script>
<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Échap annule, sauf dans la bibliothèque de musiques) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier dans l’inspecteur) -->
<section bind:this={panel} aria-label="Musique et sous-titres" tabindex="0" class="grid gap-3 {inspecteur ? `${card} sticky top-[calc(var(--bandeau,0px)+1rem)] col-start-2 row-span-4 row-start-1 max-h-[calc(100dvh-var(--bandeau,0px)-2rem)] overflow-y-auto` : ''}"
  onkeydown={(e) => { if (e.key === 'Escape' && !(e.target as Element).closest('dialog')) { e.preventDefault(); fermer(); } }}>
  <h3 id="mixTitle" tabindex="-1" class="text-lg font-semibold">Musique et sous-titres</h3>
  <form class="grid gap-4" onsubmit={e=>{e.preventDefault();save()}}>
    <div class="justify-self-center"><PhonePreview width={200} mix={draft} subtitle={line.subtitle} groupe={groupeA(groupes, temps)} {temps}>
      {#if line.image}<img src={line.image} alt="Décor de la scène"/>
      {:else}<div class="size-full bg-linear-to-b from-link to-sunk"></div>{/if}
    </PhonePreview></div>
    <div class="grid min-w-0 gap-4 text-sm">
      <fieldset disabled={busy} class="grid min-w-0 gap-2">
        <legend class="mb-1 font-semibold">Musique TikTok · recommandé</legend>
        <MusicLibrary {demo} locale={!!draft.music && !!draft.volume}/>
        <p class="mt-1 font-semibold">Musique intégrée au MP4 · facultatif</p>
        <DirectionMusicale choisir={choose}/>
        <FileButton size="sm" class="justify-self-start" accept=".mp3,.wav" disabled={busy} title={wait} onpick={choose}>
          {draft.music?'Changer la musique':'Choisir une musique'} · MP3 ou WAV
        </FileButton>
        {#if draft.music}<p class="{hint} truncate">{track instanceof File?track.name:production.state.musicTitle??'Musique du film'}</p>{/if}
        {#if draft.music}
          <div class="flex items-center gap-2">
            {#if track && preview}<audio bind:this={player} src={preview} controls class="h-10 min-w-0 flex-1"></audio>{/if}
            <Button variant="ghost" size="sm" onclick={()=>{track=undefined;draft.music=undefined;error=''}}>Retirer la musique</Button>
          </div>
          <label class="flex gap-3">Volume <input type="range" min="0" max="100" class="grow accent-link" bind:value={draft.volume}/>{draft.volume} %</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.duck}/> Baisser la musique pendant les dialogues</label>
          <label><input type="checkbox" class="accent-link" bind:checked={draft.fade}/> Fondus au début et à la fin</label>
          <p class={hint}>Le morceau tourne en boucle. Écoute le mélange dans l’aperçu TikTok. Le Studio ajuste le volume final selon le son des scènes.</p>
        {/if}
      </fieldset>
      <fieldset disabled={busy} class="grid grid-cols-2 gap-3">
        <legend class="mb-2 font-semibold">Sous-titres incrustés</legend>
        <label class="col-span-2 grid gap-1">Affichage<select class={fieldInline} bind:value={draft.mots}>
          <option value={true}>Mot par mot</option><option value={false}>Phrase entière</option>
        </select></label>
        <label class="grid gap-1">Taille<select class={fieldInline} bind:value={draft.font}>
          {#each fontChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Position<select class={fieldInline} bind:value={draft.marginV}>
          {#each marginVChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Contour<select class={fieldInline} bind:value={draft.outline}>
          {#each outlineChoices as [n,name] (n)}<option value={n}>{name}</option>{/each}
        </select></label>
        <label class="grid gap-1">Couleur<select class={fieldInline} bind:value={draft.yellow}>
          <option value={false}>Blanc</option><option value={true}>Jaune</option>
        </select></label>
      </fieldset>
      {#if draft.mots && parlants.length}
        <fieldset disabled={busy} class="grid gap-2">
          <legend class="mb-1 font-semibold">Mot prononcé</legend>
          <div class="flex flex-wrap gap-x-4 gap-y-2">
            {#each parlants as { cle, nom, couleur } (cle)}
              <label class="flex items-center gap-2"><input type="color" class="h-8 w-10 cursor-pointer rounded-control border border-border-field bg-input p-1" value={couleur}
                oninput={(e)=>{draft.couleurs={...draft.couleurs,[cle]:e.currentTarget.value}}}/>{nom}</label>
            {/each}
          </div>
          <p class={hint}>{draft.couleurs ? 'Tes couleurs remplacent celles des planches.' : 'Le mot prononcé prend la couleur du personnage, tirée de sa planche.'}</p>
          {#if draft.couleurs}<Button variant="ghost" size="sm" class="justify-self-start" onclick={()=>{draft.couleurs=undefined}}>Reprendre les couleurs des planches</Button>{/if}
        </fieldset>
      {/if}
      {#if cues.length>1}<label class="grid min-w-0 gap-1">Tester le cadrage<select class="{fieldInline} min-w-0 max-w-full" bind:value={example}>
        <option value={-1}>Réplique la plus longue</option>{#each cues as cue,i (i)}<option value={i}>Scène {cue.scene+1} · {cue.text.slice(0,55)}</option>{/each}</select></label>{/if}
      <p class={hint}>{draft.mots ? '' : 'Le nombre de lignes dépend aussi de la largeur des mots. '}Le style s’applique au texte incrusté dans la vidéo. Sur une piste séparée, le lecteur choisit le style.</p>
      {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
      <div class="flex flex-wrap items-center gap-2">
        <Button disabled={busy} title={wait} onclick={fermer}>Annuler</Button>
        <Button type="submit" variant="primary" class="ml-auto" disabled={busy} title={wait}>{busy?'Patiente…':'Enregistrer les réglages'}</Button>
      </div>
    </div>
  </form>
</section>
