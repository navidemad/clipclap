export type Site = 'gpt' | 'grok' | 'claude';
export const siteName = (s: Site) => (s === 'gpt' ? 'Codex' : s === 'claude' ? 'Claude Code' : 'Grok Build');
