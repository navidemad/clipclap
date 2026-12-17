<script lang="ts">
import { radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';

// L'en-tête du Radar : la fraîcheur du relevé et l'accès privé, que l'on change rarement.
const horodatage = (s: string) =>
  new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const data = $derived(radar.data);
// La collecte passe toutes les 4 h : au-delà de 5 h, le relevé a manqué un passage.
const ancien = $derived(!!data && Date.now() - Date.parse(data.date) > 5 * 3600000);
</script>

<div class="flex flex-wrap items-end gap-3">
  <div class="mr-auto grid gap-1" aria-live="polite">
    <h2 class="text-xl font-semibold">Radar TikTok</h2>
    {#if radar.attente && !data}
      <p class={hint}>Lecture du Radar…</p>
    {:else if data}
      <p class="{hint} tabular-nums">
        Relevé du {horodatage(data.date)}{ancien ? '' : ` · prochain vers ${heure(Date.parse(data.date) + 4 * 3600000)}`} · {data.rows.length} vidéos sur {Object.keys(data.profiles).length} chaînes
      </p>
    {:else}
      <p class={hint}>Repère les vidéos qui gagnent le plus de vues sur les chaînes que tu suis.</p>
    {/if}
  </div>
  {#if data || radar.erreur}<Button size="sm" variant="ghost" disabled={radar.attente} onclick={() => radar.oublier()}>Oublier l’accès</Button>{/if}
  <FileButton size="sm" accept=".radar" disabled={radar.attente} onpick={(f) => radar.lire(f)} variant={data ? 'secondary' : 'primary'}>{data ? 'Changer d’accès' : 'Ouvrir mon accès'}</FileButton>
  {#if data || radar.erreur}<Button size="sm" loading={radar.attente} onclick={() => radar.lire()}>Actualiser</Button>{/if}
</div>
{#if radar.erreur}<Notice tone="danger" title="Radar indisponible">{radar.erreur}</Notice>{/if}
{#if ancien}<Notice tone="warning" title="Relevé ancien">Les chiffres datent de plus de cinq heures. Actualise le Radar.</Notice>{/if}
{#if !data && !radar.attente && !radar.erreur}
  <p class={hint}>Ouvre ton fichier privé .radar une fois sur cet ordinateur. Garde-le confidentiel : il donne accès à tes relevés.</p>
{/if}
