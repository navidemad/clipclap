import type { Media, Projets } from '../../../src/lib/platform/projets.ts';
import type { Bibliotheque } from './bibliotheque.ts';

type Operations = Projets &
  Pick<Bibliotheque, 'transcrire' | 'videosHiggsfield' | 'reprises'> & {
    apercu(id: string): Promise<Media | undefined>;
    abandonner(): Promise<void>;
  };
export type Operation = { [K in keyof Operations]: { nom: K; args: Parameters<Operations[K]> } }[keyof Operations];

export function traiter(b: Bibliotheque, op: Operation) {
  switch (op.nom) {
    case 'active':
      return b.active();
    case 'preparer':
      return b.preparer(...op.args);
    case 'valider':
      return b.valider(...op.args);
    case 'lire':
      return b.lire(...op.args);
    case 'medias':
      return b.medias(...op.args);
    case 'catalogue':
      return b.catalogue(...op.args);
    case 'cles':
      return b.cles(...op.args);
    case 'espace':
      return b.espace();
    case 'instantane':
      return b.instantane();
    case 'supprimer':
      return b.supprimer(...op.args);
    case 'ouvrir':
      return b.fichiers.ouvrir(...op.args);
    case 'bloc':
      return b.fichiers.bloc(...op.args);
    case 'terminer':
      return b.fichiers.terminer(...op.args);
    case 'transcrire':
      return b.transcrire(...op.args);
    case 'reprises':
      return b.reprises(...op.args);
    case 'videosHiggsfield':
      return b.videosHiggsfield(...op.args);
    case 'apercu':
      return b.apercu(...op.args);
    case 'abandonner':
      return b.fichiers.annulerTout();
    default:
      throw new Error('Opération de projet inconnue');
  }
}
