// Ne jamais laisser une sauvegarde désigner un fichier actif comme prise supprimable.
export const takeSource = (key: string) => /^take:[a-f0-9-]{36}:((?:scene|video):\d+)$/.exec(key)?.[1];
export const takeKey = (out: string) => `take:${crypto.randomUUID()}:${out}`;
