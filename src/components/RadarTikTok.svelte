<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import RadarIcon from '@lucide/svelte/icons/radar';
import { classement, nombre, progression, type Radar } from '@/lib/radar';
import { field, fieldInline, hint, segment, segmentGroup } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import FileButton from './ui/FileButton.svelte';
import Notice from './ui/Notice.svelte';

let dialog = $state<HTMLDialogElement>();
let data = $state<Radar | null>(null);
let ouvert = $state(false);
let attente = $state(false);
let erreur = $state('');
let langue = $state('');
let recherche = $state('');
let tri = $state('vitesse');
let chaines = $state(false);
const profils = $derived(
  Object.entries(data?.profiles ?? {}).filter(
    ([a, l]) => (!langue || langue === l) && a.includes(recherche.trim().toLowerCase().replace(/^@/, '')),
  ),
);
const videos = $derived(classement(data?.rows.filter((x) => profils.some(([a]) => a === x.auteur)) ?? [], tri));
const horodatage = (s: string) =>
  new Date(s).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

async function lire(file?: File) {
  if (attente) return;
  attente = true;
  erreur = '';
  try {
    if (file && file.size > 512) throw Error();
    data = await window.studio.radar.lire(file ? (await file.text()).trim() : undefined);
  } catch {
    erreur = 'Vérifie ta connexion et ton fichier .radar, puis réessaie.';
  } finally {
    attente = false;
  }
}
async function oublier() {
  try {
    await window.studio.radar.oublier();
    data = null;
    erreur = '';
    recherche = '';
    langue = '';
    chaines = false;
  } catch {
    erreur = 'Impossible de retirer l’accès. Redémarre le Studio et réessaie.';
  }
}
$effect(() => {
  if (!ouvert) return;
  const timer = setInterval(() => {
    if (data && !document.hidden) void lire();
  }, 900000);
  return () => clearInterval(timer);
});
</script>

<Button size="sm" align="start" onclick={()=>{dialog?.showModal();ouvert=true;void lire()}}><RadarIcon size={18} aria-hidden="true"/><span class="@min-[1360px]:sr-only">Radar TikTok</span></Button>
<Dialog width="comparison" heading="Radar TikTok" aria-labelledby="titreRadar" bind:element={dialog} onclose={()=>ouvert=false}>
  {#if ouvert}
  <div class="grid gap-4">
    <div class="flex items-center gap-3">
      <div class="mr-auto" aria-live="polite">
        {#if attente}Lecture du Radar…
        {:else if data}
          <p>Relevé du {horodatage(data.date)} · {data.rows.length} vidéos sur {Object.keys(data.profiles).length} chaînes</p>
          <p class={hint}>Collecte toutes les 4 h. Le classement se met à jour tant que le Radar est ouvert.</p>
        {:else}
          <p>Consulte les vidéos qui gagnent le plus de vues.</p>
          <p class={hint}>Ouvre ton fichier privé .radar une fois sur cet ordinateur. Garde-le confidentiel.</p>
        {/if}
      </div>
      {#if data||erreur}<Button size="sm" disabled={attente} onclick={oublier} variant="ghost">Oublier l’accès</Button>{/if}
      <FileButton size="sm" accept=".radar" disabled={attente} onpick={lire} variant={data?'secondary':'primary'}>{data?'Changer d’accès':'Ouvrir mon accès'}</FileButton>
      {#if data||erreur}<Button size="sm" loading={attente} onclick={()=>lire()}>Actualiser</Button>{/if}
    </div>
    {#if erreur}<Notice tone="danger" title="Radar indisponible">{erreur}</Notice>{/if}
    {#if data}
      {#if Date.now()-Date.parse(data.date)>5*3600000}<Notice tone="warning" title="Relevé ancien">Les chiffres datent de plus de cinq heures. Actualise le Radar.</Notice>{/if}
      <div class="flex items-center gap-3">
        <div class={segmentGroup}>
          <button class={segment} aria-pressed={!chaines} onclick={()=>chaines=false}>Vidéos ({videos.length})</button>
          <button class={segment} aria-pressed={chaines} onclick={()=>chaines=true}>Chaînes ({profils.length})</button>
        </div>
        <input type="search" class="{field} min-w-0 flex-1" placeholder="Chercher une chaîne" aria-label="Chercher une chaîne" bind:value={recherche}/>
        <select class={fieldInline} aria-label="Langue" bind:value={langue}>
          <option value="">Toutes les langues</option><option value="FR">Français</option><option value="ES">Espagnol</option><option value="PT">Portugais</option><option value="EN">Anglais</option>
        </select>
        {#if !chaines}<select class={fieldInline} aria-label="Trier par" bind:value={tri}>
          <option value="vitesse">Vues par heure</option><option value="total">Vues totales</option><option value="date">Plus récentes</option>
        </select>{/if}
      </div>
      {#if chaines}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du Radar) -->
        <section class="grid max-h-[50vh] grid-cols-3 gap-3 overflow-y-auto" tabindex="0" aria-label="Chaînes suivies">
          {#each profils as [a,l] (a)}
            <a class="flex items-center gap-2 rounded-card bg-card p-3 text-link hover:underline" target="_blank" rel="noopener noreferrer" href={'https://www.tiktok.com/@'+a}>
              <span class={hint}>{l}</span><span class="truncate">@{a}</span><ExternalLink class="ml-auto" size={15} aria-hidden="true"/>
            </a>
          {:else}<p>Aucune chaîne trouvée.</p>{/each}
        </section>
      {:else if videos.length}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement clavier du Radar) -->
        <section tabindex="0" aria-label="Classement des vidéos" class="max-h-[50vh] overflow-y-auto rounded-card bg-card">
          <table class="w-full text-right text-xs tabular-nums">
            <thead class="sticky top-0 bg-surface text-fg-muted"><tr>
              <th class="p-3 text-left">Vidéo sur TikTok</th><th>Publication</th><th>Vues</th><th>Évolution</th><th>Vues/h</th><th>J’aime</th><th class="p-3">Partages</th>
            </tr></thead>
            <tbody>
              {#each videos as x (x.video)}
                {@const p=progression(x)}
                <tr class="border-t border-border-subtle hover:bg-card-hover">
                  <td class="p-3 text-left"><a class="inline-flex items-center gap-2 text-link hover:underline" target="_blank" rel="noopener noreferrer" href={'https://www.tiktok.com/@'+x.auteur+'/video/'+x.video}>
                    <span class="text-fg-muted">{data.profiles[x.auteur]}</span>@{x.auteur}<ExternalLink size={14} aria-hidden="true"/>
                  </a></td>
                  <td>{horodatage(x.publication)}</td><td>{nombre(x.vues)}</td>
                  <td title={x.depuis?'Depuis le '+horodatage(x.depuis):undefined}>{p.etat}</td>
                  <td class="font-bold">{nombre(p.taux)}</td><td>{nombre(x.likes)}</td><td class="p-3">{nombre(x.partages)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </section>
        <p class={hint}>Vues/h = gain entre les deux relevés divisé par les heures écoulées. Un premier relevé ou une baisse ne donne pas de vitesse.</p>
      {:else}<p>Aucune vidéo trouvée. Vérifie la langue et le nom de la chaîne.</p>{/if}
    {/if}
  </div>
  {/if}
</Dialog>
