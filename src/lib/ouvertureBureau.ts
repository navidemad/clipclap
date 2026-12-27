/* Fichiers et films que le système demande d'ouvrir : un double-clic, un dépôt sur l'icône, une notification. */
import { tick } from 'svelte';
import { reportIssue } from './feedback.svelte';
import type { Pont } from './platform/contrat';

const dialogueOuvert = () => !!document.querySelector('dialog[open]');

/** Traite chaque demande une fois, et attend la fermeture d'un dialogue avant d'en montrer un autre. */
export function suivreBureau(
  bureau: NonNullable<Pont['bureau']>,
  { importer, retrouver }: { importer: (fichier: File) => Promise<unknown> | undefined; retrouver: (cle: string) => Promise<unknown> },
) {
  let lecture = false;
  let attente: File | undefined;
  async function archives() {
    if (lecture || dialogueOuvert()) return;
    lecture = true;
    try {
      while (!dialogueOuvert()) {
        if (!attente) {
          const entree = await bureau.archive();
          if (!entree) return;
          const reponse = await fetch(`/import/${entree.id}`);
          if (!reponse.ok) {
            reportIssue('Fichier introuvable. Vérifie la sauvegarde et réessaie.');
            continue;
          }
          attente = new File([await reponse.blob()], entree.nom);
          if (dialogueOuvert()) return;
        }
        const fichier = attente;
        attente = undefined;
        await importer(fichier);
        await tick();
      }
    } finally {
      lecture = false;
    }
  }
  async function ouvrir() {
    await archives();
    const cle = await bureau.destination();
    if (cle) await retrouver(cle);
  }
  const signal = () => void ouvrir().catch(() => reportIssue('Ouvre ton projet dans la liste des projets.'));
  const retirer = bureau.ecouter(signal);
  signal();
  document.addEventListener('close', signal, true);
  return () => {
    retirer();
    document.removeEventListener('close', signal, true);
  };
}

/** Un bloc enfoui demande une autre page (« Ouvrir Comptes ») sans connaître l’écran qui le contient. */
export function suivreNavigation<V>(aller: (vue: V) => void) {
  const go = (e: Event) => aller((e as CustomEvent<V>).detail);
  window.addEventListener('studio:nav', go);
  return () => window.removeEventListener('studio:nav', go);
}
