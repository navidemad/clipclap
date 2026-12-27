import { encode } from 'uqr';

/** Tracé SVG d'un QR code, un carré par module sombre, avec la marge de quatre modules que demande la norme. */
export function traceQr(texte: string) {
  const { data, size } = encode(texte, { border: 4 });
  const trace = data.flatMap((ligne, y) => ligne.flatMap((sombre, x) => (sombre ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return { taille: size, trace };
}
