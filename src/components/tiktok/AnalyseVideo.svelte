<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import { onMount } from 'svelte';
import { COMPAREES_MIN, chiffre, NOMS, ORDRE, pistes, verdict } from '@/lib/analyseTikTok';
import { reportIssue } from '@/lib/feedback.svelte';
import type { VideoTikTok } from '@/lib/platform/tiktok';
import { videosTikTok } from '@/lib/videosTikTok.svelte';
import { field, hint, label, lienIcone } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Notice from '../ui/Notice.svelte';

// Une vidéo face aux autres : le film dont elle vient, les écarts mesurés, puis ce que la suite peut garder ou essayer.
let { video, onfermer }: { video: VideoTikTok; onfermer: () => void } = $props();
let dialog = $state<HTMLDialogElement>();
onMount(() => dialog?.showModal());
const analyse = $derived(videosTikTok.analyses[video.id]);
const lien = $derived(videosTikTok.liens[video.id]);
const film = $derived(videosTikTok.films.find((f) => f.key === lien?.film));
const conseils = $derived(analyse && verdict(analyse) ? pistes(analyse) : undefined);
const jours = $derived(analyse?.jours ?? 0);
const ecarts = { haut: '↑ Au-dessus', bas: '↓ En dessous', normal: '= Comme d’habitude' };
const couleurs = { haut: 'text-success', bas: 'text-warning', normal: 'text-fg-muted' };
const attentes = $derived({
  age: 'Cette vidéo a moins d’un jour : TikTok la montre encore à ses premiers spectateurs. La comparaison viendra avec un prochain relevé.',
  videos: `Il faut au moins ${COMPAREES_MIN} autres vidéos publiées depuis plus d’un jour. Tu en as ${analyse?.comparees ?? 0}.`,
  vues: 'Il y a encore trop peu de vues ou de réactions : quelques personnes suffiraient à changer le résultat.',
});
const choisir = (cle: string) =>
  videosTikTok.choisir(video.id, cle).catch(() => reportIssue('Film non enregistré. Vérifie l’espace libre et réessaie.'));
</script>

{#snippet liste(titre: string, textes: string[])}
  {#if textes.length}
    <div class="grid content-start gap-2">
      <h4 class="font-semibold">{titre}</h4>
      <ul class="grid list-disc gap-1 pl-5">{#each textes as texte (texte)}<li>{texte}</li>{/each}</ul>
    </div>
  {/if}
{/snippet}

<Dialog heading="Analyse de la vidéo" width="wide" bind:element={dialog} aria-label="Analyse de la vidéo" onclose={onfermer}>
  <div class="grid gap-cartes text-sm">
    <div class="grid justify-items-start gap-1">
      <p class="text-base font-semibold wrap-anywhere">{video.titre || 'Sans description'}</p>
      <p class={hint}>Publiée le {new Date(video.creee).toLocaleDateString('fr-FR')}</p>
      {#if video.lien}<a class="{lienIcone} text-link" href={video.lien} target="_blank" rel="noopener noreferrer">Voir sur TikTok<ExternalLink size={14} aria-hidden="true" /></a>{/if}
    </div>
    {#if film && !lien?.sur}
      <Notice tone="warning" title="Film à confirmer">
        Cette vidéo ressemble à « {film.title} ». Tant que tu ne confirmes pas, l’épisode suivant n’utilise pas ses chiffres.
        {#snippet aside()}<Button variant="primary" onclick={() => choisir(film.key)}>Oui, c’est ce film</Button>{/snippet}
      </Notice>
    {/if}
    <label class={label}>Film de ClipClap
      <select class="{field} font-normal" value={lien?.film ?? ''} onchange={(e) => choisir(e.currentTarget.value)}>
        <option value="">Aucun film de ClipClap</option>
        {#each videosTikTok.films as f (f.key)}<option value={f.key}>{f.title}</option>{/each}
      </select>
    </label>
    <section class="grid gap-bloc" aria-label="Comparaison">
      <h3 class="text-base font-semibold">Face à tes autres vidéos</h3>
      {#if !analyse}
        <p>ClipClap compare tes 100 vidéos les plus récentes. Celle-ci est plus ancienne.</p>
      {:else if analyse.attente}
        <p>{attentes[analyse.attente]}</p>
      {:else}
        <table class="w-full text-right tabular-nums">
          <thead class="text-xs text-fg-muted">
            <tr>
              <th scope="col" class="p-2 text-left font-semibold">Mesure</th>
              {#each ['Cette vidéo', 'D’habitude', 'Résultat'] as titre (titre)}<th scope="col" class="p-2 font-semibold">{titre}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each ORDRE as m (m)}
              {const mesure = $derived(analyse.mesures[m])}
              <tr class="border-t border-border-subtle">
                <th scope="row" class="p-2 text-left font-normal">{m === 'vues' ? `Vues après ${jours} jour${jours > 1 ? 's' : ''}` : `${NOMS[m]} pour 1 000 vues`}</th>
                {#if mesure}
                  <td class="p-2 font-semibold">{chiffre(mesure.valeur)}</td>
                  <td class="p-2">{chiffre(mesure.habitude)}</td>
                  <td class="p-2 font-semibold {couleurs[mesure.ecart]}">{ecarts[mesure.ecart]}</td>
                {:else}<td class="p-2 text-fg-muted" colspan="3">Pas encore assez de relevés ou de réactions</td>{/if}
              </tr>
            {/each}
          </tbody>
        </table>
        <p class={hint}>« D’habitude » est la valeur du milieu de tes {analyse.comparees} autres vidéos récentes. Les vues se comparent au même âge.</p>
      {/if}
    </section>
    {#if conseils}
      <section class="grid gap-bloc" aria-label="Pistes pour la suite">
        <h3 class="text-base font-semibold">Pistes pour la suite</h3>
        {#if conseils.garder.length || conseils.essayer.length}
          <div class="grid grid-cols-2 gap-cartes">{@render liste('À garder', conseils.garder)}{@render liste('À essayer', conseils.essayer)}</div>
          {#if film && lien?.sur}<p>Si tu écris l’épisode suivant de « {film.title} », l’IA recevra ces pistes.</p>{/if}
        {:else}<p>Cette vidéo fait comme d’habitude. Ses chiffres ne montrent rien à changer.</p>{/if}
        <p class={hint}>TikTok ne dit pas à quel moment les spectateurs partent. Ces pistes partent d’un écart, pas d’une cause prouvée.</p>
      </section>
    {/if}
  </div>
</Dialog>
