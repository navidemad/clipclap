<script lang="ts">
import ExternalLink from '@lucide/svelte/icons/external-link';
import Radar from '@lucide/svelte/icons/radar';
import { chargerChaines, limite, lireChaines } from '@/lib/chaines';
import { dialogActions, field, hint, label, sectionHead } from './ui';
import Button from './ui/Button.svelte';
import Dialog from './ui/Dialog.svelte';
import FileButton from './ui/FileButton.svelte';
import Notice from './ui/Notice.svelte';

let dialog = $state<HTMLDialogElement>();
let liste = $state(lireChaines(''));
let texte = $state('');
let modifier = $state(false);
let attente = $state('');
let erreur = $state('');
let indisponible = $state(false);

function edition(active: boolean) {
  texte = liste.texte;
  modifier = active;
  erreur = '';
}

async function ouvrir() {
  attente = 'Lecture des chaînes…';
  indisponible = false;
  erreur = '';
  try {
    liste = await chargerChaines();
    edition(!liste.total);
  } catch {
    indisponible = true;
    erreur = 'Liste illisible. Ferme cette fenêtre et réessaie.';
  } finally {
    attente = '';
  }
  dialog?.showModal();
}

async function importer(fichier: File) {
  erreur = '';
  attente = 'Lecture du fichier…';
  try {
    if (fichier.size > limite) throw new Error('Choisis un fichier texte de 16 ko maximum.');
    texte = lireChaines(texte + '\n' + (await fichier.text())).texte;
  } catch (e) {
    erreur = e instanceof Error ? e.message : 'Lecture impossible. Vérifie ton fichier texte.';
  } finally {
    attente = '';
  }
}

async function enregistrer() {
  erreur = '';
  let prochaine;
  try {
    prochaine = lireChaines(texte);
  } catch (e) {
    erreur = (e as Error).message;
    return;
  }
  attente = 'Enregistrement…';
  try {
    await window.studio.stockage.ecrire({ chaines: { texte: prochaine.texte } });
    liste = prochaine;
    edition(!liste.total);
  } catch {
    erreur = 'Liste non enregistrée. Vérifie l’espace disponible et réessaie.';
  } finally {
    attente = '';
  }
}
</script>

<Button align="start" onclick={ouvrir} disabled={!!attente} aria-haspopup="dialog">
  <Radar size={17} aria-hidden="true" /> Chaînes TikTok
</Button>
<Dialog width="wide" heading="Chaînes TikTok" aria-labelledby="titreChaines" bind:element={dialog}
  locked={attente} oncancel={(e)=>{if(attente)e.preventDefault()}}>
  <div class="grid gap-4">
    {#if !indisponible}
      {#if modifier}
        <label class={label}>Une chaîne par ligne
          <span class={hint}>Indique la langue (FR, ES, PT ou EN) puis le pseudo. Supprime une ligne pour retirer une chaîne.</span>
          <textarea class="{field} font-mono text-sm font-normal" rows="10" placeholder={'FR @ma_chaine\nES @otra_historia'}
            disabled={!!attente} bind:value={texte} spellcheck="false"></textarea>
        </label>
        <p class={hint}>Ta liste reste sur cet ordinateur, en dehors des sauvegardes de films.</p>
        <div class={dialogActions}>
          <FileButton class="mr-auto" accept=".txt" disabled={!!attente} onpick={importer}>Ajouter un fichier texte</FileButton>
          {#if liste.total}<Button variant="ghost" disabled={!!attente} onclick={()=>edition(false)}>Annuler</Button>{/if}
          <Button variant="primary" disabled={!!attente || !texte.trim() && !liste.total} onclick={enregistrer}>
            {texte.trim() || !liste.total ? 'Enregistrer la liste' : 'Vider la liste'}
          </Button>
        </div>
      {:else}
        <div class="flex items-center justify-between gap-3">
          <p class={hint}>Choisis une chaîne pour l’ouvrir dans ton navigateur.</p>
          <Button size="sm" onclick={()=>edition(true)}>Modifier la liste</Button>
        </div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex (défilement de la liste au clavier) -->
        <div class="grid max-h-[70vh] grid-cols-2 content-start gap-5 overflow-y-auto p-1" role="region" tabindex="0" aria-label="Chaînes par langue">
          {#each liste.groupes as groupe (groupe.code)}
            {#if groupe.noms.length}
              <section>
                <h3 class="{sectionHead} text-sm font-semibold">{groupe.titre} <span class={hint}>{groupe.noms.length}</span></h3>
                <ul>
                  {#each groupe.noms as nom (nom)}
                    <li><a href={'https://www.tiktok.com/@'+nom} target="_blank" rel="noopener noreferrer"
                      class="flex items-center justify-between gap-2 py-1 text-sm text-link hover:underline">
                      @{nom}<ExternalLink size={14} aria-hidden="true" />
                    </a></li>
                  {/each}
                </ul>
              </section>
            {/if}
          {/each}
        </div>
      {/if}
    {/if}
    {#if attente}<p role="status" class={hint}>{attente}</p>{/if}
    {#if erreur}<Notice tone="danger" title={erreur}/>{/if}
  </div>
</Dialog>
