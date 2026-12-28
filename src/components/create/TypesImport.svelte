<script lang="ts">
import Archive from '@lucide/svelte/icons/archive';
import Clapperboard from '@lucide/svelte/icons/clapperboard';
import FileText from '@lucide/svelte/icons/file-text';
import { pastille } from '../ui';

// Une seule fenêtre reçoit tout : elle dit ce que fait chaque fichier avant qu’on le dépose.
const types = [
  {
    Icone: FileText,
    nom: 'Scénario IA',
    effet: 'Ajouté à tes projets',
    detail: 'Crée un nouveau film à partir du texte. Ses images et ses vidéos restent à générer.',
    fichiers: '.txt, .md, .markdown, .html, .htm',
  },
  {
    Icone: Clapperboard,
    nom: 'Film sauvegardé',
    effet: 'Copie ajoutée à tes projets',
    detail: 'Rend le film avec ses images et ses vidéos. Tes autres projets ne changent pas.',
    fichiers: '.studio',
  },
  {
    Icone: Archive,
    nom: 'Sauvegarde complète',
    effet: 'Ne remplace rien',
    detail: 'Rend tous tes projets et réglages dans un ClipClap encore vide. Sinon, ClipClap la vérifie seulement.',
    fichiers: '.clipclap, .studio-local',
  },
];
</script>

<ul class="grid grid-cols-3 gap-bloc text-sm" aria-label="Ce que fait chaque fichier">
  {#each types as { Icone, nom, effet, detail, fichiers } (nom)}
    <li class="grid content-start gap-2 rounded-card border border-border-subtle bg-card p-bloc">
      <p class="flex items-center gap-2 font-semibold"><Icone size={16} class="shrink-0 text-link" aria-hidden="true" />{nom}</p>
      <span class="{pastille} border border-border-strong">{effet}</span>
      <p>{detail}</p>
      <p class="text-xs text-fg-muted">{fichiers}</p>
    </li>
  {/each}
</ul>
