import { commit, get, keys, put, snapshotStudio } from './db';
import { draft } from './draft.svelte';
import { flushActivity } from './feedback.svelte';
import { enregistrer } from './platform/fichiers';
import { production } from './production.svelte';
import { sauvegarder } from './sauvegarder';
import { flushSettings } from './settings.svelte';
import { BACKUP_EXT, packStudio, pendingSettings, preferences, type StudioCopy } from './studioArchive';

export function inventory(copy: StudioCopy) {
  const count = (name: string, prefix = '') => copy.rows.filter(([store, key]) => store === name && key.startsWith(prefix)).length;
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
  return [plural(count('pkgs'), 'film'), plural(count('state', 'draft:'), 'brouillon'), plural(count('media'), 'média')].join(' · ');
}

async function settledStudio() {
  if (draft.busy || !(await production.libre())) throw new Error('Attends la fin du travail en cours, puis réessaie.');
  await flushSettings();
  await flushActivity();
}

export async function exportStudio(progress: (message: string, percent?: number) => void, signal: AbortSignal, finalize: () => void) {
  await settledStudio();
  const local = await window.studio.stockage.lire(preferences);
  signal.throwIfAborted();
  const rows = (await snapshotStudio(signal)).filter(
    ([store, key]) => store !== 'state' || (key !== '__outDir' && key !== pendingSettings),
  );
  signal.throwIfAborted();
  const copy = { local, rows, folder: production.outDir?.name };
  const chemin = `clipclap-${Date.now()}${BACKUP_EXT}`;
  const fichier = window.studio.projets
    ? await sauvegarder(copy, chemin, window.studio.telechargements, signal, finalize, (p) =>
        progress('Enregistrement de la sauvegarde…', p),
      )
    : await enregistrer(
        await packStudio(copy, (p) => progress('Préparation de la sauvegarde…', p), signal),
        chemin,
        'uniquify',
        undefined,
        window.studio,
        { signal, finalize },
      );
  return `Sauvegarde créée ✓ ${inventory(copy)}. Vérifie le fichier « ${fichier.nom} » avant de changer d’ordinateur.`;
}

export async function canRestore() {
  const local = await window.studio.stockage.lire(preferences);
  if (Object.keys(local).length) return false;
  const lists = await Promise.all([keys('pkgs'), keys('state'), keys('media')]);
  return lists.every((list) => !list.length);
}

interface Pending {
  local: StudioCopy['local'];
  summary: string;
}

export async function restoreStudio(copy: StudioCopy) {
  await settledStudio();
  if (!(await canRestore()))
    throw new Error('ClipClap contient déjà des données. Ouvre ta sauvegarde dans une autre session sans projets ni réglages.');
  const folder = copy.folder ? ` Dans Réglages, choisis à nouveau le dossier « ${copy.folder} ».` : '';
  const pending: Pending = { local: copy.local, summary: `Sauvegarde restaurée ✓ ${inventory(copy)}.${folder}` };
  // Le prochain démarrage termine le transfert, même après une fermeture imprévue.
  await commit([...copy.rows, ['state', pendingSettings, pending]], 'restore');
}

export async function finishRestore() {
  const pending = await get<Pending>('state', pendingSettings);
  if (!pending) return '';
  try {
    await window.studio.stockage.ecrire(pending.local);
    await put('state', pendingSettings, null);
    return pending.summary;
  } catch {
    throw new Error('Tes projets sont copiés. Redémarre ClipClap pour terminer la restauration des réglages');
  }
}
