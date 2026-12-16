---
name: studio-contrat-package
description: Modifier le metaprompt envoyé à ChatGPT (src/public/metaprompt.txt), le format du package ou son lecteur (src/lib/parse.ts) sans casser le contrat entre les deux. À utiliser pour toute modification de metaprompt.txt, de parse.ts, de packageComplete / previewPackage, des sous-titres (buildSrt, repliques) ou des fixtures de test/fixtures.
---

# Contrat entre le metaprompt et le lecteur de package

ChatGPT écrit le package en suivant `src/public/metaprompt.txt` ; le studio le lit avec `src/lib/parse.ts`.
Si les deux divergent, la production part sans planche, les sous-titres affichent des indications de jeu, ou
le Studio envoie « SUITE » en boucle à ChatGPT. Rien ne plante : le film est juste faux.

## Où est le contrat

- Metaprompt, section « 🧩 TITRES DU PACKAGE » et RULE 115 : les titres exacts que lit le studio
  (`# HISTOIRE`, `## PERSONNAGES DE RÉFÉRENCE` puis un `##` par personnage avec sa ligne « PLANCHE DE RÉFÉRENCE »,
  `## SCÈNE [N] — … — [n] secondes`, `### PROMPT IMAGE`, `### Version …`, `## MINIATURE`) et la dernière ligne
  `[FIN DU PACKAGE]`, absente d'une réponse coupée. `GEN_MSG` dans `draft.svelte.ts` les rappelle à ChatGPT.
- `parse.ts` : `parsePackage`, `mdToHtml` / `looksMd` (Markdown collé), `packageComplete` (scènes 1..N complètes,
  nombre annoncé atteint, fin visible), `previewPackage` (aperçu avant import), `repliques` et `buildSrt` (sous-titres).
- `draft.svelte.ts` : le message de génération (`GEN_MSG`) et la boucle SUITE, qui s'arrête quand `packageComplete`
  est vrai ou quand une SUITE n'apporte rien.
- Tests : `test/parse.test.js`, `test/metaprompt.test.js`, `test/srt.test.js`, `test/refs.test.js` ; fixtures dans
  `test/fixtures/` (`conforme.md` et variantes).

## Marche à suivre

1. Change le metaprompt **et** le lecteur dans la même PR, jamais l'un sans l'autre.
2. Ajoute ou adapte une fixture qui montre le nouveau format, et un test qui dit pourquoi il compte
   (« sans ce titre, les planches partent sans référence »). Vérifie que le test échoue avec l'ancien code.
3. Garde la lecture des anciens packages (projets déjà importés, packages écrits à la main) : un titre ancien reste
   reconnu, ou la PR dit ce qui ne l'est plus.
4. `metaprompt.txt` n'existe qu'en un exemplaire (`test/sources.test.js`) : pas de copie ailleurs dans le dépôt.
   `Metaprompt_V8_BIS.txt` à la racine est la version manuelle, à ne modifier que si on le demande.
5. Texte du metaprompt : il est lu par ChatGPT, pas par l'utilisateur. Garde son ton et sa numérotation (RULE n) ;
   un renvoi « voir … » doit pointer vers une section qui existe encore. Il ne sert que le mode 3 (refaire une vidéo
   virale) : `test/metaprompt.test.js` échoue si une consigne des modes 1 et 2 revient.
6. Pendant les retouches, cible les fichiers concernés parmi `test/parse.test.js`, `test/metaprompt.test.js`,
   `test/srt.test.js`, `test/refs.test.js` et `test/sources.test.js`. Exemple : `bun run test test/parse.test.js test/metaprompt.test.js`.
   Avant envoi, suis `studio-livrer-version` une seule fois, montage compris si le découpage change.
   Si tu n’as pas essayé un vrai package écrit par ChatGPT avec le nouveau metaprompt, indique-le en « Pas vérifié ».
