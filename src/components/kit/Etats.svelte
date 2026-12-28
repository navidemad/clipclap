<script lang="ts">
import { type Entry, toast } from '@/lib/feedback.svelte';
import { STATES } from '@/lib/states';
import { deNom } from '@/lib/text';
import AppVersion from '../AppVersion.svelte';
import EcritureScenario from '../create/EcritureScenario.svelte';
import LoadingSkeleton from '../LoadingSkeleton.svelte';
import OuvertureImpossible from '../OuvertureImpossible.svelte';
import ArretProduction from '../produce/ArretProduction.svelte';
import ExempleMiniature from '../produce/ExempleMiniature.svelte';
import LigneProduction from '../produce/LigneProduction.svelte';
import VueImages from '../produce/VueImages.svelte';
import TroubleshootingLog from '../TroubleshootingLog.svelte';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import StatusBadge from '../ui/StatusBadge.svelte';
import WritingProgress from '../WritingProgress.svelte';
import { scenarioRecu, sections } from './exemples';
import { motif, name } from './Legendes.svelte';
import Radar from './Radar.svelte';

let { demoStart }: { demoStart: number } = $props();
let exampleLog = $state<Entry[]>([
  { at: new Date().setHours(13, 31), text: 'Vidéo, scène 2. Grok n’a pas rendu la vidéo en 15 min.', error: true },
  { at: new Date().setHours(13, 14), text: 'Scénario importé · La Robe Volée' },
]);
</script>

<section class="{card} grid gap-4" aria-labelledby="kState">
  <h2 id="kState" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kState}</h2>
  <div class="grid grid-cols-2 gap-4">
    <div class="grid content-start gap-2">
      {@render motif("Étiquette d'état")}
      <div class="flex flex-wrap gap-2">
        {#each Object.values(STATES) as s (s.status)}<StatusBadge status={s.status} />{/each}
      </div>
      <Radar />
    </div>
    <div class="grid content-start gap-2">
      {@render motif('États partagés')}
      <div class="flex flex-wrap items-center gap-2">
        <StatusBadge status="running" label="ChatGPT génère" size="md" />
        <StatusBadge status="ready" />
        <StatusBadge status="unfound" size="strip" label="Vidéo" />
        <span class="text-xs text-fg-muted">ajoutée à la main</span>
      </div>
      <p class={hint}>Symbole, mot et classes viennent de {@render name('STATES')} ({@render name('src/lib/states.ts')}) : la frise et les cartes disent la même chose.</p>
    </div>
  </div>
  <div class="grid grid-cols-3 gap-4">
    <div class="grid content-start gap-2">
      {@render motif("Bloc d'avancement")}
      <WritingProgress label="ChatGPT prépare l’adaptation…" live={{
        writer: 'chatgpt', since: demoStart, phase: 'waiting', text: 'Maëlle cherche sa robe avant la cérémonie.'
      }} onstop={() => toast('Exemple de suivi')} />
      {@render motif('Écriture du scénario')}
      <EcritureScenario demo label="ChatGPT poursuit le scénario…" live={{
        writer: 'chatgpt', since: demoStart, phase: 'waiting',
        package: { total: 3, retry: 'Relance automatique 1/6 après 1 scène repérée sur 3. La réponse indique « SUITE ».', recu: [scenarioRecu] },
        text: '## SCÈNE 2 — La boutique — 6 secondes\n### PROMPT IMAGE\n```\nMaëlle entre dans la boutique.'
      }} onstop={() => toast('Exemple de suivi')} />
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Vue des images')}
      <VueImages galerie attente />
      {@render motif('Page Visuels')}
      <p class={hint}>Une vignette choisie, une vignette entière et la miniature pas encore créée. La fiche du visuel choisi s’ouvre à droite.</p>
      <div class="flex flex-wrap gap-4 p-1 text-xs">
        <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md bg-sunk ring-2 ring-link ring-offset-2 ring-offset-app"><img src="/affiche.svg" alt="" class="size-full object-contain" /></span><b>Inès</b></div>
        <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md bg-sunk"><img src="/affiche.svg" alt="" class="size-full object-contain" /></span><b>Scène 1</b></div>
        <div class="grid w-34 gap-2"><span class="block aspect-[9/16] overflow-hidden rounded-md border-2 border-dashed border-border-strong bg-sunk"><ExempleMiniature /></span><b>Miniature</b></div>
      </div>
      {@render motif('File de production')}
      <section aria-label="Exemple de file de production" class="grid gap-2 border-t border-border-strong bg-surface px-5 py-2">
        <div class="flex flex-wrap items-center gap-3">
          <h3 class="text-sm font-semibold">File de production</h3>
          <p class="text-sm font-semibold">Production partielle : 1 tâche attend ton intervention, le reste continue.</p>
          <span class="grow"></span>
          <Button size="sm" variant="secondary">Activité</Button>
          <Button variant="ghost" size="sm" aria-expanded="true">Replier la file</Button>
        </div>
      </section>
      {@render motif('Production sur une ligne')}
      <p class={hint}>{@render name('LigneProduction.svelte')} : une production sans accroc tient sur une ligne. « Arrêter… » écrit l’effet de chaque arrêt, « Détails » s’ouvre par-dessus l’écran.</p>
      <div class="flex flex-wrap items-center gap-3 border-t border-border-strong bg-surface px-5 py-2">
        <LigneProduction active={[{ id: 'vid:2', title: 'Scène 2 sur 3 · Vidéo', stage: 'Demande envoyée', since: demoStart }]} video apres="cette tâche"
          suite={{ recus: 1, departs: [demoStart], aVenir: 1, mesure: 240000, video: true }} />
        <ArretProduction apres="cette tâche" video />
        <Button size="sm">Détails</Button>
      </div>
      {@render motif('Panneau à régler')}
      <Notice tone="warning" title="Vidéo, scène 2 · Résultat en attente">Recherche le résultat sans nouvelle génération.</Notice>
      <Button size="sm" variant="primary">Récupérer la vidéo de la scène 2</Button>
      <details open class="rounded-control border border-danger bg-card px-4 py-3 text-sm">
        <summary class="cursor-pointer font-semibold text-danger">À régler (2)</summary>
        <p>Vidéo, scène 2 · Résultat en attente</p>
        <p>Image, scène 3 · page introuvable.</p>
        <Button size="sm">Réessayer</Button>
      </details>
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Remède')}
      <p class="text-xs text-danger">Zone de texte introuvable : es-tu connecté ?</p>
      <div class="flex flex-wrap gap-2">
        <Button size="sm">Vérifier ChatGPT</Button>
        <Button size="sm">Voir le compte ChatGPT</Button>
      </div>
    </div>
  </div>
  <div class="grid grid-cols-2 gap-4">
    <div class="grid content-start gap-2">
      {@render motif('Alerte')}
      <Notice tone="danger" title="Il manque une image">
        <p>Planche {deNom('Inès')}. Importe d'abord la partie précédente, ou ajoute l'image avec « Remplacer par un fichier ».</p>
      </Notice>
      <Notice tone="warning" title="À vérifier"><p>La réplique dépasse la durée de la scène.</p></Notice>
      {@render motif('Ouverture impossible')}
      <OuvertureImpossible failure="Le moteur ne répond pas." onrestore={async () => {}} projets={{ secours: async () => new Date(2026, 11, 26, 14, 5).getTime(), restaurer: async () => {} }} />
    </div>
    <div class="grid content-start gap-2">
      {@render motif('Ligne de journal')}
      <TroubleshootingLog entries={exampleLog} onclear={async (rows) => {exampleLog = exampleLog.filter(e => !rows.includes(e));}} />
    </div>
    <div class="col-span-2 grid content-start gap-2">
      {@render motif('Mise à jour')}
      <p class={hint}>Tout en bas de la barre latérale, large puis réduite.</p>
      <div class="flex items-start gap-sections">
        {#each [{ actuelle: '0.6.2', etat: 'a-jour', verifiee: 0 }, { actuelle: '0.6.2', etat: 'prete', version: '0.7.0' }] as const as etat (etat.etat)}
          <div class="w-60 bg-sunk py-3"><AppVersion {etat} onverifier={() => {}} oninstaller={() => toast('Exemple : ClipClap redémarrerait.')} /></div>
        {/each}
        <div class="w-24 bg-sunk py-3"><AppVersion reduit etat={{ actuelle: '0.6.2', etat: 'prete', version: '0.7.0' }} onverifier={() => {}} oninstaller={() => toast('Exemple : ClipClap redémarrerait.')} /></div>
      </div>
    </div>
  </div>
</section>

<section class="{card} grid gap-4" aria-labelledby="kLoading">
  <h2 id="kLoading" tabindex="-1" class="scroll-mt-6 text-lg font-semibold">{sections.kLoading}</h2>
  <div class="grid gap-3 rounded-card border border-border-subtle bg-app p-4">
    <LoadingSkeleton part="header" />
    <div class="min-w-0 flex-1 p-6"><LoadingSkeleton part="main" /></div>
  </div>
</section>
