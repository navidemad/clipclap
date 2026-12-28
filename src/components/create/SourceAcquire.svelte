<script lang="ts">
import Download from '@lucide/svelte/icons/download';
import type { Depart } from '@/lib/creation';
import { draft, LANGS } from '@/lib/draft.svelte';
import { langueConnue } from '@/lib/platform/transcription';
import { field } from '../ui';
import Button from '../ui/Button.svelte';
import VideoDrop from '../VideoDrop.svelte';

// Apporter la vidéo : `seul` ne montre que le lien ou le fichier, selon le point de départ. `principal` : c’est l’action de l’écran.
let { seul, principal = false }: { seul?: Extract<Depart, 'lien' | 'video'>; principal?: boolean } = $props();
const dis = $derived(draft.busy);
// Une vidéo du Radar que TikTok n'a pas rendue garde son lien ici, pour réessayer.
const url = $derived(draft.lien ?? (draft.d.url || draft.amorce?.url || ''));
const lang = $derived(draft.langPour(url.trim()));
const reason = $derived(
  dis ? 'Attends la fin de l’opération en cours.' : !url.trim() ? 'Colle le lien TikTok pour récupérer la vidéo.' : undefined,
);
</script>

{#if seul !== 'video'}
  <form class="grid min-w-0 gap-2" aria-label="Vidéo source"
    onsubmit={(e) => {
      e.preventDefault();
      void draft.fetchTikTok(url.trim());
    }}>
    <label for="cUrl" class="text-sm font-semibold">Lien TikTok</label>
    <div class="flex items-center gap-2">
      <input id="cUrl" type="url" required class="{field} min-w-0 flex-1" placeholder="https://www.tiktok.com/@…/video/…" disabled={dis} value={url} oninput={(e) => (draft.lien = e.currentTarget.value)} />
      <Button type="submit" variant={principal ? 'primary' : 'secondary'} disabled={dis || !url.trim()} title={reason} aria-describedby={reason ? "linkHint" : undefined}><Download size={16} aria-hidden="true" />Récupérer</Button>
    </div>
    {#if reason}<p id="linkHint" class="text-xs text-fg-muted">{reason}</p>{/if}
    <p class="text-xs text-fg-muted">
      {langueConnue(lang)
        ? `Sans sous-titres, ClipClap transcrit la vidéo sur cet ordinateur, en ${LANGS[lang] || 'français'}.`
        : `Vidéo en ${lang} : ClipClap ne sait pas la transcrire. Tu pourras coller le texte ou importer des sous-titres.`}
    </p>
  </form>
{/if}
{#if !seul}
  <div class="flex items-center gap-2 text-center text-xs text-fg-muted">
    <span class="h-px grow bg-border-strong"></span>ou importer un fichier local<span class="h-px grow bg-border-strong"></span>
  </div>
{/if}
{#if seul !== 'lien'}<VideoDrop busy={dis ? draft.status : undefined} onfile={(file) => draft.dropVideo(file)} />{/if}
