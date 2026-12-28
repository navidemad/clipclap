<script lang="ts">
import KeyRound from '@lucide/svelte/icons/key-round';
import LogIn from '@lucide/svelte/icons/log-in';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { tick } from 'svelte';
import { etatCompte } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { production } from '@/lib/production.svelte';
import { cleHiggsfield } from '@/lib/remedy';
import { estHiggsfield, type Site, siteName } from '@/lib/tabs';
import Button from './ui/Button.svelte';

let { site, writing = false, demo = false, target }: { site: Site; writing?: boolean; demo?: boolean; target?: string } = $props();
// Les modèles Higgsfield n’ont pas de compte à connecter, seulement une clé.
const agent = $derived(site === 'gpt' ? 'codex' : estHiggsfield(site) ? undefined : site);
const name = $derived(siteName(site));
const title = $derived(`${writing ? 'Écriture' : site === 'grok' || estHiggsfield(site) ? 'Vidéo' : 'Images'} (${name})`);
const state = $derived(demo ? 'unknown' : production.conn[site]);
const conseil = $derived.by(() => {
  if (state === 'unknown')
    return estHiggsfield(site)
      ? 'Clé Higgsfield non vérifiée. La vérifier ne lance aucune vidéo.'
      : 'Compte non vérifié. Vérifie-le avant ta première demande.';
  const { label, message } = etatCompte(site, state, production.raisons[site]);
  return message || (label === 'À connecter' ? 'Connecte ton compte pour continuer.' : `${label}.`);
});
const checking = $derived(Object.values(production.conn).includes('checking'));
const unavailable = $derived(
  demo ? 'Exemple du kit' : !estHiggsfield(site) && !desktop.prets ? 'Attends la fin de l’installation des outils IA.' : undefined,
);
async function verify() {
  // L’écran peut retirer ce bloc dès que le compte est prêt : ses props ne se lisent plus après l’attente.
  const checked = site;
  const cible = target;
  const previous = document.activeElement;
  if (agent) delete desktop.instructions[agent];
  await production.checkConnections(checked);
  await tick();
  if (production.conn[checked] === 'ok' && cible && !previous?.isConnected && document.activeElement === document.body)
    document.getElementById(cible)?.focus();
}
</script>

{#if state!=='ok'}
  <div role="group" aria-label={title} class="flex flex-wrap items-center gap-2 rounded-control border border-border-strong bg-surface p-3 text-xs">
    <p role="status" class="min-w-0 grow basis-48">
      <b>{title}</b> ·
      {state === 'checking' ? 'Vérification en cours…' : unavailable || (agent && desktop.instructions[agent]) || conseil}
    </p>
    {#if desktop.disponible || demo}
      <Button size="sm" disabled={!!unavailable || checking} title={unavailable ?? (checking?'Vérification en cours':undefined)} onclick={verify}><RefreshCw size={14} aria-hidden="true" />Vérifier {name}</Button>
      <Button size="sm" variant="ghost" disabled={!!unavailable || checking} title={unavailable ?? (checking?'Vérification en cours':undefined)} onclick={()=>agent?desktop.connecter(agent):cleHiggsfield()}>{#if agent}<LogIn size={14} aria-hidden="true" />Connecter {name}{:else}<KeyRound size={14} aria-hidden="true" />Voir la clé{/if}</Button>
    {:else}
      <span>Ouvre ClipClap sur ton ordinateur pour te connecter.</span>
    {/if}
  </div>
{/if}
