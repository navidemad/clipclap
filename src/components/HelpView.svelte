<script lang="ts">
import { desktop } from '@/lib/bureau.svelte';
import { activity, clearActivity } from '@/lib/feedback.svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { miseAJour } from '@/lib/miseAJour.svelte';
import { production, projects } from '@/lib/production.svelte';
import { settings, storyWriter } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import Accounts from './Accounts.svelte';
import AppVersion from './AppVersion.svelte';
import CleHiggsfield from './CleHiggsfield.svelte';
import EtatBureau from './EtatBureau.svelte';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import { card } from './ui';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

let { accounts, ouvrir }: { accounts: boolean; ouvrir: (cle: string) => void } = $props();
const espace = $derived(accounts ? undefined : window.studio?.bureau?.espace());
const bloques = $derived(
  projects.list.filter(
    (p) =>
      !production.statutTravail(p.key) &&
      (p.key === 'pkg:' + production.pkg?.id ? production.currentStatus() : p.status).startsWith('À régler'),
  ),
);
let filter = $state<LogFilter>('all');
const claude = $derived(storyWriter() === 'claude');
const comptes = $derived([
  [
    'codex',
    'ChatGPT',
    claude ? 'Compte ChatGPT pour créer les images et aider aux réglages du film.' : 'Compte ChatGPT pour écrire et créer les images.',
  ],
  [
    'claude',
    'Claude',
    claude
      ? 'Compte Claude pour écrire l’histoire et les scènes. Sans abonnement Claude, choisis ChatGPT dans Réglages → Création.'
      : 'Facultatif. Pour écrire avec Claude, choisis-le dans Réglages → Création.',
  ],
  [
    'grok',
    'Grok',
    settings.moteurVideo !== 'grok'
      ? `Facultatif. Tu crées tes vidéos avec ${siteName(settings.moteurVideo)}.`
      : 'Compte Grok pour créer les vidéos.',
  ],
] as const);
const outils = $derived(desktop.outils);
</script>

<div class="grid min-w-0 gap-5">
  {#if accounts}
  <section class="{card} grid gap-2" aria-labelledby="tAcp">
    <h2 id="tAcp" tabindex="-1" class="text-lg font-semibold">Comptes reliés au Studio</h2>
    <p class="text-sm text-fg-muted">Connecte chaque compte dont tu as besoin avec ton abonnement.</p>
    <ol class="grid grid-cols-3 gap-3 text-sm">
      {#each ['Choisis ton service ci-dessous.', 'Suis les étapes dans la fenêtre ouverte, puis reviens ici.', 'Vérifie ton compte et reprends la tâche dans ton film.'] as step, i (step)}
        <li class="flex items-start gap-2 rounded-control bg-input p-3"><span class="font-semibold text-link">{i+1}</span>{step}</li>
      {/each}
    </ol>
    {#if desktop.disponible}
      {#if outils?.etat === 'installation'}
        {@const value = outils.progression}
        <Notice tone="info" title="Installation des outils IA et de montage à {value} %">
          Garde le Studio ouvert. Tu pourras connecter tes comptes à la fin de l’installation.
          {#snippet extra()}
            <progress class="w-full accent-info" aria-label="Installation des outils" {value} max="100">{value} %</progress>
          {/snippet}
        </Notice>
      {:else if outils?.etat === 'erreur'}
        <p class="text-sm" role="status">Outils IA et de montage non installés. Vérifie ta connexion Internet. Le Studio réessaie tout seul.</p>
      {:else if !desktop.prets}
        <p class="text-sm" role="status">Préparation des outils IA et de montage…</p>
      {/if}
    {:else}
      <p class="text-sm text-fg-muted">Pour te connecter, ouvre l’application de bureau ClipClap.</p>
    {/if}
    {#if desktop.disponible}
      <Accounts conn={production.conn} disabled={!desktop.prets} oncheck={() => {
        delete desktop.instructions.claude;
        delete desktop.instructions.codex;
        delete desktop.instructions.grok;
        production.checkConnections();
      }} />
    {/if}
    {#each comptes as [agent, nom, usage] (agent)}
      {@const site = agent === 'codex' ? 'gpt' : agent}
      {@const checking = Object.values(production.conn).includes('checking')}
      <div id="guide-{agent}" tabindex="-1" class="flex flex-wrap items-center gap-3 rounded-control border border-border-subtle p-3">
        <div class="grid min-w-0 grow basis-56 gap-1">
          <h3 class="font-semibold">{nom}</h3>
          <p class="text-sm text-fg-muted">{usage}</p>
          {#if desktop.disponible}
            <p class="text-sm" role="status">{production.conn[site]==='checking' ? 'Vérification en cours…' : desktop.instructions[agent] || (production.conn[site]==='ok'?'Compte vérifié.': production.conn[site]==='bad'?'Vérification impossible. Reconnecte ce compte.':'Compte non vérifié.')}</p>
          {/if}
        </div>
        {#if desktop.disponible}
          <Button size="sm" id="account-{agent}" disabled={!desktop.prets} title={desktop.prets ? undefined : 'Disponible une fois les outils IA installés'} onclick={() => desktop.connecter(agent)}>Connecter {nom}</Button>
          <Button size="sm" disabled={checking || !desktop.prets} title={checking ? 'Vérification en cours' : desktop.prets ? undefined : 'Attends la fin de l’installation'} onclick={() => {delete desktop.instructions[agent];production.checkConnections(site);}}>Vérifier {nom}</Button>
        {/if}
      </div>
    {/each}
    <p id="limites" tabindex="-1" class="text-sm text-fg-muted">Si tu as atteint la limite de ton abonnement, attends son renouvellement. Avec ChatGPT, Claude et Grok, le Studio refuse les demandes qui pourraient entraîner des frais supplémentaires. Happy Wan et Magi 2 sont payants à part : le Studio affiche leur prix et attend ta confirmation avant chaque lancement.</p>
  </section>
  <section class="{card} grid gap-2" aria-labelledby="tGrok">
    <h2 id="tGrok" tabindex="-1" class="text-lg font-semibold">Vidéos avec Grok</h2>
    <p class="text-sm text-fg-muted">Si Grok ne peut pas conserver tes données, il ne peut pas créer la vidéo. Tu peux garder ce réglage et ajouter tes MP4 à la main.</p>
    <details class="text-sm"><summary class="cursor-pointer text-link">Voir le réglage de confidentialité de Grok</summary>
      <p class="mt-2">Dans la fenêtre de connexion de Grok, saisis /privacy pour vérifier le mode zéro rétention. Si tu le désactives, Grok pourra conserver les données envoyées.</p>
    </details>
  </section>
  {#if window.studio?.higgsfield}<CleHiggsfield service={window.studio.higgsfield} />{/if}
  {:else}
  {#if espace}<EtatBureau {espace} prets={desktop.prets} {bloques} {ouvrir} />{/if}
  {#if miseAJour.etat}
    <AppVersion etat={miseAJour.etat} echec={miseAJour.echec} onverifier={() => miseAJour.verifier()} oninstaller={() => miseAJour.installer()} />
  {/if}
  <TroubleshootingLog entries={activity.entries} onclear={clearActivity} bind:filter />
  {/if}
</div>
