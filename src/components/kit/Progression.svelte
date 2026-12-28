<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import { toast } from '@/lib/feedback.svelte';
import CharacterIdeas from '../CharacterIdeas.svelte';
import MediaProgress from '../MediaProgress.svelte';
import TempsRestant from '../produce/TempsRestant.svelte';
import { card, hint, lienIcone, pastille, puce, voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import EditSection from '../ui/EditSection.svelte';
import Notice from '../ui/Notice.svelte';
import { sections } from './exemples';
import { motif } from './Legendes.svelte';

let { demoStart, onouvrir }: { demoStart: number; onouvrir: () => void } = $props();
let pick = $state('parfum humanoïde');
</script>

<div class="grid grid-cols-2 gap-5">
  <section class="{card} grid content-start gap-4" aria-labelledby="kPills">
    <h2 id="kPills" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kPills}</h2>
    {@render motif('Pastille de choix')}
    <CharacterIdeas value={pick} onpick={(idea) => pick = idea} />
    <div class="flex gap-controle"><button type="button" class={puce} aria-pressed={!!pick} onclick={() => pick = pick ? '' : 'fruit humanoïde'}><ChevronDown size={14} aria-hidden="true" />Fruit choisi</button></div>
    <div class="flex items-start gap-8">
      <div class="grid gap-2">
        {@render motif("Pastille d'origine")}
        <span class="{pastille} bg-success-soft text-success">Sous-titres TikTok</span>
      </div>
      <div class="grid gap-2">
        {@render motif('Pastille de durée')}
        <span class="{pastille} bg-sunk tabular-nums">6 s</span>
      </div>
      <div class="grid gap-2">
        {@render motif('Lien avec icône')}
        <button type="button" class="{lienIcone} text-xs text-link" onclick={()=>toast('Exemple du kit')}><ChevronDown size={14} aria-hidden="true" />Voir la suite</button>
      </div>
    </div>
    {@render motif("Compteur d'avancement")}
    <div class="flex gap-cartes text-xs text-fg-muted">
      <span class="inline-flex items-center gap-1" role="progressbar" aria-label="Planches" aria-valuemin={0} aria-valuemax={2} aria-valuenow={2} aria-valuetext="2 sur 2"><Check size={14} class="text-success" aria-hidden="true" />Planches<b class="tabular-nums text-fg">2/2</b></span>
      <span class="inline-flex items-center gap-1" role="progressbar" aria-label="Vidéos" aria-valuemin={0} aria-valuemax={3} aria-valuenow={1} aria-valuetext="1 sur 3">Vidéos<b class="tabular-nums text-fg">1/3</b></span>
    </div>
    <div class="flex items-center gap-3">
      <Notice tone="info" title="Montage · 70 %" class="grow"><p>Assemblage des images et du son</p></Notice>
      <Button>Arrêter le montage</Button>
    </div>
    <MediaProgress live={{ id: 'source', title: 'Transcription locale · français · Qwen3-ASR 1.7B', stage: 'Chargement du modèle Qwen3-ASR', since: demoStart }} detail="42 Mo lus" />
    <MediaProgress live={{ id: 'vid:2', title: 'Scène 2 sur 3 · Vidéo', stage: 'Demande envoyée à Happy Wan', habituel: 240000, limite: 900000, references: 2, since: demoStart }} />
    <MediaProgress live={{ id: 'montage', title: 'Préparation du montage', stage: 'Copie du fichier 2 sur 6 · 02-scene.webm', since: demoStart }} />
    <MediaProgress ligne live={{ id: 'char:1', title: 'Planche 1 sur 4 · Maëlle', stage: 'Demande envoyée à ChatGPT', habituel: 60000, limite: 900000, since: demoStart }} />
    {@render motif('Temps restant')}
    <TempsRestant recus={0} departs={[demoStart]} aVenir={8} video />
    <TempsRestant recus={4} departs={[demoStart]} aVenir={4} mesure={240000} video depuis={demoStart} />
  </section>

  <section class="{card} grid content-start gap-4" aria-labelledby="kMore">
    <h2 id="kMore" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kMore}</h2>
    {@render motif('Volet de l’inspecteur')}
    <details class="group rounded-md bg-app p-2">
      <summary class={voletTitre}><span class="grow font-semibold">Sous-titres · calés sur la voix</span><ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" /></summary>
      <p class="mt-2 text-sm">Contenu déplié.</p>
    </details>
    {@render motif('Section repliable')}
    <EditSection title="Ce qui est dit" summary="Ma robe ?! Qui a fait ça ?"><p class="text-sm">Contenu déplié.</p></EditSection>
    <div class="flex gap-8">
      <div class="grid gap-2">
        {@render motif('Dialogue')}
        <p class={hint}>Fermer ou Échap te ramène au bouton d’ouverture.</p>
        <Button onclick={onouvrir}>Ouvrir un dialogue</Button>
      </div>
      <div class="grid gap-2">
        {@render motif('Message éphémère')}
        <Button onclick={() => toast('Importé : 3 scènes, 2 personnages')}>Afficher un message</Button>
      </div>
    </div>
  </section>
</div>
