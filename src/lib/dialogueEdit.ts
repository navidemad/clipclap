import { dialoguePattern, norm, type Package, parsePackage, repliques } from './parse';

// Les indications de jeu entre parenthèses font partie de la consigne, mais pas des sous-titres.
export const spoken = (vid: string) => Array.from(vid.matchAll(dialoguePattern), (m) => m[1]);

export function revisedPrompt(vid: string, lines: string[]) {
  let i = 0;
  return vid.replace(dialoguePattern, (full: string, line: string) => {
    const at = full.indexOf(line, full.indexOf(':') + 1);
    return full.slice(0, at) + lines[i++].trim() + full.slice(at + line.length);
  });
}

export function editScript(html: string, n: number, before: string, lines: string[]) {
  const original = spoken(before);
  if (!lines.length || lines.length !== original.length || lines.some((line) => !line.trim() || /[\r\n]/.test(line))) return;
  const after = revisedPrompt(before, lines);
  if (repliques(after).length !== lines.length) return;
  return remplacerPrompt(html, n, 'vid', before, after);
}

export function remplacerPrompt(html: string, n: number, champ: 'vid' | 'img', before: string, after: string) {
  const expected = parsePackage(html);
  const scene = expected.scenes.find((s) => s.n === n);
  if (!scene || scene[champ] !== before) return;
  scene[champ] = after;
  return remplacerBloc(html, expected, before, after);
}

/** `cle` : sortie de la planche, comme `char:INES`. */
export function remplacerPlanche(html: string, cle: string, before: string, after: string) {
  const expected = parsePackage(html);
  const char = expected.chars.find((c) => `char:${norm(c.name)}` === cle);
  if (!char || char.sheet !== before) return;
  char.sheet = after;
  return remplacerBloc(html, expected, before, after);
}

// Même texte possible dans deux scènes. N’accepter que la copie dont seul le bon bloc change.
function remplacerBloc(html: string, expected: Package, before: string, after: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const block of doc.querySelectorAll('pre')) {
    const text = block.textContent;
    if (text.replace(/^\n/, '').trimEnd() !== before) continue;
    block.textContent = after;
    const updated = doc.documentElement.outerHTML;
    if (JSON.stringify(parsePackage(updated)) === JSON.stringify(expected)) return { html: updated, after };
    block.textContent = text;
  }
}
