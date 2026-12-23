<script lang="ts">
import type { Besoin } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { type Conn, production } from '@/lib/production.svelte';
import { cleHiggsfield } from '@/lib/remedy';
import { saveSettings, settings } from '@/lib/settings.svelte';
import { estHiggsfield, type Site } from '@/lib/tabs';
import CompteLigne from './CompteLigne.svelte';
import Button from './ui/Button.svelte';
import Notice from './ui/Notice.svelte';

// Les mêmes lignes à l’accueil et dans Réglages : un compte relié d’un côté l’est de l’autre.
let { principal = false, facultatifs = [], onfini }: { principal?: boolean; facultatifs?: Besoin[]; onfini?: () => void } = $props();
const checking = $derived(Object.values(production.conn).includes('checking'));
const outils = $derived(desktop.outils);
const etat = (site: Site): Conn => (production.conn[site] === 'unknown' && preparation.pret(site) ? 'ok' : production.conn[site]);
const resume = $derived.by(() => {
  const n = preparation.comptes.length;
  if (!n) return 'Comptes prêts';
  // Avant tout essai, dire ce que fait le bouton. Ensuite, dire ce qui manque.
  if (!preparation.besoins.some(({ site }) => etat(site) === 'bad')) return 'Une fois connectés, vérifie-les : aucune génération ne part.';
  return `${n} compte${n > 1 ? 's' : ''} à relier`;
});
const bloque = $derived(!desktop.prets ? 'Disponible une fois les outils IA installés' : checking ? 'Vérification en cours' : undefined);
const compte = (site: Site) => (site === 'gpt' ? 'codex' : estHiggsfield(site) ? undefined : site);

function message(site: Site) {
  const agent = compte(site);
  if (production.conn[site] === 'checking') return '';
  if (agent && desktop.instructions[agent]) return desktop.instructions[agent];
  if (production.conn[site] !== 'bad') return '';
  return agent ? 'Connecte ce compte, puis vérifie-le à nouveau.' : 'Clé absente ou refusée. Ajoute-la, puis vérifie-la ici.';
}
async function verifier(site?: Site) {
  for (const s of site ? [site] : preparation.besoins.map((b) => b.site)) {
    const agent = compte(s);
    if (agent) delete desktop.instructions[agent];
  }
  await production.checkConnections(site);
  onfini?.();
}
function connecter(site: Site) {
  const agent = compte(site);
  if (agent) void desktop.connecter(agent);
  else void cleHiggsfield();
}
</script>

{#snippet ligne({ site, role, usage }: Besoin, facultatif: boolean)}
  <CompteLigne {site} {role} {usage} {facultatif} etat={etat(site)} message={message(site)} id="account-{compte(site) ?? site}"
    bloque={estHiggsfield(site) ? (checking ? 'Vérification en cours' : undefined) : bloque}
    onconnecter={desktop.disponible ? () => connecter(site) : undefined} onverifier={desktop.disponible ? () => verifier(site) : undefined} />
{/snippet}

{#if !desktop.disponible}
  <p class="text-sm text-fg-muted">Pour te connecter, ouvre l’application de bureau ClipClap.</p>
{:else if outils?.etat === 'installation'}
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
<ul class="grid gap-2" aria-label="Comptes nécessaires">
  {#each preparation.besoins as besoin (besoin.site)}{@render ligne(besoin, false)}{/each}
</ul>
{#if desktop.disponible}
  <div class="flex items-center gap-4">
    <Button variant={principal ? 'primary' : 'secondary'} size={principal ? 'md' : 'sm'} disabled={!!bloque} title={bloque} onclick={() => verifier()}>Vérifier les comptes</Button>
    <p class="text-sm text-fg-muted" role="status">{checking ? 'Vérification…' : resume}</p>
    {#if settings.writer !== 'chatgpt' && preparation.comptes.some(({ site }) => site === 'claude')}
      <Button class="ml-auto" variant="ghost" size="sm" onclick={() => { settings.writer = 'chatgpt'; void saveSettings('writers'); onfini?.(); }}>Pas d’abonnement Claude ? Écrire avec ChatGPT</Button>
    {/if}
  </div>
{/if}
{#if facultatifs.length}
  <h3 class="mt-2 text-sm font-semibold text-fg-muted">Facultatif avec tes choix actuels</h3>
  <ul class="grid gap-2" aria-label="Comptes facultatifs">
    {#each facultatifs as besoin (besoin.site)}{@render ligne(besoin, true)}{/each}
  </ul>
{/if}
