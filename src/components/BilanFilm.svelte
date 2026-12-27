<script lang="ts">
import { bilanFilm, coutFilm, montant, prixDollars } from '@/lib/bilan';
import { production } from '@/lib/production.svelte';
import { elapsed } from '@/lib/text';
import { field, hint, label } from './ui';
import Button from './ui/Button.svelte';

const bilan = $derived(bilanFilm(production.state.bilan));
// Le film n’est relu qu’à la réception d’un fichier : jusque-là, le prix accepté vient de l’ordre lancé.
const accepte = $derived(production.lot?.usd);
let image = $state<number>();
let video = $state<number>();
let edit = $state(false);
let saving = $state(false);
let erreur = $state(false);
function ouvrir() {
  image = production.state.bilan?.image;
  video = production.state.bilan?.video;
  erreur = false;
  edit = true;
}
async function sauver(e: SubmitEvent) {
  e.preventDefault();
  if (saving || production.running) return;
  saving = true;
  erreur = !(await production.tarifer(image, video));
  saving = false;
  edit = erreur;
}
</script>

<section aria-label="Bilan du film" class="grid gap-3 border-b border-border-subtle p-5 text-sm">
  <div class="flex items-center justify-between gap-2">
    <h3 class="font-semibold">Bilan du film</h3>
    {#if !edit}<Button size="sm" onclick={ouvrir}>Tarifs du film</Button>{/if}
  </div>
  {#if edit}
    <form class="grid gap-3" onsubmit={sauver}>
      <p class={hint}>Estime le prix moyen d’une demande en euros. Laisse vide si tu ne le connais pas. Ce choix recalcule tout le film.</p>
      <div class="grid grid-cols-2 gap-3">
        <label class={label}>Image ChatGPT (€)<input class={field} type="number" min="0" max="1000000" step="0.0001" bind:value={image}/></label>
        <label class={label}>Vidéo Grok (€)<input class={field} type="number" min="0" max="1000000" step="0.0001" bind:value={video}/></label>
      </div>
      {#if erreur}<p class="text-danger" role="alert">Tarifs non enregistrés. Vérifie l’espace libre et réessaie.</p>{/if}
      {#if production.running}<p class={hint}>Attends la fin de la production pour modifier les tarifs.</p>{/if}
      <div class="flex justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={saving} onclick={()=>edit=false}>Annuler</Button>
        <Button size="sm" variant="primary" type="submit" disabled={production.running} loading={saving}>Enregistrer les tarifs</Button>
      </div>
    </form>
  {/if}
  <div class="grid gap-1 tabular-nums" aria-live="polite">
    {#if accepte !== undefined}
      <div class="flex justify-between"><span>Prix accepté pour l’envoi en cours</span><strong>{prixDollars(accepte)}</strong></div>
    {/if}
    {#if bilan.nombre}
      <div class="flex justify-between"><span>Coût du film</span><strong>{coutFilm(production.state.bilan)}</strong></div>
      {#if bilan.remise > 0.005}<div class="flex justify-between"><span>Promotions Higgsfield déduites</span><strong>{prixDollars(bilan.remise)}</strong></div>{/if}
      {#if bilan.auPlus}<p class={hint}>« Au plus » : une promotion Higgsfield a pu baisser ce montant. Pendant quelques jours, ClipClap cherche le coût réel quand tu ouvres le film ou son activité.</p>{/if}
      <div class="flex justify-between"><span>Attente cumulée</span><strong>{elapsed(0,bilan.ms)}</strong></div>
      <div class="flex justify-between"><span>Régénérations</span><strong>{bilan.reprises} sur {bilan.nombre} demande{bilan.nombre>1?'s':''}</strong></div>
      {#if bilan.incompletes}<p class="text-xs text-warning">Envois en cours ou interrompus inclus dans l’estimation, sans durée mesurée · {bilan.incompletes}</p>{/if}
    {:else if accepte === undefined}
      <p class={hint}>Aucune demande suivie. Le bilan commencera à la prochaine génération d’image ou de vidéo.</p>
    {/if}
  </div>
  {#if bilan.nombre}
    <details>
      <summary class="cursor-pointer text-link">Détail des demandes</summary>
      <div class="mt-2 grid gap-2 text-xs tabular-nums">
        {#each bilan.services as service (service.nom)}
          {#if service.nombre}
            <p class="font-semibold">{service.nom} · {service.nombre} · {elapsed(0,service.ms)} · {montant(service)}</p>
          {/if}
        {/each}
        <p class={hint}>Temps d’attente des images et vidéos depuis le début du suivi, y compris les demandes sans résultat. Les récupérations et les imports sont exclus. Le coût dépend de tes tarifs. Celui des vidéos Happy Wan et Magi 2 est en dollars : le prix accepté, puis le coût réel relevé chez Higgsfield. Ce relevé regroupe les vidéos par heure, et ClipClap partage le total selon le prix de chacune.</p>
        {#each bilan.details as d (d.sortie)}
          <div class="grid gap-1 border-t border-border-subtle pt-2 wrap-anywhere">
            <span>{production.producer(d.sortie)?.label ?? d.sortie}</span>
            <span class={hint}>{d.nombre} demande{d.nombre>1?'s':''} · {d.reprises} relance{d.reprises>1?'s':''} · {elapsed(0,d.ms)} · {montant(d)}</span>
          </div>
        {/each}
      </div>
    </details>
  {/if}
</section>
