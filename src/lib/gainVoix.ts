/** Niveau commun des prises. La musique ajoutée dans TikTok garde un volume constant : les voix aussi, d'une scène à l'autre. */
const CIBLE = -16;
const PIC_MAX = -1.5;
/** Ce que `LIMITEUR` peut retenir d'un bruit bref, en dB. Sans lui, un objet qui casse empêchait de monter la voix de toute la scène. */
const RETENUE = 12;
/** Retient les seuls bruits au-dessus de −1,9 dB, après le gain. `level=0` : sans lui, FFmpeg remonterait ensuite toute la scène.
    `latency=1` : sans lui, 5 ms de silence en tête mangeaient la moitié du fondu, et le raccord claquait. */
export const LIMITEUR = 'alimiter=limit=0.8:level=0:latency=1';
/** Au-delà, un son presque muet deviendrait surtout du bruit. */
const GAIN_MAX = 24;

/** Gain constant (dB) d'une prise, d'après son volume moyen (LUFS) et son pic (dB). 0 pour un silence ou une mesure absente.
    Un gain fixe garde l'écart entre un murmure et un cri, que `loudnorm` en une passe modifiait en cours de réplique. */
export function gainFixe(lufs: number, pic: number) {
  if (!(lufs > -70) || !Number.isFinite(lufs) || !Number.isFinite(pic)) return 0;
  return Math.round(Math.min(GAIN_MAX, CIBLE - lufs, PIC_MAX + RETENUE - pic) * 100) / 100;
}

/** Mesure le son tel qu'il entre dans le film (stéréo, 16 bits) et écrit le résultat sur la sortie standard. */
export const MESURE_VOIX = 'aformat=sample_fmts=s16:channel_layouts=stereo,ebur128=metadata=1:peak=true,ametadata=mode=print:file=-';

/** Lit le rapport d'ebur128. Les valeurs se cumulent : seule la dernière porte sur toute la prise. Le pic est linéaire. */
export function gainMesure(rapport: string) {
  const derniers = new Map<string, number>();
  for (const [, cle, valeur] of rapport.matchAll(/^lavfi\.r128\.(I|true_peaks_ch\d+)=(\S+)$/gm)) derniers.set(cle, Number(valeur));
  const lufs = derniers.get('I') ?? Number.NaN;
  derniers.delete('I');
  return gainFixe(lufs, 20 * Math.log10(Math.max(...derniers.values())));
}
