<script lang="ts">
import { activity, clearActivity } from '@/lib/feedback.svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import { card } from './ui';

let filter = $state<LogFilter>('all');
</script>

<div class="grid min-w-0 gap-5">
  <section class="{card} grid gap-2" aria-labelledby="tAcp">
    <h2 id="tAcp" class="text-lg font-semibold">Comptes reliés au Studio</h2>
    <p class="text-sm text-fg-muted">La connexion de Codex (ton compte ChatGPT), de Claude Code et de Grok Build arrive dans une prochaine version de l’application. D’ici là, utilise l’extension pour l’adaptation et la production.</p>
    <p class="text-xs text-fg-muted">Une clé API, un quota épuisé ou des crédits supplémentaires disponibles bloquent l’envoi. Consulte le journal ci-dessous pour connaître la cause.</p>
  </section>
  <section class="{card} grid gap-2" aria-labelledby="tGrok">
    <h2 id="tGrok" class="text-lg font-semibold">Vidéos avec Grok Build</h2>
    <p class="text-sm text-fg-muted">Le mode zéro rétention bloque la vidéo. Vérifie /privacy dans Grok Build. Si tu désactives ce mode, Grok pourra conserver les données envoyées. Tu peux aussi garder ce mode et importer tes MP4.</p>
  </section>
  <TroubleshootingLog entries={activity.entries} onclear={clearActivity} bind:filter />
</div>
