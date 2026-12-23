export type Site = 'gpt' | 'grok' | 'claude';
export const siteName = (s: Site) => (s === 'gpt' ? 'ChatGPT' : s === 'claude' ? 'Claude' : 'Grok');

// Les erreurs déjà enregistrées gardent le nom de l’outil local. Ne pas modifier le texte utilisé pour déterminer le remède.
export const serviceMessage = (text: string) =>
  text
    .replace(/\bChatGPT \(Codex\)|\bCodex\b/g, 'ChatGPT')
    .replace(/\bClaude Code\b/g, 'Claude')
    .replace(/\bGrok Build\b/g, 'Grok');
