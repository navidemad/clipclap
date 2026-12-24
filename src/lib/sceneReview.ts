import { type Char, cap, dialoguePattern, etiquette, parlant, repliques, type Scene } from './parse';

export function sceneReview(scene: Scene, chars: Char[]) {
  const lines = [];
  const notes = [];
  for (const [full, spoken] of scene.vid.matchAll(dialoguePattern)) {
    const header = full.slice(0, full.indexOf(':'));
    const actor = parlant(etiquette(full), chars);
    const name = actor ? cap(actor.name) : '';
    const text = repliques(full)[0];
    if (text) lines.push({ name, text });
    for (const [, note] of (header + spoken).matchAll(/\(([^)]+)\)/g)) notes.push(name ? `${name} · ${note}` : note);
  }
  // Les répliques retirées laissent des trous dans la consigne.
  const action = scene.vid
    .replace(dialoguePattern, '')
    .replace(/\n\s*\n/g, '\n\n')
    .trim();
  if (action || scene.img) notes.unshift(action || scene.img);
  return { lines, notes };
}
