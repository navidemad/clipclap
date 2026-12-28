import { acp } from './acp';
import { demandeRelecture, formatVertical, HORS_FORMAT, lireAvis, type Piece } from './relecture';
import { writingTask } from './settings.svelte';

/** `images` : références d’abord, puis images à relire, dans l’ordre annoncé à l’IA. `departager` : miniatures à comparer. */
export async function relireLot(
  relire: Piece[],
  references: { cle: string; titre: string }[],
  images: string[],
  signal: AbortSignal,
  departager: string[] = [],
) {
  const consigne = await fetch('/prompt-relecture.txt', { signal });
  if (!consigne.ok) throw new Error('Consigne de relecture introuvable. Redémarre ClipClap.');
  const { agent, writing } = writingTask('changeWriter');
  const text = demandeRelecture(await consigne.text(), relire, references, departager);
  const { data, cut } = await acp(agent, { writing, text, images }, { signal });
  if (cut) throw new Error('Relecture reçue incomplète. Relance-la.');
  const avis = lireAvis(
    data,
    relire.map((p) => p.cle),
    departager,
  );
  for (const { cle, largeur, hauteur } of relire)
    if (cle.startsWith('scene:') && !formatVertical(largeur, hauteur) && avis[cle].verdict === 'garder') avis[cle] = HORS_FORMAT;
  return avis;
}
