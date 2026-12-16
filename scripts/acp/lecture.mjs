import { previewPackage } from '../../src/lib/parse.ts';

export function promptImage(markdown) {
  const lu = previewPackage(markdown);
  if (!lu.ok || !lu.complete || lu.pkg.scenes.length !== 1) throw new Error('Une seule scène complète est attendue');
  return lu.pkg.scenes[0].img;
}
