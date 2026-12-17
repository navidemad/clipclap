// Le texte libre varie selon le modèle. Sans dialogue identifiable, garder la réponse ouverte.
export function proposalSummary(text: string) {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/[*_#]/g, '').trim());
  const dialogue = lines.filter((line) =>
    /^(?:[-•>]\s*)?(?:réplique\s*\d*|dialogue|[^:|]{1,38}(?=\s*:\s*[«"“]))\s*:|^[«“"]/.test(line.toLowerCase()),
  );
  const info = lines.filter((line) => /^(?:durée|personnages?|fin|chute|total)\b/i.test(line) && line.length < 180);
  return dialogue.length
    ? [
        ...info.filter((line) => !/^(fin|chute)\b/i.test(line)).slice(0, 3),
        ...dialogue.slice(0, 2),
        ...(dialogue.length > 2 ? [dialogue[dialogue.length - 1]] : []),
        ...info.filter((line) => /^(fin|chute)\b/i.test(line)).slice(-1),
      ].filter((line, i, all) => all.indexOf(line) === i)
    : [];
}
