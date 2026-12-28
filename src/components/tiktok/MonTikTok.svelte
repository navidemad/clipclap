<script lang="ts">
import KeyRound from '@lucide/svelte/icons/key-round';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { onMount } from 'svelte';
import { SEUILS, vuesRestantes } from '@/lib/compteTikTok';
import { compteTikTok } from '@/lib/compteTikTokEtat.svelte';
import { reportIssue } from '@/lib/feedback.svelte';
import { nombre } from '@/lib/radar';
import { videosTikTok } from '@/lib/videosTikTok.svelte';
import { card, hint } from '../ui';
import ActionMenu from '../ui/ActionMenu.svelte';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';
import ConnexionTikTok from './ConnexionTikTok.svelte';
import Seuil from './Seuil.svelte';
import VideosTikTok from './VideosTikTok.svelte';

// Où en est le compte du créateur. Tout vient de ses relevés : une mesure absente se dit, elle ne se devine pas.
onMount(() => {
  void compteTikTok.ouvrir();
  videosTikTok.charger().catch(() => reportIssue('Films confirmés non lus. Rouvre cette page pour réessayer.'));
});
let changer = $state(false);
const etat = $derived(compteTikTok.etat);
const releve = $derived(etat?.releve);
const bilan = $derived(etat?.bilan);
const taux = $derived(bilan?.taux);
const restantes = $derived(releve && taux ? vuesRestantes(releve.abonnes, taux.valeur) : null);
const attente = $derived(compteTikTok.occupe === 'connexion');
const occupe = $derived(compteTikTok.occupe ? 'Attends la fin de l’opération en cours.' : undefined);
const horodatage = (ms: number) =>
  new Date(ms).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const item =
  'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-card-hover disabled:cursor-not-allowed disabled:text-disabled-fg';
async function oublier() {
  if (
    !window.confirm(
      'Déconnecter ton compte TikTok ? ClipClap efface ta clé et tous tes relevés de cet ordinateur. Le calcul des vues sur 30 jours repartira de zéro.',
    )
  )
    return;
  if (await compteTikTok.oublier())
    await videosTikTok.oublier().catch(() => reportIssue('Films confirmés non effacés. Vérifie l’espace libre et réessaie.'));
}
</script>

{#if !window.studio?.compteTikTok}
  <p>Pour suivre ton compte TikTok, ouvre l’application de bureau ClipClap.</p>
<!-- Une nouvelle clé attend l’accord dans le navigateur : revenir d’une autre page doit retrouver cette attente. -->
{:else if etat && (changer || (attente && etat.connecte) || !(etat.cle || releve))}
  <ConnexionTikTok onfini={() => (changer = false)} onretour={changer ? () => (changer = false) : undefined} />
{:else if etat}
  <div class="flex flex-wrap items-end gap-3">
    <div class="mr-auto grid gap-1" aria-live="polite">
      <h2 class="text-xl font-semibold [overflow-wrap:anywhere]">{releve?.nom || 'Mon TikTok'}</h2>
      <p class="{hint} tabular-nums">{compteTikTok.occupe === 'releve' ? 'Lecture de ton compte…' : releve ? `Relevé du ${horodatage(releve.le)}` : 'Aucun relevé pour l’instant'}</p>
    </div>
    {#if etat.connecte}<Button size="sm" loading={compteTikTok.occupe === 'releve'} disabled={!!compteTikTok.occupe} onclick={() => compteTikTok.relever()}>Actualiser</Button>{/if}
    <ActionMenu label="compte TikTok">
      <button type="button" role="menuitem" tabindex="-1" class={item} disabled={!!compteTikTok.occupe} title={occupe} onclick={() => { compteTikTok.erreur = ''; changer = true; }}><KeyRound size={16} aria-hidden="true" />Changer de clé</button>
      <button type="button" role="menuitem" tabindex="-1" class="{item} text-danger" disabled={!!compteTikTok.occupe} title={occupe} onclick={oublier}><Trash2 size={16} aria-hidden="true" />Déconnecter mon compte</button>
    </ActionMenu>
  </div>
  {#if !etat.connecte}
    <Notice tone="warning" title="Compte à reconnecter">
      {attente ? 'Accepte l’accès sur la page de TikTok, dans ton navigateur. ClipClap attend ta réponse.' : compteTikTok.erreur || 'TikTok ne donne plus accès à ton compte. Tes relevés sont gardés.'}
      {#snippet aside()}
        <div class="flex items-center gap-2">
          {#if attente}<Button variant="ghost" onclick={() => compteTikTok.annuler()}>Annuler</Button>{/if}
          <Button variant="primary" loading={attente} disabled={!!compteTikTok.occupe} onclick={() => compteTikTok.connecter()}>Reconnecter mon compte</Button>
        </div>
      {/snippet}
    </Notice>
  {:else if compteTikTok.erreur}
    <Notice tone="danger" title="Relevé impossible">{compteTikTok.erreur}</Notice>
  {/if}
  {#if releve && bilan}
    <div class="grid grid-cols-3 gap-cartes">
      <Seuil titre="Abonnés" valeur={releve.abonnes} seuil={SEUILS.abonnes} />
      <Seuil titre="Vues sur 30 jours" valeur={bilan.vues30.vues} seuil={SEUILS.vues30} minimum={!bilan.vues30.complet}>
        {bilan.vues30.complet
          ? 'Calculé à partir de tes vidéos publiques. Le total de TikTok peut différer un peu.'
          : 'TikTok ne donne que le total de chaque vidéo. Le compte sera complet après 30 jours de relevés : ouvre ClipClap régulièrement.'}
      </Seuil>
      <section class="{card} grid content-start gap-bloc" aria-label="Abonnés gagnés pour 1 000 vues">
        <h3 class="flex min-h-6 items-center font-semibold">Abonnés gagnés pour 1&nbsp;000&nbsp;vues</h3>
        {#if taux}
          <p class="text-2xl font-semibold tabular-nums">{taux.valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</p>
          {#if restantes}<p class="text-sm tabular-nums">À ce rythme, il te faut encore environ {nombre(restantes)} vues pour {nombre(SEUILS.abonnes)} abonnés.</p>{/if}
          <p class={hint}>Mesuré depuis le {new Date(taux.depuis).toLocaleDateString('fr-FR')}, sur tout le compte.</p>
        {:else}
          <p class="text-2xl font-semibold">Pas encore mesuré</p>
          <p class={hint}>ClipClap compare deux relevés. Il lui faut au moins un jour d’écart et 1 000 nouvelles vues.</p>
        {/if}
      </section>
    </div>
    <p class="{hint} max-w-[70ch]">
      Ces deux seuils ouvrent la demande d’entrée au Programme de récompenses pour les créateurs. Il a d’autres conditions, et seules les vidéos d’au moins une minute y sont payées.
      <a class="text-link underline" href="https://support.tiktok.com/en/business-and-creator/creator-rewards-program/creator-rewards-program" target="_blank" rel="noopener noreferrer">Lire les conditions de TikTok</a>
    </p>
    <VideosTikTok videos={releve.videos} />
    {#if releve.partiel}<p class={hint}>ClipClap lit tes 1 000 vidéos les plus récentes. Les autres ne sont pas comptées.</p>{/if}
  {/if}
{:else if compteTikTok.erreur}
  <Notice tone="danger" title="Suivi indisponible">{compteTikTok.erreur}{#snippet aside()}<Button size="sm" onclick={() => compteTikTok.ouvrir()}>Réessayer</Button>{/snippet}</Notice>
{/if}
<p class="text-sm empty:hidden" role="status">{compteTikTok.message}</p>
