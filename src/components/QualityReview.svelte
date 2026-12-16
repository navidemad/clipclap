<script lang="ts">
import type { Dialogues } from '@/lib/dialogues.svelte';
import type { Reviewed } from '@/lib/quality';
import { btn, btnSm, segment, segmentGroup } from './ui';

let { clips, onscene, dialogues }: { dialogues?: Dialogues; clips: Reviewed[]; onscene: (n: number) => void } = $props();
let dialog: HTMLDialogElement;
let tab = $state('Scènes');
const spoken = $derived(clips.filter((c) => c.line && c.url));
const playable = $derived(spoken.filter((c) => !c.report?.noAudioTrack));
const pendingLines = $derived(playable.filter((c) => !c.dialogue));
const joins = $derived(tab === 'Raccords');
const flagged = $derived(clips.filter((c) => c.report?.warnings.length).length);
const pending = $derived(clips.filter((c) => c.url && !c.report).length);
function go(n: number) {
  dialog.close();
  onscene(n);
}
</script>

<div class="flex flex-wrap items-center gap-3 text-sm">
  <button type="button" class="{btn} {btnSm}" aria-haspopup="dialog" onclick={()=>dialog.showModal()}>Contrôle qualité</button>
  <span role="status" class={flagged?'text-warning':'text-fg-muted'}>
    {#if flagged}{flagged} {flagged>1?'scènes':'scène'} à vérifier{/if}
    {#if pending}{flagged?' · ':''}Analyse en cours…{:else if !flagged}Aucune alerte sur les vidéos reçues{/if}
  </span>
</div>

<dialog bind:this={dialog} onclose={()=>{dialogues?.stop();tab='Scènes'}} aria-labelledby="qualityTitle"
  class="m-auto w-full max-w-[820px] rounded-2xl bg-raised p-0 text-fg backdrop:bg-black/60">
  <div class="grid gap-4 p-5 text-sm">
    <header class="flex items-center justify-between gap-3">
      <h2 class="font-display text-lg font-bold" id="qualityTitle">Contrôle qualité</h2>
      <button type="button" class="{btn} {btnSm}" onclick={()=>dialog.close()}>Fermer</button>
    </header>
    <div class="{segmentGroup} justify-self-start" role="group" aria-label="Contrôle à afficher">
      {#each ['Scènes','Raccords','Dialogues'] as name (name)}
        <button type="button" class={segment} aria-pressed={tab===name} onclick={()=>{if(tab!==name) dialogues?.stop();tab=name}}>{name}</button>
      {/each}
    </div>
    {#if tab==='Dialogues'}
      <p class="text-fg-muted">Whisper écoute le français sur ton ordinateur. Le premier essai télécharge le modèle. Vérifie les écarts à l’oreille, tes sous-titres ne changent pas.</p>
      {#if dialogues && playable.length}
        <div class="flex items-center gap-3">
          {#if dialogues.progress}
            <button type="button" class="{btn} {btnSm}" onclick={()=>dialogues?.stop()}>Arrêter l’écoute</button>
          {:else if pendingLines.length}
            <button type="button" class="{btn} {btnSm}" onclick={()=>dialogues?.check(pendingLines)}>Vérifier les dialogues restants ({pendingLines.length})</button>
          {/if}
          <span role="status" class="text-fg-muted">{dialogues.progress || (pendingLines.length?'':'Écoute terminée. Vérifie les résultats ci-dessous.')}</span>
        </div>
      {/if}
    {:else if joins}
      <p class="text-fg-muted">Compare la fin de chaque scène au début de la suivante. Vérifie les personnages, les objets et le décor.</p>
    {:else}
      <p class="text-fg-muted">Le Studio vérifie la durée, des images et le son des scènes avec dialogue. Un plan fixe ou un silence peut être volontaire.</p>
    {/if}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <section class="grid max-h-[60vh] gap-3 overflow-y-auto pr-2 [overflow-wrap:anywhere]" tabindex="0" aria-label={tab==='Scènes'?'Résultats par scène':tab}>
      {#if tab==='Dialogues'}
        {#each spoken as clip (clip.url)}
          <article class="grid gap-3 rounded-card bg-sunk p-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="font-semibold">Scène {clip.n} · {clip.title}</h3>
              <button type="button" class="{btn} {btnSm} shrink-0" onclick={()=>go(clip.n)}>Voir la scène {clip.n}</button>
            </div>
            <p><strong>Prévu</strong> · {clip.line}</p>
            {#if clip.report?.noAudioTrack}
              <p class="text-warning">Cette vidéo n’a pas de piste sonore. Remplace-la pour vérifier les répliques.</p>
            {:else if clip.dialogue}
              {#if clip.dialogue.heard}<p><strong>Entendu</strong> · {clip.dialogue.heard}</p>{/if}
              {#if clip.dialogue.warning}<p class="text-warning">{clip.dialogue.warning}</p>
              {:else}<p class="text-success">Les mots correspondent.</p>{/if}
            {:else}<p class="text-fg-muted">Dialogue à écouter</p>{/if}
            {#if dialogues && !clip.report?.noAudioTrack}
              <div class="flex items-center gap-3">
                <audio class="h-10 grow" aria-label="Écouter la scène {clip.n}" controls preload="none" src={clip.url}></audio>
                {#if !dialogues.progress}
                  <button type="button" class="{btn} {btnSm}" onclick={()=>dialogues?.check([clip])}>{clip.dialogue?'Revérifier':'Vérifier'} la scène {clip.n}</button>
                {/if}
              </div>
            {/if}
          </article>
        {:else}
          <p>Ajoute une vidéo avec des répliques pour comparer les dialogues.</p>
        {/each}
      {:else if joins}
        {#each clips.slice(1) as next,i (next.n)}
          <article class="grid grid-cols-2 gap-3 rounded-card bg-sunk p-3">
            {#each [clips[i],next] as clip,j (clip.n)}
              {@const src=j?clip.report?.first:clip.report?.last}
              <button type="button" class="grid justify-items-center gap-2 rounded-md p-1 hover:bg-raised" onclick={()=>go(clip.n)}>
                <span class="font-semibold">{j?'Début':'Fin'} · Scène {clip.n}</span>
                {#if src}
                  <img class="h-60 rounded-md" {src} alt="{j?'Début':'Fin'} de la scène {clip.n}" />
                {:else}
                  <span class="self-center text-fg-muted">{!clip.url?'Vidéo manquante':clip.report?'Image indisponible':'Analyse en cours…'}</span>
                {/if}
                <span class="text-xs text-link">Voir la scène</span>
              </button>
            {/each}
          </article>
        {:else}
          <p>Il faut deux scènes pour comparer un raccord.</p>
        {/each}
      {:else}
        {#each clips as clip (clip.n)}
          <article class="flex items-center gap-4 rounded-card bg-sunk p-4">
            {#if clip.report?.first}<img class="h-24 rounded-md" src={clip.report.first} alt="" />{/if}
            <div class="grid grow gap-1">
              <h3 class="font-semibold">Scène {clip.n} · {clip.title}</h3>
              {#if !clip.url}<p class="text-fg-muted">Vidéo manquante</p>
              {:else if !clip.report}<p role="status" class="text-fg-muted">Analyse en cours…</p>
              {:else}
                {#each clip.report.warnings as warning (warning)}
                  <p class="text-warning">{warning}</p>
                {:else}<p class="text-success">Aucune alerte</p>{/each}
              {/if}
            </div>
            <button type="button" class="{btn} {btnSm} shrink-0" onclick={()=>go(clip.n)}>Voir la scène {clip.n}</button>
          </article>
        {/each}
      {/if}
    </section>
  </div>
</dialog>
