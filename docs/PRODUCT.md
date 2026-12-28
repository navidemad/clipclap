# Principes produit

Ce document sert à trancher quand le code et la demande laissent plusieurs réponses possibles. Le fonctionnement est dans
[AGENTS.md](../AGENTS.md), l’apparence et les textes dans [DESIGN.md](../DESIGN.md), les risques dans [SECURITY.md](SECURITY.md).

## Pour qui

Un créateur seul, pressé, non développeur, sur son ordinateur. Il refait une vidéo TikTok qui marche avec des personnages IA.
Il passe l’essentiel de son temps à surveiller une file de générations lentes et à réparer ce qui rate.

La réussite, c’est un MP4 qu’il a envie de publier, obtenu sans perdre une génération ni comprendre la technique.

## Principes

Dans l’ordre : en cas de conflit, le premier l’emporte.

1. **Ne jamais perdre un travail.** Un film, une prise ou un réglage survit à une fermeture, une panne et une mise à jour.
   La prise précédente reste jusqu’à ce que la nouvelle soit enregistrée. Les anciennes sauvegardes s’ouvrent toujours.
2. **Ne jamais dépenser sans accord.** Les abonnements d’abord, sans dépassement payant. Un moteur payant affiche son prix
   et attend un clic. Un prix illisible bloque l’envoi, il ne vaut pas zéro.
3. **Récupérer avant de relancer.** Une demande sans réponse est « incertaine », pas « échouée » : elle a peut-être abouti et
   compté dans le quota. Chercher d’abord le résultat. Seul le créateur décide de renvoyer.
4. **Le créateur choisit, l’app exécute.** Il relit le scénario et valide les images avant les vidéos. L’app ne change jamais
   d’IA ou de moteur à sa place, même après un échec. Une tendance du Radar suggère, elle ne lance rien.
5. **L’IA règle, le créateur juge.** Calage, raccords, prompts, vérifications, musique : l’IA propose un résultat et le contrôle
   d’abord. Le créateur l’accepte ou dit ce qui le gêne avec ses mots. Un réglage technique reste accessible, replié,
   mais n’est jamais une étape à remplir. Ce principe ne passe pas avant le 2 ni le 4 : l’accord et le choix restent au créateur.
6. **Dire ce qui est vrai.** Une mesure absente s’affiche comme inconnue. Une erreur dit ce qui s’est passé et quoi faire.
   « Prêt » veut dire vérifié.
7. **Toujours une sortie manuelle.** Si TikTok ou une IA bloque, il peut déposer un MP4, une image ou un scénario et continuer.
8. **S’inspirer, pas recopier.** La source donne une histoire ou ses ressorts. Les personnages, images et voix du film sont créés pour lui.

## Ce que ClipClap ne fait pas

| Non | Pourquoi |
|---|---|
| Serveur, compte ClipClap, synchronisation | Les films restent chez le créateur et l’app n’a pas de service à maintenir. |
| Travail à plusieurs sur un film | Un seul utilisateur. Le fichier `.studio` suffit pour transférer une copie. |
| Téléphone, tablette, petite fenêtre, thème clair | L’app se juge agrandie, sur ordinateur, en sombre. |
| Publication automatique sur TikTok | Le créateur regarde son film, ajoute la musique et publie lui-même. |
| Achat de crédits ou recharge à sa place | Voir le principe 2. |
| Logiciel de montage généraliste | Le montage règle ce que la génération laisse à corriger : coupes, voix, sous-titres. |

Une demande qui contredit une ligne de ce tableau se discute avec l’utilisateur avant d’être codée.

## Avant d’ajouter une fonction

- À quelle étape du film sert-elle ? Sans réponse, elle n’a pas sa place dans le parcours.
- Que voit le créateur si elle échoue au milieu, ou s’il ferme l’app ?
- Peut-elle consommer du quota ou de l’argent ? Où le dit-elle, et avant quel clic ?
- Un bon choix par défaut, ou une proposition de l’IA, peut-il remplacer un nouveau réglage ?
