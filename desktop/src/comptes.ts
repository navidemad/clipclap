// Connexion d'un compte (Claude Code, Codex, Grok Build) : la coquille écrit un petit script qui lance la commande
// de connexion de l'exécutable embarqué, puis l'ouvre dans le terminal du système (Terminal sous Mac, console sous
// Windows). La page ne choisit que le service ; le programme et ses arguments viennent d'ici.

export const AGENTS = ['claude', 'codex', 'grok'] as const;
export type AgentCompte = (typeof AGENTS)[number];

const NOMS: Record<AgentCompte, string> = { claude: 'Claude Code', codex: 'Codex (ChatGPT)', grok: 'Grok Build' };
const ARGUMENTS: Record<AgentCompte, string[]> = { claude: ['auth', 'login'], codex: ['login'], grok: ['login'] };

export function estAgent(a: unknown): a is AgentCompte {
  return typeof a === 'string' && (AGENTS as readonly string[]).includes(a);
}

/** Guillemets simples du shell : seule l'apostrophe demande un traitement. */
const citerSh = (s: string) => `'${s.replaceAll("'", "'\\''")}'`;

/** Script de connexion pour la plateforme : nom de fichier et contenu. */
export function scriptConnexion(agent: AgentCompte, exe: string, plateforme: string) {
  const nom = NOMS[agent];
  if (plateforme === 'win32') {
    // Dans un .cmd, « % » déclenche une variable même entre guillemets ; un chemin Windows ne contient pas de guillemet.
    if (exe.includes('"')) throw new Error('Chemin invalide');
    const commande = [`"${exe.replaceAll('%', '%%')}"`, ...ARGUMENTS[agent]].join(' ');
    return {
      fichier: `connexion-${agent}.cmd`,
      contenu: [
        '@echo off',
        'chcp 65001 >nul',
        `title Connexion de ${nom}`,
        `echo Connexion de ${nom} au Studio TikTok. Suis les instructions ci-dessous.`,
        'echo.',
        commande,
        'echo.',
        'echo Tu peux fermer cette fenêtre, puis cliquer sur « Vérifier les comptes » dans le Studio.',
        'pause >nul',
        '',
      ].join('\r\n'),
    };
  }
  const commande = [citerSh(exe), ...ARGUMENTS[agent]].join(' ');
  return {
    fichier: `connexion-${agent}.command`,
    contenu: [
      '#!/bin/sh',
      'clear',
      `echo ${citerSh(`Connexion de ${nom} au Studio TikTok. Suis les instructions ci-dessous.`)}`,
      'echo',
      commande,
      'echo',
      `echo ${citerSh('Tu peux fermer cette fenêtre, puis cliquer sur « Vérifier les comptes » dans le Studio.')}`,
      '',
    ].join('\n'),
  };
}
