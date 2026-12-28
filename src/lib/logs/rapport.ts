import type { Entry } from '../feedback.svelte';

/* Rapport à envoyer au développeur. Il quitte l'ordinateur : rien n'y nomme une personne ni n'y ouvre un accès. */

const MASQUES: [RegExp, string][] = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[adresse masquée]'],
  // Un message du système cite le dossier de la session, donc le nom de la personne.
  [/(\/Users\/|\/home\/|[A-Z]:\\Users\\)[^/\\\n]+/gi, '$1[nom masqué]'],
  [/\b(Bearer|Basic|Key)\s+[\w.~+/=:-]{8,}/gi, '$1 [accès masqué]'],
  [/([?&#](?:[\w-]*(?:token|key|secret|signature|sig|code|auth)[\w-]*)=)[^&\s]+/gi, '$1[accès masqué]'],
  [/\b(?:sk|pk|xai|ghp|gho|apify_api|eyJ)[-_.\w]{12,}/g, '[accès masqué]'],
  // Clé Higgsfield (identifiant et secret), jeton ou empreinte : une longue suite avec des chiffres.
  [/\b(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{24,}\b/gi, '[accès masqué]'],
  [/(^|[\s(«"'])@[\w.]{2,}/g, '$1@[compte masqué]'],
];
export const masquer = (texte: string) => MASQUES.reduce((t, [motif, par]) => t.replace(motif, par), texte);

const date = (at: number) => new Date(at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'medium' });

/** L'installation d'abord, puis les échanges techniques avec Dreamina, puis le journal complet, du plus récent au plus ancien. */
export function rapport(infos: Record<string, string>, entries: Entry[], maintenant = Date.now(), dreamina: string[] = []) {
  return masquer(
    [
      `Rapport ClipClap du ${date(maintenant)}`,
      ...Object.entries(infos).map(([nom, valeur]) => `${nom} : ${valeur}`),
      ...(dreamina.length ? ['', `Dreamina · ${dreamina.length} dernières commandes, la plus récente en bas`, ...dreamina] : []),
      '',
      `Journal · ${entries.length} ligne${entries.length > 1 ? 's' : ''}, dont ${entries.filter((e) => e.error).length} en erreur`,
      ...entries.map((e) => `[${date(e.at)}] [${e.error ? 'ERREUR' : 'INFO'}] ${e.text}`),
    ].join('\n'),
  );
}
