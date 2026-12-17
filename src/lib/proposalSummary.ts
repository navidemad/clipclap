// Ne jamais présenter le premier et le dernier dialogue comme la totalité du film.
export function proposalSummary(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/[*_#]/g, '').trim());
  const info = lines.filter((line) => /^(durée|personnages?|total)\b/i.test(line) && line.length < 180);
  const output: string[] = [];
  const numbered = lines.some((line) => /^scène\s+\d+/i.test(line));
  let current = '';
  let speakers = 0;
  for (const line of lines) {
    const scene = line.match(/^scène\s+(\d+)/i);
    if (scene) {
      if (current && !speakers) return [];
      current = 'Scène ' + scene[1];
      speakers = 0;
      output.push(current);
      continue;
    }
    if (numbered && !current) continue;
    if (current && /^(fin|chute|conclusion|pourquoi|analyse)\b/i.test(line)) break;
    const quote = line.match(/^(?:[-•>]\s*)?([^|«“"]{0,80}?)([«“"][^»”"]+[»”"])/u);
    if (!quote) continue;
    const prefix = quote[1].trim();
    if (prefix && !prefix.endsWith(':') && !/^[\p{Lu}][\p{Lu}\p{M} ’'-]+(?:[, (]|$)/u.test(prefix)) continue;
    output.push((prefix + ' ' + quote[2]).trim());
    speakers++;
  }
  if (!speakers) return [];
  return [...info.slice(0, 3), ...output, ...lines.filter((line) => /^(fin|chute)\b/i.test(line)).slice(-1)];
}
