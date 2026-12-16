import { type Char, cap, dialoguePattern, norm, repliques, type Scene } from './parse';

export function sceneReview(scene: Scene, chars: Char[]) {
  const lines = [];
  const notes = [];
  for (const [full, spoken] of scene.vid.matchAll(dialoguePattern)) {
    const header = full.slice(0, full.indexOf(':'));
    const tag = norm(header.split(/[—–-]/).slice(1).join('-').split('(')[0]);
    const actors = chars.filter((c) => tag && (norm(c.tag) === tag || norm(c.name) === tag));
    const name = actors.length === 1 ? cap(actors[0].name) : '';
    const text = repliques(full)[0];
    if (text) lines.push({ name, text });
    for (const [, note] of (header + spoken).matchAll(/\(([^)]+)\)/g)) notes.push(name ? `${name} · ${note}` : note);
  }
  const action = scene.vid.replace(dialoguePattern, '').trim();
  if (action || scene.img) notes.unshift(action || scene.img);
  return { lines, notes };
}
