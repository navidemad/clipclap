<script lang="ts">
import { untrack } from 'svelte';
import { type Besoin, type Conn, etatCompte } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { saveSettings, settings } from '@/lib/settings.svelte';
import { estHiggsfield, type Site } from '@/lib/tabs';
import CleHiggsfield from './CleHiggsfield.svelte';
import CompteLigne from './CompteLigne.svelte';
import { lienIcone } from './ui';
import Notice from './ui/Notice.svelte';

// Les mêmes lignes à l’accueil et dans Comptes : un compte relié d’un côté l’est de l’autre.
let { principal = false, facultatifs = [] }: { principal?: boolean; facultatifs?: Besoin[] } = $props();
const outils = $derived(desktop.outils);
const cle = window.studio?.higgsfield;
const etat = (site: Site): Conn => (production.conn[site] === 'unknown' && preparation.pret(site) ? 'ok' : production.conn[site]);
const besoins = $derived(preparation.besoins.map(({ site }) => site));
const checking = $derived(besoins.some((s) => production.conn[s] === 'checking'));
const resume = $derived.by(() => {
  if (checking) return 'Vérification de tes comptes, sans lancer de génération…';
  const n = preparation.comptes.length;
  if (n) return `${n} compte${n > 1 ? 's' : ''} à relier`;
  return besoins.every((s) => etat(s) === 'ok') ? 'Comptes prêts' : 'Comptes reliés';
});
const bloque = $derived(desktop.prets ? undefined : 'Disponible une fois les outils IA installés');
const compte = (site: Site) => (site === 'gpt' ? 'codex' : estHiggsfield(site) ? undefined : site);
// Un seul bouton en dégradé : le premier compte qui attend un geste.
const suivant = $derived(
  principal ? besoins.find((s) => !preparation.pret(s) && etatCompte(s, etat(s), production.raisons[s]).geste) : undefined,
);

// Ouvrir l’écran suffit à vérifier. Une clé Higgsfield n’attend pas les outils IA. La liste en texte évite de recommencer
// à chaque pour cent de leur installation.
const verifiables = $derived(
  [...besoins, ...facultatifs.map(({ site }) => site)].filter((s) => estHiggsfield(s) || desktop.prets).join(' '),
);
$effect(() => {
  if (!desktop.disponible || !verifiables) return;
  const sites = verifiables.split(' ') as Site[];
  untrack(() => void production.verifierSeul(sites));
});

function verifier(site: Site) {
  const agent = compte(site);
  if (agent) desktop.relie(agent);
  void production.checkConnections(site);
}
function connecter(site: Site) {
  const agent = compte(site);
  if (agent) void desktop.connecter(agent);
}
function cleChangee(site: Site) {
  preparation.oublier('wan', 'magi');
  // Le prix demandé ici vérifie aussi que la clé ouvre le moteur choisi, sans rien générer.
  void production.checkConnections(site, true);
}
</script>

{#snippet grok()}
  <p>Si Grok ne peut pas conserver tes données, il ne peut pas créer la vidéo. Tu peux garder ce réglage et ajouter tes MP4 à la main.</p>
  <p class="mt-2">Dans la fenêtre de connexion de Grok, saisis /privacy pour vérifier le mode zéro rétention. Si tu le désactives, Grok pourra conserver les données envoyées.</p>
{/snippet}
{#snippet ligne({ site, role, usage }: Besoin, facultatif: boolean)}
  {#snippet higgsfield()}{#if cle}<CleHiggsfield service={cle} onchange={() => cleChangee(site)} />{/if}{/snippet}
  {#snippet sansClaude()}
    <button type="button" class="{lienIcone} w-fit text-sm text-link" onclick={() => { settings.writer = 'chatgpt'; void saveSettings('writers'); }}>Pas d’abonnement Claude ? Écrire avec ChatGPT</button>
  {/snippet}
  <CompteLigne {site} {role} {usage} {facultatif} etat={etat(site)} raison={production.raisons[site]} id="account-{compte(site) ?? site}"
    consigne={compte(site) && desktop.instructions[compte(site)!]} principal={site === suivant}
    bloque={estHiggsfield(site) ? undefined : bloque}
    note={site === 'claude' && !facultatif && !preparation.pret('claude') && etat('claude') !== 'checking' ? sansClaude : undefined}
    quota={production.quotas[site]}
    repli={estHiggsfield(site) && cle ? { id: 'tHiggsfield', titre: 'Clé Higgsfield', contenu: higgsfield }
      : site === 'grok' && !principal ? { id: 'tGrok', titre: 'Confidentialité de Grok', contenu: grok } : undefined}
    onconnecter={desktop.disponible ? () => connecter(site) : undefined} onverifier={desktop.disponible ? () => verifier(site) : undefined} />
{/snippet}

{#if !desktop.disponible}
  <p class="text-sm text-fg-muted">Pour te connecter, ouvre l’application de bureau ClipClap.</p>
{:else if outils?.etat === 'installation'}
  {const value = $derived(outils.progression)}
  <Notice tone="info" title="Installation des outils IA et de montage à {value} %">
    Garde ClipClap ouvert. Tu pourras connecter tes comptes à la fin de l’installation.
    {#snippet extra()}
      <progress class="w-full accent-info" aria-label="Installation des outils" {value} max="100">{value} %</progress>
    {/snippet}
  </Notice>
{:else if outils?.etat === 'erreur'}
  <p class="text-sm" role="status">Outils IA et de montage non installés. Vérifie ta connexion Internet. ClipClap réessaie tout seul.</p>
{:else if !desktop.prets}
  <p class="text-sm" role="status">Préparation des outils IA et de montage…</p>
{/if}
<ul class="grid gap-2" aria-label="Comptes nécessaires">
  {#each preparation.besoins as besoin (besoin.site)}{@render ligne(besoin, false)}{/each}
</ul>
{#if desktop.disponible}<p class="text-sm text-fg-muted" role="status">{resume}</p>{/if}
{#if facultatifs.length}
  <h3 class="mt-2 text-sm font-semibold text-fg-muted">Facultatif avec tes choix actuels</h3>
  <ul class="grid gap-2" aria-label="Comptes facultatifs">
    {#each facultatifs as besoin (besoin.site)}{@render ligne(besoin, true)}{/each}
  </ul>
{/if}
