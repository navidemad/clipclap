// Toute image ou vidéo du film garde ses anciennes versions, planches et miniature comprises.
// Ne jamais laisser une sauvegarde désigner un fichier actif comme prise supprimable.
export const takeSource = (key: string) => /^take:[a-f0-9-]{36}:((?:scene|video):\d+|mini|char:[^:]+)$/.exec(key)?.[1];
/** Une proposition refaite ou écartée rejoint les prises de la miniature : après le choix, sa propre tâche n’existe plus. */
export const takeKey = (out: string) => `take:${crypto.randomUUID()}:${out.replace(/^mini:.*/, 'mini')}`;
