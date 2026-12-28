import type { JobFile } from './acpMedia';
import type { DefinitionWan, DemandeMagi, DemandeSeedance, MoteurPayant } from './platform/contrat';
import { montantValide } from './platform/travaux';

type Envoi = { requestId: string; prompt: string; files: JobFile[]; duration?: number };
type Payant = Envoi & { modele?: MoteurPayant; definition?: DefinitionWan; prix?: number };

// L'ordre des champs et des références fait partie de l'empreinte enregistrée par Generations.
export function actionMedia(agent: 'codex' | 'grok', c: Envoi) {
  return { id: c.requestId, ...(agent === 'grok' && { duration: c.duration }), text: c.prompt, images: c.files.map((f) => f.data) };
}
export function demandePayante(c: Payant): DemandeMagi | DemandeSeedance {
  const { modele, definition, prix } = c;
  if (!modele || !definition || !montantValide(modele, prix)) throw new Error('Confirme le prix avant de lancer la vidéo.');
  return { id: c.requestId, modele, definition, prompt: c.prompt, duree: c.duration ?? 0, images: c.files.map((f) => f.data), prix };
}
export async function empreinte(message: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(message));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
}
export async function correspond(revision: string, c: Payant) {
  if (c.modele) {
    // Le bilan conserve le prix confirmé, mais pas la définition. Seule l'empreinte exacte est acceptée.
    for (const definition of ['480p', '720p'] as const)
      if (revision === 'magi:' + (await empreinte(demandePayante({ ...c, definition })))) return true;
    return false;
  }
  const agent = c.duration == null ? 'codex' : 'grok';
  const hash = await empreinte({ agent, ...actionMedia(agent, c) });
  return revision === 'acp:' + hash || (agent === 'codex' && revision === 'acp:duo:' + hash);
}
