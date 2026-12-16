<script lang="ts">
import { tick } from 'svelte';
import { desktop } from '@/lib/bureau.svelte';
import { production } from '@/lib/production.svelte';
import { type Site, siteName } from '@/lib/tabs';
import Button from './ui/Button.svelte';

let { site, writing = false, demo = false, target }: { site: Site; writing?: boolean; demo?: boolean; target?: string } = $props();
const agent = $derived(site === 'gpt' ? 'codex' : site);
const name = $derived(siteName(site));
const title = $derived(`${writing ? 'Écriture' : site === 'grok' ? 'Vidéo' : 'Images'} (${name})`);
const state = $derived(demo ? 'unknown' : production.conn[site]);
const checking = $derived(Object.values(production.conn).includes('checking'));
const unavailable = $derived(demo ? 'Exemple du kit' : !desktop.prets ? 'Attends la fin de l’installation des outils IA.' : undefined);
async function verify() {
  const checked = site;
  const previous = document.activeElement;
  delete desktop.instructions[agent];
  await production.checkConnections(checked);
  await tick();
  if (site === checked && state === 'ok' && target && !previous?.isConnected && document.activeElement === document.body)
    document.getElementById(target)?.focus();
}
</script>

{#if state!=='ok'}
  <div role="group" aria-label={title} class="flex flex-wrap items-center gap-2 rounded-control border border-border-strong bg-surface p-3 text-xs">
    <p role="status" class="min-w-0 grow basis-48">
      <b>{title}</b> ·
      {state==='checking'?'Vérification en cours…':unavailable || desktop.instructions[agent] || (state==='bad'?'Reconnecte ton compte puis vérifie-le ici.':'Compte non vérifié. Vérifie-le avant ta première demande.')}
    </p>
    {#if desktop.disponible || demo}
      <Button size="sm" disabled={!!unavailable || checking} title={unavailable ?? (checking?'Vérification en cours':undefined)} onclick={verify}>Vérifier {name}</Button>
      <Button size="sm" variant="ghost" disabled={!!unavailable || checking} title={unavailable ?? (checking?'Vérification en cours':undefined)} onclick={()=>desktop.connecter(agent)}>Connecter {name}</Button>
    {:else}
      <span>Ouvre ClipClap sur ton ordinateur pour te connecter.</span>
    {/if}
  </div>
{/if}
