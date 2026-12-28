<script lang="ts">
import Smartphone from '@lucide/svelte/icons/smartphone';
import X from '@lucide/svelte/icons/x';
import { onDestroy, tick } from 'svelte';
import { horloge } from '@/lib/frise';
import { os } from '@/lib/platform';
import type { LienTelephone } from '@/lib/platform/telephone';
import { traceQr } from '@/lib/qr';
import { card, hint } from '../ui';
import Button from '../ui/Button.svelte';
import Notice from '../ui/Notice.svelte';

// Le lien n’existe que tant que ce bloc est à l’écran : quitter l’onglet ou le film coupe l’accès au MP4.
// `avant` finit d’enregistrer le texte et rend son refus : sans lui, un clic juste après la saisie enverrait l’ancien texte.
// `contenu` change avec le texte, la musique ou la miniature : le téléphone garde ce qui était prêt quand le code est apparu.
// `description` : faux quand le texte à coller manque. On le dit avant de créer le code, sans empêcher l’envoi.
let {
  projet,
  avant,
  contenu = '',
  description = true,
}: { projet: string; avant?: () => Promise<string>; contenu?: string; description?: boolean } = $props();
const telephone = window.studio?.telephone;
let titre = $state<HTMLElement>();
let lien = $state<LienTelephone>();
let envoye = $state('');
let attente = $state(false);
let erreur = $state('');
let expire = $state(false);
let reste = $state(0);
// Une réponse tardive ne compte que si sa demande est encore la dernière. 0 : aucun accès demandé.
let demande = 0;
let numero = 0;
const qr = $derived(lien && traceQr(lien.adresse));
// Ce que la coquille envoie vraiment, pas ce que l’écran affiche à côté.
const recus = $derived.by(() => {
  const noms = [
    'Le film',
    ...(lien?.musique ? ['le nom de la musique'] : []),
    ...(lien?.miniature ? ['la miniature'] : []),
    ...(lien?.texte ? ['la description'] : []),
  ];
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
  return `${liste} ${noms.length > 1 ? 't’attendent' : 't’attend'} sur le téléphone.`;
});
// L’heure de fin fait foi : après une veille de l’ordinateur, le code disparaît dès le premier battement.
$effect(() => {
  const fin = lien?.expire;
  if (!fin) return;
  const battre = () => {
    reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
    if (reste) return;
    fermer();
    expire = true;
  };
  battre();
  const timer = setInterval(battre, 1000);
  return () => clearInterval(timer);
});

function oublier() {
  lien = undefined;
  attente = false;
  erreur = '';
  expire = false;
}
async function creer() {
  if (!telephone) return;
  oublier();
  numero += 1;
  demande = numero;
  const mienne = demande;
  attente = true;
  const refus = await avant?.();
  if (mienne !== demande) return;
  const depart = contenu;
  const recu = refus
    ? { erreur: refus }
    : await telephone.ouvrir(projet).catch(() => ({ erreur: 'Envoi impossible. Relance ClipClap, puis réessaie.' }));
  if (mienne !== demande) return;
  attente = false;
  if ('erreur' in recu) {
    erreur = recu.erreur;
    return;
  }
  envoye = depart;
  lien = recu;
  // Le bouton cliqué laisse sa place au code : le clavier et le lecteur d’écran continuent ici.
  await tick();
  titre?.focus({ preventScroll: true });
}
function fermer() {
  if (!demande) return;
  demande = 0;
  oublier();
  void telephone?.fermer().catch(() => {});
}
onDestroy(fermer);
</script>

{#if telephone}
  <section aria-labelledby="tTelephone" class="{card} grid gap-bloc">
    <!-- Dans un seul bloc : la région d’annonces, vide avant le clic, ne laisse pas de trou. -->
    <div>
      <h3 id="tTelephone" bind:this={titre} tabindex="-1" class="text-lg font-semibold">Publie depuis ton téléphone</h3>
      <div class="text-sm" aria-live="polite">
        {#if qr}<p class="pt-3">Scanne ce code avec l’appareil photo de ton téléphone. {recus}</p>
        {:else if attente}<p class="pt-3">Préparation du code…</p>{/if}
      </div>
    </div>
    {#if qr}
      <div class="grid justify-items-center gap-2">
        <svg viewBox="0 0 {qr.taille} {qr.taille}" class="w-72 rounded-control" shape-rendering="crispEdges" role="img" aria-label="QR code vers ton film">
          <rect width="100%" height="100%" class="fill-fg" />
          <path d={qr.trace} class="fill-app" />
        </svg>
        <!-- Hors des annonces : un lecteur d’écran ne lit pas chaque seconde. -->
        <p role="timer" aria-live="off" class="text-sm">Ce code marche encore <b class="text-base tabular-nums">{horloge(reste)}</b></p>
        <Button size="sm" onclick={fermer}><X size={16} aria-hidden="true" />Arrêter l’envoi</Button>
      </div>
      {#if contenu !== envoye}
        <Notice tone="warning">Tu as changé le texte, la musique ou la miniature depuis ce code. Le téléphone a encore l’ancienne version.
          {#snippet extra()}<Button size="sm" class="justify-self-start" onclick={creer}><Smartphone size={16} aria-hidden="true" />Créer un nouveau code</Button>{/snippet}
        </Notice>
      {:else if !lien?.texte}
        <Notice tone="warning">Ce film n’a pas encore de description. Écris-la, puis crée un nouveau code pour la copier depuis ton téléphone.</Notice>
      {/if}
      <p class={hint}>Reste sur cet écran jusqu’à la fin du téléchargement. Rien ne s’ouvre ? Mets ton téléphone sur le même Wi-Fi que cet ordinateur et coupe son VPN.
        {os === 'windows' ? 'Si Windows demande d’autoriser ClipClap sur le réseau, accepte.' : 'Si ton Mac demande d’accepter les connexions vers ClipClap, accepte.'}</p>
    {:else}
      {#if erreur}<Notice tone="danger">{erreur}</Notice>
      {:else if expire}<Notice tone="warning" title="Ce code a expiré">Le film n’est plus accessible depuis le téléphone.</Notice>
      {:else if !attente}
        <ol class="grid list-decimal gap-2 pl-5 text-sm marker:font-semibold marker:text-link">
          <li>Clique : un QR code s’affiche ici, valable 30 minutes.</li>
          <li>Scanne-le. Ton téléphone ouvre une page avec le film, sa miniature, la musique choisie et la description.</li>
          <li>Enregistre la vidéo, puis ouvre-la dans TikTok et ajoute la musique.</li>
          <li>Avant de publier, active « Contenu généré par l’IA » dans « Plus d’options ». TikTok indique que ce réglage ne réduit pas la diffusion.</li>
        </ol>
      {/if}
      {#if !description}<Notice tone="warning">Pas encore de description : ton téléphone n’aura pas de texte à copier. Écris-la à gauche, ou envoie le film sans elle.</Notice>{/if}
      <Button id="nextStep" variant="primary" onclick={creer}><Smartphone size={16} aria-hidden="true" />{erreur ? 'Réessayer' : expire ? 'Créer un nouveau code' : 'Envoyer vers mon téléphone'}</Button>
      <p class={hint}>Ton téléphone doit être sur le même Wi-Fi que cet ordinateur. Rien ne passe par Internet.</p>
    {/if}
  </section>
{/if}
