<script lang="ts">
import { draft, LANGS } from '@/lib/draft.svelte';
import { langueConnue } from '@/lib/platform/transcription';
import { field } from '../ui';
import Button from '../ui/Button.svelte';
import Switch from '../ui/Switch.svelte';
import VideoDrop from '../VideoDrop.svelte';

// Les deux façons d'apporter la vidéo, toujours dans le même ordre : le lien, puis le fichier.
let { modelSize }: { modelSize: string } = $props();
const dis = $derived(draft.busy);
// Une vidéo du Radar que TikTok n'a pas rendue garde son lien ici, pour réessayer.
let url = $derived(draft.d.url || draft.amorce?.url || '');
const lang = $derived(draft.langPour(url.trim()));
const connue = $derived(langueConnue(lang));
const reason = $derived(
  dis ? 'Attends la fin de l’opération en cours.' : !url.trim() ? 'Colle le lien TikTok pour récupérer la vidéo.' : undefined,
);
let autoTranscribe = $state(false);
</script>

<form class="grid min-w-0 flex-1 gap-2" aria-label="Vidéo source"
  onsubmit={(e) => {
    e.preventDefault();
    draft.fetchTikTok(url.trim(), autoTranscribe);
  }}>
  <label for="cUrl" class="text-sm font-semibold">Lien TikTok</label>
  <div class="flex items-center gap-2">
    <input id="cUrl" type="url" required class="{field} min-w-0 flex-1" placeholder="https://www.tiktok.com/@…/video/…" disabled={dis} bind:value={url} />
    <Button type="submit" variant="primary" disabled={dis || !url.trim()} title={reason} aria-describedby={reason ? "linkHint" : undefined}>Récupérer</Button>
  </div>
  {#if reason}<p id="linkHint" class="text-xs text-fg-muted">{reason}</p>{/if}
  <Switch label="Transcrire si les sous-titres manquent"
    description={connue
      ? `Sur cet ordinateur, en ${LANGS[lang] || 'français'}. Premier téléchargement du modèle ${modelSize}.`
      : `Vidéo en ${lang} : impossible sur cet ordinateur. Tu pourras coller le texte ou importer des sous-titres.`}
    disabled={dis || !connue} bind:checked={autoTranscribe} />
</form>
<div class="flex items-center gap-2 text-center text-xs text-fg-muted">
  <span class="h-px grow bg-border-strong"></span>ou importer un fichier local<span class="h-px grow bg-border-strong"></span>
</div>
<VideoDrop busy={dis ? draft.status : undefined} onfile={(file) => draft.dropVideo(file)} />
