<script lang="ts">
import { untrack } from 'svelte';
import { type Conn, compteDe, type Etape, etapesDuFilm, etatCompte, servicesInutiles } from '@/lib/accounts';
import { desktop } from '@/lib/bureau.svelte';
import { cause } from '@/lib/platform/electron';
import { preparation } from '@/lib/preparation.svelte';
import { production } from '@/lib/production.svelte';
import { connecterCompte } from '@/lib/remedy';
import { type MoteurVideo, moteursVideo, saveSettings, settings, storyWriter, writerSite, writers } from '@/lib/settings.svelte';
import { estHiggsfield, estPayant, type Site } from '@/lib/tabs';
import CarteService from './CarteService.svelte';
import CleHiggsfield from './CleHiggsfield.svelte';
import ConfidentialiteGrok from './ConfidentialiteGrok.svelte';
import Notice from './ui/Notice.svelte';

// Les mêmes cartes avant le premier film et dans Comptes : un compte relié d’un côté l’est de l’autre.
let { principal = false, inutiles = false }: { principal?: boolean; inutiles?: boolean } = $props();
// Un réglage déplié n’étire pas les cartes voisines : leur bouton partirait loin de leur texte.
const cartes = 'grid grid-cols-3 gap-cartes has-[details[open]]:items-start';
const outils = $derived(desktop.outils);
const cle = window.studio?.higgsfield;
const etat = (site: Site): Conn => (production.conn[site] === 'unknown' && preparation.pret(site) ? 'ok' : production.conn[site]);
const etapes = $derived(etapesDuFilm(storyWriter(), settings.moteurVideo));
const besoins = $derived(preparation.besoins.map(({ site }) => site));
const autres = $derived(inutiles ? servicesInutiles(storyWriter(), settings.moteurVideo) : []);
const checking = $derived(besoins.some((s) => production.conn[s] === 'checking'));
const resume = $derived.by(() => {
  if (checking) return 'Vérification de tes comptes, sans lancer de génération…';
  const n = preparation.comptes.length;
  if (n) return `${n} compte${n > 1 ? 's' : ''} à relier`;
  return besoins.every((s) => etat(s) === 'ok') ? 'Comptes prêts' : 'Comptes reliés';
});
const bloque = $derived(desktop.prets ? undefined : 'Disponible une fois les outils IA installés');
const consigne = (site: Site) => {
  const compte = compteDe(site);
  return compte && desktop.instructions[compte];
};
// Un seul bouton en dégradé : le premier compte qui attend un geste.
const suivant = $derived(
  principal ? besoins.find((s) => !preparation.pret(s) && etatCompte(s, etat(s), production.raisons[s]).geste) : undefined,
);

// Ouvrir l’écran suffit à vérifier. Une clé Higgsfield et le compte Dreamina n’attendent pas les outils IA. La liste en texte évite de recommencer
// à chaque pour cent de leur installation.
const verifiables = $derived([...besoins, ...autres.map(({ site }) => site)].filter((s) => estPayant(s) || desktop.prets).join(' '));
$effect(() => {
  if (!desktop.disponible || !verifiables) return;
  const sites = verifiables.split(' ') as Site[];
  untrack(() => void production.verifierSeul(sites));
});

const choix: Record<Etape['cle'], readonly Site[]> = {
  ecrire: writers.map(writerSite),
  dessiner: ['gpt'],
  animer: moteursVideo,
};
function choisir(etape: Etape['cle'], site: Site) {
  if (etape === 'ecrire') {
    settings.writer = site === 'claude' ? 'claude' : 'chatgpt';
    void saveSettings('writers');
  } else if (etape === 'animer') {
    settings.moteurVideo = site as MoteurVideo;
    void saveSettings('run');
  }
}
function verifier(site: Site) {
  const compte = compteDe(site);
  if (compte) desktop.relie(compte);
  void production.checkConnections(site);
}
async function deconnecterDreamina() {
  try {
    await window.studio?.dreamina?.oublier();
    preparation.oublier('seedance');
    await production.checkConnections('seedance', true);
  } catch (e) {
    desktop.instructions.seedance = cause(e).message;
    production.report(e);
  }
}
function cleChangee(site: Site) {
  preparation.oublier('wan');
  // Le prix demandé ici vérifie aussi que la clé ouvre le moteur choisi, sans rien générer.
  void production.checkConnections(site, true);
}
</script>

{#snippet grok()}<ConfidentialiteGrok pret={['ok', 'limite'].includes(etat('grok'))} />{/snippet}
{#snippet carte(site: Site, usage: string, etape?: Etape)}
  {#snippet higgsfield()}{#if cle}<CleHiggsfield service={cle} onchange={() => cleChangee(site)} />{/if}{/snippet}
  {const partage = $derived(etape?.cle === 'dessiner' && etapes[0].site === site)}
  <CarteService {etape} {site} {usage} {partage} etat={etat(site)} raison={production.raisons[site]} id={partage ? undefined : `account-${compteDe(site) ?? site}`}
    consigne={consigne(site)} principal={site === suivant}
    choix={etape && choix[etape.cle]} onchoisir={(s) => etape && choisir(etape.cle, s)}
    bloque={estPayant(site) ? undefined : bloque} quota={production.quotas[site]} credits={site === 'seedance' ? production.creditsDreamina : undefined}
    ondeconnecter={site === 'seedance' ? deconnecterDreamina : undefined}
    deplie={!!etape && site === 'grok' && etat(site) === 'bad' && production.raisons.grok?.code === 'confidentialite'}
    repli={estHiggsfield(site) && cle ? { id: 'tHiggsfield', titre: 'Clé Higgsfield', contenu: higgsfield }
      : site === 'grok' ? { id: 'tGrok', titre: 'Confidentialité de Grok', contenu: grok } : undefined}
    onconnecter={desktop.disponible ? () => void connecterCompte(site) : undefined} onverifier={desktop.disponible ? () => verifier(site) : undefined} />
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
<ul class={cartes} aria-label="Comptes nécessaires">
  {#each etapes as etape (etape.cle)}{@render carte(etape.site, etape.usage, etape)}{/each}
</ul>
{#if desktop.disponible}<p class="text-sm text-fg-muted" role="status">{resume}</p>{/if}
{#if autres.length}
  <h3 class="mt-2 text-lg font-semibold">Pas nécessaire avec tes choix</h3>
  <ul class={cartes} aria-label="Comptes pas nécessaires">
    {#each autres as { site, usage } (site)}{@render carte(site, usage)}{/each}
  </ul>
{/if}
