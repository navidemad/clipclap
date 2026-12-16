<script lang="ts">
import { desktop } from '@/lib/bureau.svelte';
import { activity, clearActivity } from '@/lib/feedback.svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { production, projects } from '@/lib/production.svelte';
import EtatBureau from './EtatBureau.svelte';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';

let { ouvrir }: { ouvrir: (cle: string) => void } = $props();
const espace = window.studio?.bureau?.espace();
const bloques = $derived(
  projects.list.filter(
    (p) =>
      !production.statutTravail(p.key) &&
      (p.key === 'pkg:' + production.pkg?.id ? production.currentStatus() : p.status).startsWith('À régler'),
  ),
);
let filter = $state<LogFilter>('all');
const comptes = [
  ['codex', 'Codex (ChatGPT)'],
  ['claude', 'Claude Code'],
  ['grok', 'Grok Build'],
] as const;
const outils = $derived(desktop.outils);
</script>

<div class="grid min-w-0 gap-5">
  {#if espace}<EtatBureau {espace} prets={desktop.prets} {bloques} {ouvrir} />{/if}
  <section class="{card} grid gap-2" aria-labelledby="tAcp">
    <h2 id="tAcp" tabindex="-1" class="text-lg font-semibold">Comptes reliés au Studio</h2>
    {#if desktop.disponible}
      <p class="text-sm text-fg-muted">Connecte chaque compte une fois avec ton abonnement : un terminal s’ouvre, suis ses instructions, puis clique sur « Vérifier les comptes » dans la barre latérale. Codex utilise ton compte ChatGPT. Claude Code ne sert que si tu l’as choisi dans Réglages.</p>
      {#if outils?.etat === 'installation'}
        <p class="text-sm" role="status">Installation des outils IA et de montage à {outils.progression} %. Garde le Studio ouvert.</p>
      {:else if outils?.etat === 'erreur'}
        <p class="text-sm" role="status">Outils IA et de montage non installés. Vérifie ta connexion Internet. Le Studio réessaie tout seul.</p>
      {:else if !desktop.prets}
        <p class="text-sm" role="status">Préparation des outils IA et de montage…</p>
      {/if}
      <div class="flex flex-wrap gap-2">
        {#each comptes as [agent, nom] (agent)}
          <Button id="account-{agent}" disabled={!desktop.prets} title={desktop.prets ? undefined : 'Disponible une fois les outils IA installés'} onclick={() => desktop.connecter(agent)}>Connecter {nom}</Button>
        {/each}
      </div>
    {:else}
      <p class="text-sm text-fg-muted">Ouvre l’application de bureau Studio TikTok pour connecter Codex (ton compte ChatGPT), Claude Code et Grok Build.</p>
    {/if}
    <p id="limites" tabindex="-1" class="text-sm text-fg-muted">Quota épuisé ? Attends son renouvellement avant de réessayer. Le Studio bloque aussi les envois avec une clé API ou des crédits supplémentaires. Consulte le journal pour identifier le compte concerné.</p>
  </section>
  <section class="{card} grid gap-2" aria-labelledby="tGrok">
    <h2 id="tGrok" tabindex="-1" class="text-lg font-semibold">Vidéos avec Grok Build</h2>
    <p class="text-sm text-fg-muted">Le mode zéro rétention bloque la vidéo. Vérifie /privacy dans Grok Build. Si tu désactives ce mode, Grok pourra conserver les données envoyées. Tu peux aussi garder ce mode et importer tes MP4.</p>
  </section>
  <TroubleshootingLog entries={activity.entries} onclear={clearActivity} bind:filter />
</div>
