<script lang="ts">
import Copy from '@lucide/svelte/icons/copy';
import { activity, clearActivity } from '@/lib/feedback.svelte';
import type { LogFilter } from '@/lib/logs/filterLogs';
import { rapport } from '@/lib/logs/rapport';
import { detailMiseAJour, miseAJour } from '@/lib/miseAJour.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { projects } from '@/lib/production.svelte';
import { profiles, settings, storyWriter, writerName } from '@/lib/settings.svelte';
import { siteName } from '@/lib/tabs';
import TroubleshootingLog from './TroubleshootingLog.svelte';
import { card, hint } from './ui';
import Button from './ui/Button.svelte';

// Page Debug : un rapport à envoyer au développeur, puis le journal qu’il contient.
let { filter = $bindable('all') }: { filter?: LogFilter } = $props();
let etat = $state<'copie' | 'refus'>();

async function copier() {
  etat = undefined;
  // Seulement des réglages et des comptes : ni clé, ni jeton, ni nom de compte (`rapport` masque aussi le journal).
  const infos = {
    Version: miseAJour.etat ? `${miseAJour.etat.actuelle}, ${detailMiseAJour(miseAJour.etat)}` : 'aperçu',
    Système: navigator.userAgent,
    Écriture: `${writerName(storyWriter())}, ${profiles[settings.profile]}`,
    Vidéos: siteName(settings.moteurVideo),
    'Comptes à relier': preparation.aRegler.map(({ site }) => siteName(site)).join(', ') || 'aucun',
    Projets: String(projects.list.length),
  };
  // Un service payant tiers répond mal chez un seul créateur : ses derniers échanges disent pourquoi.
  const dreamina = await window.studio?.dreamina?.journal().catch(() => []);
  try {
    await navigator.clipboard.writeText(rapport(infos, activity.entries, Date.now(), dreamina));
    etat = 'copie';
  } catch {
    etat = 'refus';
  }
}
</script>

<section class="{card} flex flex-wrap items-center gap-bloc" aria-labelledby="tRapport">
  <div class="grid min-w-96 flex-1 gap-1">
    <h2 id="tRapport" class="text-lg font-semibold">Un souci avec ClipClap ?</h2>
    <p class="text-sm text-fg-muted">Copie ce rapport et envoie-le au développeur. Il contient la version, tes réglages d’IA et le journal ci-dessous, avec le titre de tes films. Si tu utilises Seedance, il ajoute les derniers échanges techniques avec Dreamina, sans tes consignes. Les clés, les adresses et les noms de compte sont masqués.</p>
    <p role={etat === 'refus' ? 'alert' : 'status'} class="text-sm {etat === 'refus' ? 'text-danger' : 'text-success'} empty:hidden">{etat === 'copie' ? '✓ Rapport copié. Colle-le dans ton message.' : etat === 'refus' ? 'Copie refusée. Sélectionne les lignes du journal et copie-les.' : ''}</p>
  </div>
  <Button variant="primary" onclick={copier}><Copy size={18} aria-hidden="true" />Copier le rapport</Button>
</section>
<TroubleshootingLog entries={activity.entries} onclear={clearActivity} bind:filter />
<p class={hint}>Pour qui développe ClipClap : <a class="text-link underline" href="/kit.html" target="_blank" rel="noopener noreferrer">ouvrir le Kit UI</a> dans une nouvelle fenêtre.</p>
