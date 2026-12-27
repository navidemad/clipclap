<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { untrack } from 'svelte';
import { catalogue, lienSon } from '@/lib/musiques';
import type { PistesRadar } from '@/lib/radarAnalyse';
import { radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import Switch from '../ui/Switch.svelte';

// L'avis de ChatGPT reste distinct des mesures : il est signalé comme tel, à vérifier, et ne remplace pas l'action principale.
let { video, adapter }: { video: string; adapter: boolean } = $props();
const etat = $derived(radar.analyses[video]);
const morceau = $derived(etat && 'resultat' in etat ? catalogue.find((s) => s.id === etat.resultat.musique) : undefined);
const enCours = $derived(Object.values(radar.analyses).some((a) => 'etape' in a));
let retenues = $state<Record<string, boolean>>({});
let musique = $state(false);
export function choix(): PistesRadar | undefined {
  if (!adapter || !etat || !('resultat' in etat)) return;
  const actions = etat.resultat.reprendre.filter((_, i) => retenues[i]);
  const son = musique && morceau;
  if (actions.length || son) return { actions, ...(son && { musique: son.id }) };
}
let verifiee = $state('');
$effect(() => {
  const id = video;
  let active = true;
  void untrack(() => radar.lireAnalyse(id)).then(() => {
    if (active) verifiee = id;
  });
  return () => {
    active = false;
  };
});
</script>

<section aria-labelledby="radarAnalyse" class="grid gap-bloc rounded-card bg-card p-4">
  <div class="flex flex-wrap items-center gap-2">
    <h3 id="radarAnalyse" class="mr-auto font-semibold">Pourquoi elle marche</h3>
    {#if etat && 'resultat' in etat}
      <Button size="sm" variant="ghost" disabled={enCours} onclick={() => radar.analyser(video)}>Refaire l’analyse</Button>
    {/if}
  </div>
  {#if !etat && verifiee!==video}
    <p class={hint} role="status">Recherche de l’analyse enregistrée…</p>
  {:else if !etat}
    <p class={hint}>ChatGPT lit la description et les sous-titres de la vidéo sur TikTok, puis les compare aux chiffres du Radar. Compte environ une minute.</p>
    <div>
      <Button size="sm" disabled={enCours} title={enCours ? 'Une autre analyse est en cours.' : undefined} onclick={() => radar.analyser(video)}>
        <Sparkles size={16} aria-hidden="true" />Analyser avec ChatGPT
      </Button>
    </div>
  {:else if 'etape' in etat}
    <div class="flex flex-wrap items-center gap-3">
      <p role="status" class="text-sm">{etat.etape === 'lecture' ? 'Lecture de la vidéo sur TikTok…' : 'ChatGPT analyse la vidéo…'}</p>
      <Button size="sm" variant="ghost" onclick={() => radar.arreterAnalyse()}>Arrêter</Button>
    </div>
  {:else if 'erreur' in etat}
    <Notice tone="danger" title="Analyse impossible">
      <p>{etat.erreur}</p>
      {#snippet aside()}<Button size="sm" onclick={() => radar.analyser(video)}>Réessayer</Button>{/snippet}
    </Notice>
  {:else}
    {const a = $derived(etat.resultat)}
    <p class="font-semibold">{a.resume}</p>
    <ul class="grid gap-2" aria-label="Ce qui la fait marcher">
      {#each a.leviers as levier (levier.titre)}
        <li class="text-sm"><span class="font-semibold text-link">{levier.titre}.</span> {levier.detail}</li>
      {/each}
    </ul>
    <h4 class="text-sm font-semibold">À reprendre dans ton adaptation</h4>
    {#if adapter}<p class={hint}>Active les pistes à garder avant de cliquer sur « Adapter cette vidéo ».</p>{/if}
    <ul class="grid gap-2 text-sm wrap-anywhere">
      {#each a.reprendre as action,i (action)}
        <li>{#if adapter}<Switch label={action} checked={!!retenues[i]} onchange={v=>retenues[i]=v} />{:else}{action}{/if}</li>
      {/each}
    </ul>
    {#if morceau}
      <h4 class="text-sm font-semibold">Musique suggérée · {morceau.ambiance}</h4>
      <a class="text-sm text-link underline" target="_blank" rel="noopener noreferrer" href={lienSon(morceau)}>{morceau.titre}</a>
      {#if a.placement}<p class="text-sm wrap-anywhere">{a.placement}</p>{/if}
      {#if adapter}<Switch label="Garder ce titre dans les suggestions du film" bind:checked={musique} />{/if}
      <p class={hint}>Vérifie sa disponibilité et ajoute-le dans TikTok à la publication. Le fichier vidéo reste inchangé.</p>
    {/if}
    <p class={hint}>
      Analyse rédigée par ChatGPT le {new Date(etat.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à partir {a.contenu ? 'des chiffres et du texte de la vidéo' : 'des chiffres seulement (TikTok n’a pas donné le texte de la vidéo)'}. Vérifie-la avant de t’en servir.
      {a.prudence}
    </p>
  {/if}
</section>
