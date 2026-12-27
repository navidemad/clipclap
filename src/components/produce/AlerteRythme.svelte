<script lang="ts">
import ChevronDown from '@lucide/svelte/icons/chevron-down';
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import { onDestroy } from 'svelte';
import { spoken } from '@/lib/dialogueEdit';
import { production } from '@/lib/production.svelte';
import { avisGarde, estGardee } from '@/lib/relecture';
import { type EcartRythme, ecartsRythme, phraseRythme, proposerRythme } from '@/lib/rythme';
import { settings, storyWriter, writerName } from '@/lib/settings.svelte';
import { errText } from '@/lib/util';
import DialogueCheck from '../DialogueCheck.svelte';
import DialogueEditor from '../DialogueEditor.svelte';
import { carteListe, dialogActions, hint, voletTitre } from '../ui';
import Button from '../ui/Button.svelte';
import Dialog from '../ui/Dialog.svelte';
import Notice from '../ui/Notice.svelte';

// Avant de payer les vidéos : une ligne si un texte ne tient pas dans sa scène, et la proposition de l’IA sur un clic.
// Une scène déjà tournée ou demandée n’y figure pas, son texte ne change plus.
const id = $props.id();
let dialog = $state<HTMLDialogElement>();
/** Réponse reçue par texte d’origine : un texte modifié depuis n’a plus de proposition. Vide : pas de proposition sûre. */
let recues = $state.raw<Record<string, string[] | undefined>>({});
let controller = $state<AbortController>();
let erreur = $state('');
let occupe = $state(false);
let detail = $state(false);
const scenes = $derived(production.pkg?.scenes ?? []);
// Choix « Pauses voulues » d’une version précédente : un silence n’y est pas un écart.
const pauses = $derived(!!production.pkg && settings.pausedFilms.includes(production.pkg.id));
const cle = ({ scene }: EcartRythme) => `${scene.n}:${scene.vid}`;
const texte = ({ scene }: EcartRythme) => spoken(scene.vid).join(' / ').slice(0, 500);
const ecarts = $derived(
  ecartsRythme(scenes).filter(
    (e) =>
      !(pauses && e.allure === 'lent') &&
      !production.dialogueLock(e.scene.n) &&
      !estGardee(production.state.avis, `rythme:${e.scene.n}`, texte(e)),
  ),
);
const prets = $derived(ecarts.filter((e) => recues[cle(e)]));
const ia = $derived(writerName(storyWriter()));
onDestroy(() => controller?.abort());
async function demander() {
  const attendus = ecarts.filter((e) => !(cle(e) in recues));
  if (controller || !attendus.length) return;
  const demande = new AbortController();
  controller = demande;
  erreur = '';
  try {
    const propositions = await proposerRythme($state.snapshot(attendus), $state.snapshot(scenes), demande.signal);
    if (!demande.signal.aborted) recues = { ...recues, ...Object.fromEntries(attendus.map((e) => [cle(e), propositions[e.scene.n]])) };
    if (!demande.signal.aborted) detail = false;
  } catch (e) {
    if (demande.signal.aborted) return;
    erreur = errText(e);
    detail = true;
  } finally {
    if (controller === demande) controller = undefined;
  }
}
function voir() {
  dialog?.showModal();
  void demander();
}
function arreter() {
  controller?.abort();
  controller = undefined;
}
async function appliquer(choisis: EcartRythme[]) {
  occupe = true;
  erreur = '';
  for (const e of choisis) {
    const lignes = recues[cle(e)];
    if (!lignes || (await production.editDialogue(e.scene.n, e.scene.vid, lignes))) continue;
    erreur = `Réplique de la scène ${e.scene.n} non enregistrée. Attends la fin de l’opération en cours, puis réessaie.`;
    break;
  }
  occupe = false;
}
async function garder(e: EcartRythme) {
  try {
    await production.noterAvis(`rythme:${e.scene.n}`, avisGarde(texte(e)));
  } catch {
    erreur = 'Choix non enregistré. Attends la fin de l’opération en cours, puis réessaie.';
  }
}
</script>

{#if ecarts.length}
  <div class="col-start-1 flex min-w-0 flex-wrap items-center gap-3 rounded-control bg-surface p-3 text-sm" role="group" aria-label="Rythme des répliques">
    <div class="grid min-w-0 gap-1">
      <p class="flex items-start gap-2"><CircleAlert size={16} class="mt-0.5 shrink-0 text-warning" aria-hidden="true" />{phraseRythme(ecarts)}</p>
      <p {id} class={hint}>{ia} propose un texte à la bonne longueur, avec ton abonnement. Rien ne change sans ton accord.</p>
    </div>
    <Button size="sm" aria-haspopup="dialog" aria-describedby={id} onclick={voir}>Voir la proposition</Button>
  </div>
{/if}

<Dialog heading="Des répliques à la bonne longueur" width="wide" bind:element={dialog} aria-labelledby="{id}-titre" onclose={arreter}>
  <div class="grid gap-cartes text-sm">
    {#if controller}
      <Notice tone="info" title="{ia} relit les répliques">
        <p>{phraseRythme(ecarts)}</p>
        {#snippet aside()}<Button size="sm" onclick={arreter}>Arrêter</Button>{/snippet}
      </Notice>
    {:else if erreur}
      <Notice tone="danger">{erreur}
        {#snippet aside()}{#if prets.length < ecarts.length}<Button size="sm" onclick={demander}>Réessayer</Button>{/if}{/snippet}
      </Notice>
    {:else if !ecarts.length}
      <p role="status">C’est réglé : chaque texte tient dans sa scène.</p>
    {:else if ecarts.some((e) => !(cle(e) in recues))}
      <Button class="justify-self-start" onclick={demander}>Demander la proposition</Button>
    {/if}
    {#each ecarts as e (e.scene.n)}
      {const lignes = $derived(recues[cle(e)])}
      {#if cle(e) in recues}
        <article class="{carteListe} grid gap-bloc">
          <h3 class="font-semibold">Scène {e.scene.n} · {e.scene.dur} s · parle trop {e.allure === 'vite' ? 'vite' : 'lentement'}</h3>
          {#if lignes}
            <div class="grid grid-cols-2 gap-bloc wrap-anywhere">
              <div class="grid content-start gap-1"><p class="text-xs font-semibold text-fg-muted">Avant</p>{#each spoken(e.scene.vid) as ligne, i (i)}<p class="text-fg-muted">{ligne}</p>{/each}</div>
              <div class="grid content-start gap-1"><p class="text-xs font-semibold text-fg-muted">Proposition</p>{#each lignes as ligne, i (i)}<p>{ligne}</p>{/each}</div>
            </div>
          {:else}
            <p>Pas de proposition sûre pour cette scène. Corrige sa réplique toi-même.</p>
            <DialogueEditor scene={e.scene} demo={false} />
          {/if}
          <div class="flex flex-wrap gap-controle">
            {#if lignes}<Button size="sm" disabled={occupe} title={occupe ? 'Enregistrement en cours' : undefined} aria-label="Appliquer · Scène {e.scene.n}" onclick={() => appliquer([e])}>Appliquer</Button>{/if}
            <Button size="sm" variant="ghost" disabled={occupe} title={occupe ? 'Enregistrement en cours' : undefined} aria-label="Garder tel quel · Scène {e.scene.n}" onclick={() => garder(e)}>Garder tel quel</Button>
          </div>
        </article>
      {/if}
    {/each}
    {#if prets.length > 1}
      <div class={dialogActions}><Button variant="primary" disabled={occupe} title={occupe ? 'Enregistrement en cours' : undefined} onclick={() => appliquer(prets)}>Appliquer les {prets.length} propositions</Button></div>
    {/if}
    <details class="group" bind:open={detail}>
      <summary class={voletTitre}><span class="grow font-semibold">Régler moi-même</span><ChevronDown size={16} aria-hidden="true" class="text-fg-muted move group-open:rotate-180" /></summary>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      {#if detail}<section class="mt-bloc max-h-[45vh] overflow-y-auto" tabindex="0" aria-label="Rythme de chaque scène"><DialogueCheck {scenes} /></section>{/if}
    </details>
  </div>
</Dialog>
