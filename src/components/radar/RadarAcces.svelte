<script lang="ts">
import FileUp from '@lucide/svelte/icons/file-up';
import Trash2 from '@lucide/svelte/icons/trash-2';
import { PASSAGE, radar } from '@/lib/radarEtat.svelte';
import { hint } from '../ui';
import ActionMenu from '../ui/ActionMenu.svelte';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';

// L'en-tête du Radar : la fraîcheur du relevé et l'accès privé, que l'on change rarement.
const horodatage = (s: string) =>
  new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const data = $derived(radar.data);
const jeunes = $derived(radar.lignes.filter((l) => l.heures < 24).length);
// La collecte passe toutes les 4 h : au-delà de 5 h, le relevé a manqué un passage.
const ancien = $derived(!!data && Date.now() - Date.parse(data.date) > 5 * 3600000);
const item =
  'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-card-hover disabled:cursor-not-allowed disabled:text-disabled-fg';
let fichier = $state<HTMLInputElement>();
// Sans le fichier .radar, l'accès ne se retrouve pas : on prévient avant.
function oublier() {
  if (window.confirm('Oublier l’accès au Radar ? Il te faudra ton fichier .radar pour le rouvrir.')) void radar.oublier();
}
</script>

<div class="flex flex-wrap items-end gap-3">
  <div class="mr-auto grid gap-1" aria-live="polite">
    <h2 class="text-xl font-semibold">Radar TikTok</h2>
    {#if radar.attente && !data}
      <p class={hint}>Lecture du Radar…</p>
    {:else if data}
      <p class="{hint} tabular-nums">
        Relevé du {horodatage(data.date)}{ancien ? '' : ` · prochain vers ${heure(Date.parse(data.date) + PASSAGE)}`} · {data.rows.length} vidéos sur {Object.keys(data.profiles).length} chaînes, dont {jeunes} de moins de 24 h
      </p>
    {:else}
      <p class={hint}>Repère les vidéos qui gagnent le plus de vues sur les chaînes que tu suis.</p>
    {/if}
  </div>
  <!-- Un mauvais fichier laisse le bouton à sa place : c'est ce qu'il faut refaire. -->
  {#if !data}<FileButton size="sm" accept=".radar" disabled={radar.attente} onpick={(f) => radar.lire(f)} variant="primary">Ouvrir mon accès</FileButton>{/if}
  {#if data || radar.erreur}
    <Button size="sm" loading={radar.attente} onclick={() => radar.lire()}>Actualiser</Button>
    <input bind:this={fichier} hidden type="file" accept=".radar" onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void radar.lire(f); }} />
    <ActionMenu label="accès au Radar">
      {#if data}<button type="button" role="menuitem" tabindex="-1" class={item} disabled={radar.attente} title={radar.attente ? 'Attends la fin de la lecture du Radar.' : undefined} onclick={() => fichier?.click()}><FileUp size={16} aria-hidden="true" />Changer d’accès</button>{/if}
      <button type="button" role="menuitem" tabindex="-1" class="{item} text-danger" disabled={radar.attente} title={radar.attente ? 'Attends la fin de la lecture du Radar.' : undefined} onclick={oublier}><Trash2 size={16} aria-hidden="true" />Oublier l’accès</button>
    </ActionMenu>
  {/if}
</div>
{#if radar.erreur}<Notice tone="danger" title="Radar indisponible">{radar.erreur}</Notice>{/if}
{#if ancien}<Notice tone="warning" title="Relevé ancien">Les chiffres datent de plus de cinq heures. Actualise le Radar.</Notice>{/if}
{#if !data && !radar.attente && !radar.erreur}
  <p class={hint}>Ouvre ton fichier privé .radar une fois sur cet ordinateur. Garde-le confidentiel : il donne accès à tes relevés.</p>
{/if}
