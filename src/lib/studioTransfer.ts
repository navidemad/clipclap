import { commit, get, keys, put, snapshotStudio } from './db';
import { draft } from './draft.svelte';
import { flushActivity } from './feedback.svelte';
import { production } from './production.svelte';
import { flushSettings } from './settings.svelte';
import { packStudio, pendingSettings, preferences, type StudioCopy } from './studioArchive';
import { sleep } from './util';

export function inventory(copy: StudioCopy) {
  const count = (name: string, prefix = '') => copy.rows.filter(([store, key]) => store === name && key.startsWith(prefix)).length;
  const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;
  return [plural(count('pkgs'), 'film'), plural(count('state', 'draft:'), 'brouillon'), plural(count('media'), 'média')].join(' · ');
}

async function settledStudio() {
  if (draft.busy || production.occupied) throw new Error('Attends la fin du travail en cours, puis réessaie.');
  await flushSettings();
  await flushActivity();
}

export async function exportStudio(progress: (message: string) => void) {
  await settledStudio();
  const local = await window.studio.stockage.lire(preferences);
  const rows = (await snapshotStudio()).filter(([store, key]) => store !== 'state' || (key !== '__outDir' && key !== pendingSettings));
  const copy = { local, rows, folder: production.outDir?.name };
  const data = await packStudio(copy, (p) => progress(`Préparation de la sauvegarde… ${p} %`));
  progress('Enregistrement de la sauvegarde…');
  const url = URL.createObjectURL(data);
  try {
    const id = await chrome.downloads.download({ url, filename: `studio-${Date.now()}.studio-local`, conflictAction: 'uniquify' });
    for (;;) {
      const [item] = await chrome.downloads.search({ id });
      if (!item || item.state === 'interrupted') throw new Error('Téléchargement interrompu. Vérifie l’espace libre et réessaie.');
      if (item.state === 'complete') {
        if (!item.exists || item.fileSize !== data.size) throw new Error('Fichier absent ou incomplet. Recommence la sauvegarde.');
        return `Sauvegarde créée ✓ ${inventory(copy)}. Vérifie le fichier « ${item.filename.split(/[\\/]/).pop()} » avant de changer de studio.`;
      }
      await sleep(350);
    }
  } finally {
    URL.revokeObjectURL(url);
  }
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
  if (!(await canRestore())) throw new Error('Ce studio contient déjà des données. Utilise une installation vide.');
  const folder = copy.folder ? ` Dans Réglages, choisis à nouveau le dossier « ${copy.folder} ».` : '';
  const pending: Pending = { local: copy.local, summary: `Studio restauré ✓ ${inventory(copy)}.${folder}` };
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
    throw new Error('Tes projets sont copiés. Recharge la page pour terminer la restauration des réglages');
  }
}
