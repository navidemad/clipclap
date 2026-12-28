/* Où ClipClap range les films, écrit de la même façon partout. La page ne connaît que le nom d’un dossier choisi, pas son chemin. */
import { production } from './production.svelte';
import { settings } from './settings.svelte';
import { safe } from './util';

export const dossierFilms = () => production.outDir?.name ?? `Téléchargements/${safe(settings.folder)}`;
