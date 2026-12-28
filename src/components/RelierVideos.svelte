<script lang="ts">
import ArrowDown from '@lucide/svelte/icons/arrow-down';
import ArrowUp from '@lucide/svelte/icons/arrow-up';
import { tick } from 'svelte';
import { toast } from '@/lib/feedback.svelte';
import { type LigneProjet, lignes, type SerieStudio } from '@/lib/lignesProjets.svelte';
import { type Project, production } from '@/lib/production.svelte';
import { nomDeSerie, nomPris, numeroter } from '@/lib/serie';
import ProjectThumb from './ProjectThumb.svelte';
import { dialogActions, field, hint } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';

// Relier un film à un autre ou à une série, ou changer l’ordre d’une série déjà formée (DESIGN.md, « Série »).
let dialog = $state<HTMLDialogElement>();
let film = $state.raw<LigneProjet>();
let serie = $state.raw<SerieStudio>();
let ordre = $state.raw<LigneProjet[]>([]);
let choix = $state('');
let nom = $state('');
let annonce = $state('');
let error = $state('');
let saving = $state(false);

type Choix = { id: string; titre: string; detail: string; episodes: LigneProjet[]; serie?: SerieStudio };
const titre = ({ p }: LigneProjet) => p.title + (lignes.numbers.has(p.key) ? ` · ${lignes.numbers.get(p.key)}` : '');
const autres = $derived<Choix[]>([
  ...lignes.series.map((s) => ({
    id: `serie:${s.cle}`,
    titre: s.nom,
    detail: `Série · ${s.episodes.length} épisodes`,
    episodes: s.episodes,
    serie: s,
  })),
  ...lignes.reliables
    .filter((r) => r.p.key !== film?.p.key)
    .map((r) => ({ id: r.p.key, titre: titre(r), detail: r.status.split(' · ')[0], episodes: [r] })),
]);
const numeros = $derived(
  numeroter(
    ordre.map((e) => e.p),
    serie?.episodes.map((e) => e.p) ?? [],
  ),
);
/** Un épisode déjà publié sous ce nom : il ne change plus. */
const fixe = $derived(ordre.find((e) => e.p.publie && e.p.serie?.nom)?.p.serie?.nom ?? '');
const nouvelle = $derived(ordre.length > 0 && !serie);
const pris = $derived(
  nouvelle &&
    nomPris(
      nom,
      lignes.visibles.flatMap((r) => (ordre.some((e) => e.p.key === r.p.key) ? [] : r.p)),
    ),
);
const manque = $derived(
  !ordre.length ? 'Choisis l’autre vidéo' : !nom.trim() ? 'Indique le nom de la série' : pris ? 'Choisis un autre nom de série' : undefined,
);

async function montrer() {
  [error, annonce] = ['', ''];
  await tick();
  dialog?.showModal();
}
export function relier(project: Project) {
  film = lignes.visibles.find((r) => r.p.key === project.key);
  [serie, ordre, choix, nom] = [undefined, [], '', ''];
  if (autres.length === 1) choisir(autres[0]);
  void montrer();
}
export function ranger(s: SerieStudio) {
  [film, serie, ordre, choix, nom] = [undefined, s, s.episodes, '', s.nom];
  void montrer();
}
function choisir(c: Choix) {
  if (!film) return;
  [choix, serie] = [c.id, c.serie];
  if (c.serie) {
    [ordre, nom] = [[...c.episodes, film], c.serie.nom];
    return;
  }
  // Le numéro écrit par l’IA, puis l’ordre de création : le plus ancien ouvre l’histoire.
  ordre = [film, ...c.episodes].sort((a, b) => (a.p.serie?.episode ?? 1) - (b.p.serie?.episode ?? 1) || a.p.at - b.p.at);
  nom = fixe || ordre.find((e) => e.p.serie?.nom)?.p.serie?.nom || nomDeSerie(ordre[0].p.title, ordre[1].p.title);
}
function deplacer(i: number, pas: -1 | 1) {
  const suite = [...ordre];
  [suite[i], suite[i + pas]] = [suite[i + pas], suite[i]];
  ordre = suite;
  annonce = `${titre(suite[i + pas])} : épisode ${numeros[i + pas]}`;
}
async function submit(e: SubmitEvent) {
  e.preventDefault();
  if (saving || manque) return;
  saving = true;
  error = '';
  try {
    if (
      !(await production.relier(
        ordre.map((x) => x.p.key),
        nom,
      ))
    ) {
      error = 'La série n’a pas été enregistrée. Attends la fin de la tâche en cours, puis réessaie.';
      return;
    }
    lignes.suivreSerie();
    toast(film ? `« ${film.p.title} » fait partie de la série « ${nom.trim()} ».` : `Ordre de « ${nom.trim()} » enregistré.`);
    dialog?.close();
  } finally {
    saving = false;
  }
}
</script>

<Dialog heading={film ? 'Relier à une autre vidéo' : 'Changer l’ordre des épisodes'} locked={saving ? 'Enregistrement en cours' : undefined} width="review" bind:element={dialog} aria-labelledby="relierVideos"
  oncancel={(e) => { if (saving) e.preventDefault(); }}>
  <form class="grid gap-sections" onsubmit={submit}>
    {#if film}
      <div class="grid gap-controle">
        <h3 class="text-sm font-semibold">Avec quelle vidéo relier « {film.p.title} » ?</h3>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div role="region" class="-m-1 max-h-80 overflow-y-auto p-1" tabindex="0" aria-label="Vidéos et séries à relier">
          <div class="grid grid-cols-2 gap-controle">
          {#each autres as c (c.id)}
            {const occupe = $derived(c.episodes.some((e) => lignes.occupe(e)))}
            <button type="button" aria-pressed={choix === c.id} disabled={occupe} title={occupe ? 'Attends la fin de la tâche en cours.' : c.titre} onclick={() => choisir(c)}
              class="press flex min-w-0 items-center gap-bloc rounded-control border border-border-strong bg-card p-2 text-left hover:bg-card-hover disabled:cursor-not-allowed disabled:text-disabled-fg aria-pressed:border-accent aria-pressed:bg-accent-soft">
              <ProjectThumb project={c.episodes[0].p} preview={c.episodes[0].loaded ? production.vignette : undefined} size="lg" />
              <span class="grid min-w-0 gap-1">
                <span class="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere]">{c.titre}</span>
                <span class="text-xs text-fg-muted">{c.detail}</span>
              </span>
            </button>
          {/each}
          </div>
        </div>
      </div>
    {/if}
    {#if ordre.length}
      <div class="grid gap-controle">
        {#if film}<h3 class="text-sm font-semibold">Dans quel ordre ?</h3>{/if}
        <ol class="grid gap-controle" aria-label="Ordre des épisodes">
          {#each ordre as e, i (e.p.key)}
            <li class="flex items-center gap-bloc rounded-control border border-border-subtle bg-card p-2">
              <span class="text-xs font-semibold whitespace-nowrap text-fg-muted tabular-nums">Épisode {numeros[i]}</span>
              <ProjectThumb project={e.p} preview={e.loaded ? production.vignette : undefined} />
              <span class="min-w-0 flex-1 truncate text-sm font-medium" title={titre(e)}>{titre(e)}</span>
              <Button size="sm" variant="ghost" aria-label="Monter · {titre(e)}" disabled={i === 0} title={i === 0 ? 'Déjà en premier' : 'Monter'} onclick={() => deplacer(i, -1)}><ArrowUp size={16} aria-hidden="true" /></Button>
              <Button size="sm" variant="ghost" aria-label="Descendre · {titre(e)}" disabled={i === ordre.length - 1} title={i === ordre.length - 1 ? 'Déjà en dernier' : 'Descendre'} onclick={() => deplacer(i, 1)}><ArrowDown size={16} aria-hidden="true" /></Button>
            </li>
          {/each}
        </ol>
        <p class="sr-only" role="status">{annonce}</p>
      </div>
    {/if}
    {#if nouvelle}
      <div class="grid gap-controle">
        <label for="nomSerie" class="text-sm font-semibold">Nom de la série</label>
        <input id="nomSerie" class={field} required readonly={!!fixe} aria-describedby="nomSerieAide" bind:value={nom} />
        <p id="nomSerieAide" class={pris ? 'text-xs text-danger' : hint} role={pris ? 'alert' : undefined}>
          {pris ? 'Une autre série porte déjà ce nom. Choisis-la au-dessus ou change le nom.' : fixe ? 'Un épisode est publié sur TikTok : le nom de la série ne change plus.' : 'Le titre de chaque vidéo ne change pas.'}
        </p>
      </div>
    {/if}
    {#if error}<p role="alert" class="text-danger">{error}</p>{/if}
    <div class={dialogActions}>
      <Button disabled={saving} onclick={() => dialog?.close()}>Annuler</Button>
      <Button type="submit" variant="primary" loading={saving} disabled={!!manque} title={manque}>{film ? 'Relier les vidéos' : 'Enregistrer l’ordre'}</Button>
    </div>
  </form>
</Dialog>
