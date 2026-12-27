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
let { projet }: { projet: string } = $props();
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
  <Button onclick={ouvrir}><Smartphone size={16} aria-hidden="true" />Envoyer vers mon téléphone</Button>
  <Dialog heading="Envoyer vers mon téléphone" width="compact" bind:element={dialog} aria-label="Envoyer vers mon téléphone" onclose={fermer}
    onclick={(e) => { if (e.target === dialog) dialog?.close(); }}>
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
        <p>Scanne ce code avec l’appareil photo de ton téléphone. Tu y trouveras le film, avec sa miniature et sa description si tu les as créées.</p>
        <svg viewBox="0 0 {qr.taille} {qr.taille}" class="mx-auto w-full max-w-72 rounded-control" shape-rendering="crispEdges" role="img" aria-label="QR code vers ton film">
          <rect width="100%" height="100%" class="fill-fg" />
          <path d={qr.trace} class="fill-app" />
        </svg>
        <p class="text-sm">Laisse cette fenêtre ouverte jusqu’à la fin du téléchargement. Le code marche pendant 15 minutes.</p>
        <p class={hint}>Rien ne s’ouvre ? Mets ton téléphone sur le même Wi-Fi que cet ordinateur et coupe son VPN.
          {os === 'windows' ? 'Si Windows demande d’autoriser ClipClap sur le réseau, accepte.' : 'Si ton Mac demande d’accepter les connexions vers ClipClap, accepte.'}</p>
      {:else}
        <p>Préparation du code…</p>
      {/if}
    </div>
  </Dialog>
{/if}
