import { expectedScenes, norm, type Package } from './parse';
import { sceneCount } from './text';

export const MAX_RETRIES = 6;

function reason(p: Package, cut: boolean, requested: boolean) {
  if (cut) return 'La réponse a été coupée car elle était trop longue.';
  if (!p.scenes.length) return 'Le Studio n’a reconnu aucune scène.';
  if (requested || p.continuation) return 'La réponse indique « SUITE ».';
  const partial = p.scenes.find((s) => !s.img || !s.vid);
  if (partial) return `Le prompt ${partial.img ? 'vidéo' : 'image'} de la scène ${partial.n} manquait.`;
  const gap = p.scenes.findIndex((s, i) => s.n !== i + 1);
  if (gap !== -1) return `Le Studio n’a pas reconnu la scène ${gap + 1}.`;
  if (p.scenes.length < expectedScenes(p)) return 'Il restait des scènes à recevoir.';
  return 'Le Studio n’a pas repéré la fin du scénario.';
}

export function packageRetry(p: Package, attempt: number, cut: boolean, requested: boolean) {
  const total = expectedScenes(p);
  const count = p.scenes.length;
  const found = count ? ` après ${sceneCount(count)} repérée${count > 1 ? 's' : ''}${total >= count ? ` sur ${total}` : ''}` : '';
  return { total, retry: `Relance automatique ${attempt}/${MAX_RETRIES}${found}. ${reason(p, cut, requested)}` };
}

// Repère provisoire uniquement. Les titres dans un prompt et les lignes encore en cours
// d’écriture ne doivent pas faire avancer le suivi. L’import reste fondé sur parsePackage.
export function packageStep(text: string, total: number) {
  const header = text.split(/^##[ \t]/m, 1)[0].replace(/[*_]/g, '');
  const expected = total || expectedScenes({ meta: header.split('\n').slice(1) });
  let fenced = false;
  let step = '';
  let scene = '';
  for (const match of text.matchAll(/^[ \t]*(```|~~~|#{1,4}[ \t]+)(.*)\r?\n/gm)) {
    if (!match[1].startsWith('#')) {
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    const heading = norm(match[2]);
    const number = heading.match(/^SCENE (\d+)\b/);
    if (number) {
      scene = `Scène ${number[1]}${expected && expected >= Number(number[1]) ? ` sur ${expected}` : ''}`;
      step = scene;
    } else if (scene && heading.startsWith('PROMPT IMAGE')) step = `${scene} · Écriture des consignes pour l’image`;
    else if (scene && /^(VERSION|PROMPT VIDEO)\b/.test(heading)) step = `${scene} · Écriture des consignes pour la vidéo`;
    else if (heading.startsWith('PERSONNAGES DE REFERENCE')) step = 'Fiches des personnages';
    else if (heading.includes('SCRIPT COMPLET')) step = 'Finalisation du script';
    else if (heading.startsWith('TEST DU PETIT COUSIN')) step = 'Vérification du scénario';
    else if (heading.startsWith('MINIATURE')) step = 'Miniature';
    else if (heading.includes('PROPOSITION DE L AUTRE VERSION')) step = 'Proposition finale';
  }
  return step;
}
