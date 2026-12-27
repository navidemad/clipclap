<script lang="ts">
import Smartphone from '@lucide/svelte/icons/smartphone';
import { onDestroy } from 'svelte';
import { os } from '@/lib/platform';
import type { LienTelephone } from '@/lib/platform/telephone';
import { traceQr } from '@/lib/qr';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Notice from '../ui/Notice.svelte';

// Le lien n’existe que tant que ce dialogue est ouvert : le fermer coupe l’accès au film.
// `avant` finit d’enregistrer le texte et rend son refus : sans lui, un clic juste après la saisie enverrait l’ancien texte.
// `principal` : le film est prêt, l’envoyer est la suite.
let { projet, avant, principal = false }: { projet: string; avant?: () => Promise<string>; principal?: boolean } = $props();
const telephone = window.studio?.telephone;
let dialog = $state<HTMLDialogElement>();
let lien = $state<LienTelephone>();
let erreur = $state('');
let expire = $state(false);
let minuterie: ReturnType<typeof setTimeout> | undefined;
// Une réponse tardive ne compte que si sa demande est encore la dernière. 0 : dialogue fermé.
let demande = 0;
let numero = 0;
const qr = $derived(lien && traceQr(lien.adresse));
// Ce que la coquille envoie vraiment, pas ce que l’écran affiche derrière.
const contenu = $derived.by(() => {
  const noms = [
    'Le film',
    ...(lien?.musique ? ['le nom de la musique'] : []),
    ...(lien?.miniature ? ['la miniature'] : []),
    ...(lien?.texte ? ['la description'] : []),
  ];
  const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0];
  return `${liste} ${noms.length > 1 ? 't’attendent' : 't’attend'} sur le téléphone.`;
});

function oublier() {
  clearTimeout(minuterie);
  lien = undefined;
  erreur = '';
  expire = false;
}
async function creer() {
  if (!telephone) return;
  oublier();
  numero += 1;
  demande = numero;
  const mienne = demande;
  const refus = await avant?.();
  if (mienne !== demande) return;
  if (refus) {
    erreur = refus;
    return;
  }
  const recu = await telephone.ouvrir(projet).catch(() => ({ erreur: 'Envoi impossible. Relance ClipClap, puis réessaie.' }));
  if (mienne !== demande) return;
  if ('erreur' in recu) {
    erreur = recu.erreur;
    return;
  }
  lien = recu;
  minuterie = setTimeout(() => {
    lien = undefined;
    expire = true;
  }, recu.expire - Date.now());
}
function ouvrir() {
  dialog?.showModal();
  void creer();
}
function fermer() {
  if (!demande) return;
  demande = 0;
  oublier();
  void telephone?.fermer().catch(() => {});
}
// Le dialogue n’existe déjà plus ici : ne pas lire son état.
onDestroy(fermer);
</script>

{#if telephone}
  <Button id={principal ? 'nextStep' : undefined} variant={principal ? 'primary' : 'secondary'} onclick={ouvrir}><Smartphone size={16} aria-hidden="true" />Envoyer vers mon téléphone</Button>
  <Dialog heading="Envoyer vers mon téléphone" width="short" bind:element={dialog} aria-label="Envoyer vers mon téléphone" onclose={fermer}>
    <div class="grid gap-bloc" aria-live="polite">
      {#if erreur}
        <Notice tone="danger">{erreur}
          {#snippet aside()}<Button size="sm" onclick={creer}>Réessayer</Button>{/snippet}
        </Notice>
      {:else if expire}
        <Notice tone="warning" title="Ce code a expiré">
          <p>Le film n’est plus accessible depuis le téléphone.</p>
          {#snippet aside()}<Button size="sm" onclick={creer}>Créer un nouveau code</Button>{/snippet}
        </Notice>
      {:else if qr}
        <p>Scanne ce code avec l’appareil photo de ton téléphone. {contenu}</p>
        {#if !lien?.texte}
          <Notice tone="warning">Ce film n’a pas encore de description. Ferme cette fenêtre et écris-la avant de scanner, pour la copier depuis ton téléphone.</Notice>
        {/if}
        <div class="flex items-center gap-cartes">
          <svg viewBox="0 0 {qr.taille} {qr.taille}" class="{lien?.musique ? 'w-60' : 'mx-auto w-72'} shrink-0 rounded-control" shape-rendering="crispEdges" role="img" aria-label="QR code vers ton film">
            <rect width="100%" height="100%" class="fill-fg" />
            <path d={qr.trace} class="fill-app" />
          </svg>
          {#if lien?.musique}
            <div class="grid min-w-0 gap-1 text-sm wrap-anywhere">
              <p class={hint}>Musique à ajouter dans TikTok</p>
              <p><a class="text-link text-base font-semibold underline" target="_blank" rel="noopener noreferrer" href={lien.musique.lien}>{lien.musique.titre}</a></p>
              <p class={hint}>Vérifie qu’elle est disponible pour ton compte, puis garde-la très basse sous les voix.</p>
            </div>
          {/if}
        </div>
        <p class="text-sm">Laisse cette fenêtre ouverte jusqu’à la fin du téléchargement. Le code marche pendant 15 minutes.</p>
        <p class={hint}>Rien ne s’ouvre ? Mets ton téléphone sur le même Wi-Fi que cet ordinateur et coupe son VPN.
          {os === 'windows' ? 'Si Windows demande d’autoriser ClipClap sur le réseau, accepte.' : 'Si ton Mac demande d’accepter les connexions vers ClipClap, accepte.'}</p>
      {:else}
        <p>Préparation du code…</p>
      {/if}
    </div>
  </Dialog>
{/if}
