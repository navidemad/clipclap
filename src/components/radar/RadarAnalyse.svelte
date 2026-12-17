<script lang="ts">
import Sparkles from '@lucide/svelte/icons/sparkles';
import { radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// L'avis de ChatGPT reste distinct des mesures : il est signalé comme tel, à vérifier, et ne remplace pas l'action principale.
let { video }: { video: string } = $props();
const etat = $derived(radar.analyses[video]);
const enCours = $derived(Object.values(radar.analyses).some((a) => 'etape' in a));
</script>

<section aria-labelledby="radarAnalyse" class="grid gap-2.5 rounded-card bg-card p-4">
  <div class="flex flex-wrap items-center gap-2">
    <h3 id="radarAnalyse" class="mr-auto font-semibold">Pourquoi elle marche</h3>
    {#if etat && 'resultat' in etat}
      <Button size="sm" variant="ghost" disabled={enCours} onclick={() => radar.analyser(video)}>Refaire l’analyse</Button>
    {/if}
  </div>
  {#if !etat}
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
    {@const a = etat.resultat}
    <p class="font-semibold">{a.resume}</p>
    <ul class="grid gap-2" aria-label="Ce qui la fait marcher">
      {#each a.leviers as levier (levier.titre)}
        <li class="text-sm"><span class="font-semibold text-link">{levier.titre}.</span> {levier.detail}</li>
      {/each}
    </ul>
    <h4 class="text-sm font-semibold">À reprendre dans ton adaptation</h4>
    <p class={hint}>« Adapter cette vidéo » les ajoute à ta consigne. Tu pourras les modifier avant d’envoyer la demande.</p>
    <ul class="grid list-disc gap-1 pl-5 text-sm">
      {#each a.reprendre as action (action)}<li>{action}</li>{/each}
    </ul>
    <p class={hint}>
      Analyse rédigée par ChatGPT le {new Date(etat.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} à partir {a.contenu ? 'des chiffres et du texte de la vidéo' : 'des chiffres seulement (TikTok n’a pas donné le texte de la vidéo)'}. Vérifie-la avant de t’en servir.
      {a.prudence}
    </p>
  {/if}
</section>
