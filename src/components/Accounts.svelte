<script lang="ts">
import CircleCheck from '@lucide/svelte/icons/circle-check';
import CircleDashed from '@lucide/svelte/icons/circle-dashed';
import CircleX from '@lucide/svelte/icons/circle-x';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import { accountsSummary } from '@/lib/accounts';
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
const summary = $derived(accountsSummary(active.map(([site]) => conn[site])));
const Icon = $derived({ ok: CircleCheck, bad: CircleX, checking: RefreshCw, unknown: CircleDashed }[summary.tone]);
const color = $derived({ ok: 'text-success', bad: 'text-danger', checking: 'text-info', unknown: 'text-fg-muted' }[summary.tone]);
const panelId = $props.id();
let panel: HTMLElement;

// Le détail s'ouvre au-dessus du pied de barre, aligné sur son bord gauche.
function place(button: HTMLButtonElement) {
  const box = button.getBoundingClientRect();
  panel.style.left = `${box.left}px`;
  panel.style.bottom = `${window.innerHeight - box.top + 6}px`;
}
</script>

<section class="min-w-0 flex-1" aria-label="Comptes">
  <Button variant="ghost" size="sm" align="start" fullWidth aria-label="Comptes · {summary.tone === 'unknown' ? 'Non vérifiés' : summary.label}" popovertarget={panelId} onclick={(e) => place(e.currentTarget)}>
    <Icon size={16} class="shrink-0 {color} {summary.tone === 'checking' ? 'animate-spin' : ''}" aria-hidden="true" />{summary.label}
  </Button>
  <div bind:this={panel} id={panelId} popover="auto" class="floating-menu origin-bottom-left fixed inset-auto m-0 w-58 rounded-card border border-border-strong bg-raised px-3 py-2.5 text-fg shadow-lg">
    <div class="grid gap-2">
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
            <Button variant="ghost" size="sm" align="start" fullWidth aria-label="{name} · {label} · Aide à la connexion" onclick={() => { panel.hidePopover(); if (onaccount) onaccount(site); else oncheck(); }}>
              <span class="size-2 shrink-0 rounded-full {dot}"></span>{name}
              <span class="ml-auto text-fg-muted">{label}</span>
            </Button>
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>
