<script lang="ts">
import FileUp from '@lucide/svelte/icons/file-up';
import Languages from '@lucide/svelte/icons/languages';
import RefreshCw from '@lucide/svelte/icons/refresh-cw';
import Trash2 from '@lucide/svelte/icons/trash-2';
import TrendingUp from '@lucide/svelte/icons/trending-up';
import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
import { PASSAGE, radar } from '@/lib/radarEtat.svelte';
import { card, hint } from '../ui';
import ActionMenu from '../ui/ActionMenu.svelte';
import Button from '../ui/Button.svelte';
import FileButton from '../ui/FileButton.svelte';
import Notice from '../ui/Notice.svelte';

// L'en-tête du Radar : la fraîcheur du relevé et l'accès privé, que l'on change rarement. Sans accès, il dit ce que l'on y gagne.
const horodatage = (s: string) =>
  new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const heure = (ms: number) => new Date(ms).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const data = $derived(radar.data);
const jeunes = $derived(radar.lignes.filter((l) => l.heures < 24).length);
// La collecte passe toutes les 4 h : au-delà de 5 h, le relevé a manqué un passage.
const ancien = $derived(!!data && Date.now() - Date.parse(data.date) > 5 * 3600000);
const item =
  'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-card-hover disabled:cursor-not-allowed disabled:text-disabled-fg';
// Une idée par ligne : la phrase ne se coupe pas au milieu d’un groupe de mots.
const promesses = [
  {
    Icone: TrendingUp,
    titre: 'Les vidéos qui décollent',
    lignes: ['Celles qui gagnent des vues plus vite que les autres', 'sur les chaînes suivies, relevées toutes les 4\u00a0heures.'],
  },
  {
    Icone: Languages,
    titre: 'Les idées qui marchent ailleurs',
    lignes: ['Une même histoire qui réussit dans plusieurs langues,', 'et les séries dont la suite est attendue.'],
  },
  {
    Icone: WandSparkles,
    titre: 'Ton prochain film en un clic',
    lignes: ['« Adapter » ouvre un projet avec la vidéo choisie,', 'sans recopier son lien.'],
  },
];
let fichier = $state<HTMLInputElement>();
// Sans le fichier .radar, l'accès ne se retrouve pas : on prévient avant.
function oublier() {
  if (window.confirm('Oublier l’accès au Radar ? Il te faudra ton fichier .radar pour le rouvrir.')) void radar.oublier();
}
</script>

{#snippet gerer()}
  <Button size="sm" loading={radar.attente} onclick={() => radar.lire()}>{#if !radar.attente}<RefreshCw size={16} aria-hidden="true" />{/if}Actualiser</Button>
  <input bind:this={fichier} hidden type="file" accept=".radar" onchange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void radar.lire(f); }} />
  <ActionMenu label="accès au Radar">
    {#if data}<button type="button" role="menuitem" tabindex="-1" class={item} disabled={radar.attente} title={radar.attente ? 'Attends la fin de la lecture du Radar.' : undefined} onclick={() => fichier?.click()}><FileUp size={16} aria-hidden="true" />Changer d’accès</button>{/if}
    <button type="button" role="menuitem" tabindex="-1" class="{item} text-danger" disabled={radar.attente} title={radar.attente ? 'Attends la fin de la lecture du Radar.' : undefined} onclick={oublier}><Trash2 size={16} aria-hidden="true" />Oublier l’accès</button>
  </ActionMenu>
{/snippet}

{#if data || (radar.attente && !radar.erreur)}
  <div class="flex flex-wrap items-end gap-3">
    <div class="mr-auto grid gap-1" aria-live="polite">
      <h2 class="text-xl font-semibold">Radar TikTok</h2>
      {#if data}
        <p class="{hint} tabular-nums">
          Relevé du {horodatage(data.date)}{ancien ? '' : ` · prochain vers ${heure(Date.parse(data.date) + PASSAGE)}`} · {data.rows.length} vidéos sur {Object.keys(data.profiles).length} chaînes, dont {jeunes} de moins de 24 h
        </p>
      {:else}
        <p class={hint}>Lecture du Radar…</p>
      {/if}
    </div>
    {#if data}{@render gerer()}{/if}
  </div>
  {#if radar.erreur}<Notice tone="danger" title="Radar indisponible">{radar.erreur}</Notice>{/if}
{:else}
  <section class="{card} grid gap-sections" aria-labelledby="tRadar">
    <div class="grid gap-2">
      <h2 id="tRadar" class="text-xl font-semibold">Trouve la prochaine vidéo à adapter</h2>
      <p class="text-fg-muted">Le Radar suit des chaînes TikTok et te montre ce qui marche en ce moment.</p>
    </div>
    <ul class="grid grid-cols-3 gap-cartes">
      {#each promesses as { Icone, titre, lignes } (titre)}
        <li class="flex items-start gap-3">
          <span class="grid size-10 shrink-0 place-items-center rounded-control bg-accent/12 text-link"><Icone size={20} aria-hidden="true" /></span>
          <div>
            <h3 class="font-semibold">{titre}</h3>
            <p class="text-sm text-fg-muted">{#each lignes as ligne (ligne)}<span class="block">{ligne} </span>{/each}</p>
          </div>
        </li>
      {/each}
    </ul>
    <div class="grid gap-3 border-t border-border-subtle pt-5">
      <p class="text-sm">
        <span class="block font-semibold">Pour l’ouvrir, il te faut un fichier .radar. </span>
        <span class="block">Demande-le à quelqu’un qui utilise déjà le Radar, puis importe-le une seule fois sur cet ordinateur.</span>
      </p>
      {#if radar.erreur}<Notice tone="danger" title="Radar indisponible">{radar.erreur}</Notice>{/if}
      <!-- Un mauvais fichier laisse le bouton à sa place : c'est ce qu'il faut refaire. -->
      <div class="flex items-center gap-3">
        <FileButton accept=".radar" onpick={(f) => radar.lire(f)} variant="primary"><FileUp size={18} aria-hidden="true" />Importer mon fichier .radar</FileButton>
        {#if radar.erreur}{@render gerer()}{/if}
      </div>
      <p class={hint}>Ne publie jamais ce fichier : il donne accès aux relevés.</p>
    </div>
  </section>
{/if}
{#if ancien}<Notice tone="warning" title="Relevé ancien">Les chiffres datent de plus de cinq heures. Actualise le Radar.</Notice>{/if}
