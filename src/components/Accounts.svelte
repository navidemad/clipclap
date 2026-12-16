<script lang="ts">
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import type { Conn } from '@/lib/production.svelte';
import { usesWriter } from '@/lib/settings.svelte';
import type { Site } from '@/lib/tabs';

import { tooltip } from './tooltip';
import Button from './ui/Button.svelte';

let { conn, oncheck, onaccount }: { onaccount?: (site: Site) => void; conn: Record<Site, Conn>; oncheck: () => void } = $props();
const checking = $derived(Object.values(conn).includes('checking'));
const services = [
  ['claude', 'Claude Code'],
  ['gpt', 'Codex'],
  ['grok', 'Grok Build'],
] as const;
const active = $derived(services.filter(([site]) => site !== 'claude' || usesWriter('claude')));
const states: Record<Conn, [string, string, string]> = {
  unknown: ['Non vérifié', 'Le compte sera vérifié au lancement.', 'border border-fg-muted'],
  checking: ['Vérif…', 'Vérification en cours.', 'bg-info'],
  ok: ['Prêt', 'Connecté et prêt à recevoir ta demande.', 'bg-success'],
  bad: ['À reconnecter', 'Consulte Dépannage, puis vérifie à nouveau.', 'bg-danger'],
};
</script>

<section class="grid gap-2 rounded-card border border-border-subtle bg-card px-3 py-2.5" aria-label="Comptes">
  <div class="flex items-center justify-between">
    <h2 class="text-xs font-medium uppercase tracking-wider text-fg-subtle">Comptes</h2>
    <Button variant="ghost" size="sm" aria-label="Vérifier les comptes" title={checking ? 'Vérification en cours' : 'Vérifier les comptes'} disabled={checking} onclick={oncheck}>
      <RefreshCw size={16} class={checking ? 'animate-spin' : ''} aria-hidden="true" />
    </Button>
  </div>
  <div class="grid">
    {#each active as [site, name] (site)}
      {@const [label, detail, dot] = states[conn[site]]}
      <div use:tooltip={detail} data-tip-right>
        <Button variant="ghost" size="sm" align="start" fullWidth aria-label="{name} · {label} · Aide à la connexion" onclick={()=>onaccount ? onaccount(site) : oncheck()}>
          <span class="size-2 shrink-0 rounded-full {dot}"></span>{name}
          <span class="ml-auto text-fg-muted">{label}</span>
        </Button>
      </div>
    {/each}
  </div>
</section>
