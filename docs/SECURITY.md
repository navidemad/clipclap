# Sécurité et modèle de menace

**Signaler une faille.** N’en publie pas les détails. Ouvre une [issue](https://github.com/navidemad/clipclap/issues) qui demande
seulement un contact privé. Seule la dernière version publiée est corrigée.

La suite s’adresse à l’agent qui maintient le dépôt : ce qu’on protège, contre qui, et ce qu’on accepte.
Ce fichier est public. N’y décris jamais une faille encore ouverte.

## Contexte

ClipClap est une app de bureau locale, pour une seule personne, sans serveur ni compte. Personne ne s’y connecte à distance.
Seule exception, demandée par un clic : le téléphone du créateur lit un film sur le réseau local, le temps d’un QR code.
Le danger vient de ce qu’elle **lit** (TikTok, réponses des IA, fichiers reçus) et de ce qu’elle **installe** (mises à jour, outils).

## Ce qu’on protège, par ordre d’importance

1. **L’ordinateur** : ne rien exécuter ni écrire hors des dossiers prévus.
2. **Le canal de mise à jour** : une clé de signature volée toucherait tous les utilisateurs.
3. **L’argent et les quotas** : aucune dépense sans accord, aucune scène payée deux fois.
4. **Les accès** : comptes Claude, ChatGPT, Grok et Dreamina, clé Higgsfield, clé et compte TikTok, lien du Radar.
5. **Les films** : ni perdus, ni envoyés ailleurs que vers les services choisis.

## À qui on fait confiance

| Source | Confiance | Conséquence |
|---|---|---|
| Processus principal et moteur Electron | Oui | Ils décident des chemins, des programmes et du réseau. |
| Page du studio | Limitée | Elle affiche du texte extérieur. La coquille vérifie chacun de ses appels. |
| Page TikTok, description, sous-titres | Non | Du texte, jamais du HTML ni une consigne. Seuls les serveurs TikTok sont joints. |
| Réponses des IA | Non | Validées ou échappées avant usage. Une réponse peut suivre une consigne cachée dans la source. |
| Fichiers `.studio`, `.clipclap`, `.studio-local`, relevé du Radar | Non | Contrôlés avant import. Ouvrir un fichier ne lance ni écrasement ni génération. |
| Index de mise à jour et des outils | Si signé | Signature ed25519, puis taille et SHA-256 de chaque fichier. |
| Claude Code, Codex, Grok Build | Limitée | Outils du créateur, lancés avec le minimum de droits. |
| Outil `dreamina-canvas` | Limitée | Programme de ByteDance, lancé sans terminal avec une liste fermée de commandes. Seuls les deux fichiers relevés dans `OUTIL_DREAMINA` se lancent. |

## Protections à conserver

Affaiblir une de ces lignes demande l’accord explicite de l’utilisateur, pas seulement une PR qui passe.

| Menace | Protection | Où | Test |
|---|---|---|---|
| Du texte extérieur devient du code dans la page | `{@html}` réservé à `renderMd()`, CSP sans script externe | `src/lib/text.ts`, `desktop/src/chemins.ts` | `design`, `text` |
| Une injection envoie des données ou quitte l’app | `connect-src` limité à Hugging Face, navigation bloquée, liens `https` ouverts dans le navigateur | `desktop/src/chemins.ts`, `main.ts` | `electron/studio.mjs` |
| Une injection atteint le système | Sandbox, isolation, pas de Node, appels acceptés du seul cadre principal du studio, canaux de la production et vidéos payantes fermés à la fenêtre | `desktop/src/main.ts`, `pont.ts` | `desktop`, `pont-acces` |
| Une page servie par un autre programme reçoit le pont | `bun run app:dev` relaie Vite hors paquet seulement, depuis `127.0.0.1`, où seul le port se règle. Le paquet ignore la variable et garde sa CSP | `portVite`, `adresseVite`, `cspVite` (`desktop/src/chemins.ts`) | `desktop`, `electron/vite.mjs`, `desktop/essai/mise-a-jour.ts` |
| La page vise un fichier ou un programme arbitraire | Chemins relatifs contrôlés, dossier désigné par un identifiant révocable, services dans une liste fermée. Seul le dossier en cours s’écrit. Un dossier choisi auparavant reste lisible, uniquement pour les fichiers que ClipClap y a écrits, au même endroit et de même taille. « Ouvrir le dossier », dans Réglages, n’envoie rien : le bureau ouvre la destination en cours. « Accéder au dossier » ne donne que l’identifiant du film : la coquille calcule le chemin et n’ouvre qu’un dossier situé dans la destination autorisée | `chemins.ts`, `dossiers.ts`, `telechargements.ts`, `comptes.ts` | `desktop`, `desktop-liaison` |
| Une source piégée fait agir l’IA | Claude sans outil, Codex en lecture seule et sans terminal, Grok limité à un appel exact autorisé une fois, aucun serveur MCP | `scripts/acp/agent.mjs`, `grok.mjs` | `acp`, `grok-acp` |
| Une description TikTok glisse une consigne à l’IA qui écrit l’épisode suivant | La demande ne reprend que des mesures et des phrases de ClipClap, jamais un texte lu sur le compte | `src/lib/retoursTikTok.ts` | `liensTikTok`, `transitions` |
| Une clé d’API de la machine est utilisée à l’insu du créateur | Environnement filtré, connexion par abonnement exigée | `scripts/acp/gardes.mjs` | `acp` |
| Une dépense non voulue | Quota et dépassement contrôlés avant envoi, prix confirmé, tentative inscrite avant l’appel. Un accord en crédits ne paie rien chez Higgsfield, un accord en dollars rien chez Dreamina, qui refuse aussi lui-même de dépasser le plafond accepté | `gardes.mjs`, `grok.mjs`, `desktop/src/higgsfield.ts`, `dreamina.ts`, `pont.ts` | `acp`, `grok-acp`, `higgsfield`, `dreamina`, `pont-acces` |
| L’outil de Dreamina est remplacé par un autre programme | Téléchargé au clic sur « Connecter Dreamina » seulement, taille et SHA-256 épinglées dans le code, contrôlées aussi au premier usage de chaque lancement. Ses mises à jour automatiques sont coupées | `desktop/src/dreamina.ts` | `dreamina` |
| Une clé d’entreprise Dreamina de la machine paie à la place du créateur | Variables `DREAMINA_*` retirées de l’environnement, profil `clipclap` séparé | `desktop/src/dreamina.ts` | `dreamina` |
| Le jeton Dreamina fuit | Connexion dans le navigateur. L’outil range le jeton dans le trousseau du système : ni la page, ni `reglages.json`, ni une sauvegarde ne le contiennent | `desktop/src/dreamina.ts` | `dreamina`, `electron/studio.mjs` |
| Le rapport de Debug livre une consigne, un jeton ou le compte Dreamina | Une ligne par commande : son nom, son code, les champs reçus et les phrases d’erreur, sans les valeurs envoyées ni ce que Dreamina cite entre guillemets. Une réponse sur le compte ne donne que ses types. La page ne reçoit que ces lignes, jamais le reste de `journal.log` | `desktop/src/trace-dreamina.ts`, `src/lib/logs/rapport.ts` | `dreamina`, `TroubleshootingLog`, `electron/studio.mjs` |
| La clé Higgsfield ou le lien du Radar fuit | Chiffrés par `safeStorage`, jamais rendus à la page, absents du journal et des sauvegardes. Le rapport de Debug masque en plus clés, jetons, adresses et noms de compte | `higgsfield.ts`, `radar.ts`, `src/lib/logs/rapport.ts` | `higgsfield`, `radar`, `TroubleshootingLog` |
| La clé, le secret ou les jetons TikTok fuient | Chiffrés par `safeStorage` dans `compte-tiktok.json`, un fichier que la page ne peut pas lire et qu’aucune sauvegarde ne prend. Trois droits de lecture demandés, aucun de publication. « Déconnecter » efface le poste, puis révoque l’accès chez TikTok | `desktop/src/compte-tiktok.ts` | `compteTikTok`, `electron/studio.mjs` |
| Une autre page répond à la place de TikTok pendant la connexion | Serveur ouvert au clic sur `127.0.0.1`, port libre, une seule adresse. Hôte exact, `state` de 256 bits et PKCE. Fermé à la réponse, à l’annulation ou après 10 minutes. Un lien de vidéo reçu ne mène qu’à `tiktok.com` | `desktop/src/compte-tiktok.ts`, `src/lib/compteTikTok.ts` | `compteTikTok` |
| Quelqu’un du même Wi-Fi lit ou modifie un film pendant l’envoi vers le téléphone | Serveur ouvert au clic, sur la seule adresse locale. Secret de 128 bits dans le lien, hôte exact, lecture seule, trois adresses fixes. Fermé dès que le créateur quitte l’onglet Publication, le film ou l’app, sinon après 30 minutes | `desktop/src/partage.ts` | `partage` |
| Une archive piégée | Clés, liens et réglages filtrés, jeton de lecture à usage unique | `src/lib/studioArchive.ts`, `backup.ts`, `desktop/src/ouvertures.ts` | `studioArchive`, `backup`, `ouvertures` |
| Une mise à jour falsifiée ou plus ancienne | Index signé, empreintes, retour en arrière refusé | `desktop/src/index-signe.ts`, `mise-a-jour.ts` | `desktop-maj` |
| L’app signée sert à lancer autre chose | Fusibles Electron | `desktop/package.json` | Voir [Distribution](../.agents/rules/distribution.md) |

Seul un lot de planches ou d’images explicitement autorisé peut occuper deux places Codex pour un même film.
Chaque hôte vérifie l’abonnement et l’absence de dépassement payant avant d’envoyer sa consigne. À 10 % de quota
restant ou moins, il refuse un deuxième envoi simultané. Après chaque résultat, il signale au Studio le nombre
d’images permis pour la suite, sans transmettre le compte. Le fichier reçu reste récupérable même à quota épuisé.

L’histoire, les planches, les images et les vidéos partent en relecture chez l’IA déjà choisie sans clic, une fois par version ou par fichier,
comptées dans l’abonnement. Un compte non relié, un arrêt ou une panne bloque tout nouvel envoi automatique. Une relecture ne refait rien.

Sur accord distinct pour ce lot de deux images à la fois, l’atelier peut envoyer à Claude le texte et les
références déjà enregistrées **avant** la validation des images. Une seule rédaction à la fois, sur abonnement
vérifié, sans dépassement payant et avec plus de 10 % sur chaque compteur. Un envoi en attente est marqué
dans le film avant la demande pour éviter toute reprise automatique. La validation des images et la confirmation
du prix restent séparées. Le bureau refuse une création Higgsfield ou Dreamina depuis un lot d’images.

Avant de chiffrer une scène ou un lot payant, le Studio relit localement les prompts enregistrés et décode
les références disponibles. Un fichier nécessaire illisible ou un prompt périmé bloque le devis. Un risque de
cadrage, de texte, de voix, de rythme ou de raccord demande une relecture explicite. Cet accord ne remplace
pas le clic de paiement. Le contrôle ne réécrit rien et ne lance aucune génération.

La confirmation du prix propose une vidéo à la fois par défaut. Pour Happy Wan, le créateur peut autoriser
jusqu’à quatre vidéos indépendantes en parallèle pour ce lot seul. La quatrième place exige que la prochaine
scène prête soit au prix le plus bas du devis confirmé, même si les scènes les moins chères sont déjà terminées.
Une scène plus chère attend une des trois premières places. MAGI-2 et Seedance restent en série. Le bureau refuse
tout nombre incompatible avec le moteur confirmé. Chaque envoi attend l’acceptation du précédent et conserve
son propre prix plafond et son identifiant de reprise. Un échec arrête les nouveaux envois. Jusqu’à trois autres
demandes peuvent déjà être facturées, donc le Studio continue à les suivre. Un arrêt immédiat conserve les
identifiants pour la récupération.

Pour un retour dans un décor stable, le créateur peut choisir dans le devis Happy Wan l’image de départ
de la scène de référence à la place d’une vue de sa vidéo. L’accord ne vaut que pour cette scène et ce lot.
La scène peut alors être facturée avant la fin de la vidéo de référence. L’atelier vérifie le choix avant le lot
et à l’envoi. La reprise conserve cette même référence et vérifie toujours la demande exacte, sans nouvel achat.

Au démarrage et après une production interrompue, l’atelier peut retrouver les résultats déjà demandés.
Il croise le registre local et le film puis vérifie l’empreinte de la consigne et des références dans leur ordre.
Le pont limite la récupération aux identifiants concernés. Codex et Grok lisent leur cache local. Pour une
demande Higgsfield connue, le bureau consulte le statut et télécharge la vidéo terminée par GET. Pour Dreamina,
il lance `operation wait` puis `resource download` avec l’identifiant de la demande, jamais `node run`.
Aucune création, rédaction ou copie vers le dossier de sortie. Le contrôle du média et la validation
manuelle des images restent obligatoires. Une prise existante ou une demande ambiguë reste à vérifier à la main.

## Ce qui sort de l’ordinateur

| Destination | Données |
|---|---|
| Claude, ChatGPT, Grok | Textes et images nécessaires à la demande, par le compte du créateur. Les idées de musique, sur clic, joignent les titres du catalogue et des 50 derniers sons importés. Le texte de publication joint les hashtags communs à plusieurs chaînes du Radar, sans légende ni nom de chaîne |
| Higgsfield, si choisi | Prompt, images de la scène et planches des personnages. Avec la même clé, l’app lit le relevé de consommation du compte. Le film ouvert n’en reçoit que le coût de ses vidéos |
| Dreamina (ByteDance), si choisi | Prompt, images de la scène et planches des personnages, dans un projet « ClipClap » du compte du créateur, où les vidéos restent visibles. L’app y lit l’identifiant du compte, son solde et ses modèles. Au premier « Connecter Dreamina », elle télécharge l’outil officiel depuis `dreamina.capcut.com` |
| TikTok | Le lien demandé, sans compte ni cookie du navigateur. « Chercher des séries » ouvre jusqu’à 80 vidéos du Radar par clic, trois à la fois, en texte seul |
| TikTok, si le créateur relie son compte avec sa propre clé développeur | La clé, le secret et les jetons de cette clé, vers `open.tiktokapis.com`. L’app y lit le nom, le nombre d’abonnés et les compteurs des vidéos publiques, à l’ouverture si le relevé a plus d’une heure, puis toutes les 6 heures. Elle n’envoie aucun film |
| Hugging Face, GitHub | Téléchargement des modèles, des outils et des mises à jour. Aucun film |
| Téléphone sur le même réseau local, au clic sur « Envoyer vers mon téléphone » | Dernier MP4, miniature, titre, description et hashtags de ce film, nom et lien TikTok de la musique choisie. Rien ne passe par Internet. La page n’a qu’un lien extérieur, vers TikTok : la coquille le construit elle-même (`musiqueChoisie`) et le téléphone ne lui transmet pas l’adresse de la page |
| Apify, si le Radar est activé | Lecture d’un relevé par un lien signé |

Aucune télémétrie. Toute destination ou donnée supplémentaire se signale dans la PR et s’ajoute ici.
La transcription reste locale. Le mode de confidentialité de Grok et l’usage des données chez Higgsfield et Dreamina se règlent chez eux :
l’app l’explique, elle ne change jamais ces réglages.

## Risques acceptés

Ne propose pas de garde pour ces cas sans demande.

- **Un attaquant qui contrôle déjà la session ou l’ordinateur.** Il peut lire les films comme n’importe quel fichier.
- **Des projets et sauvegardes non chiffrés.** Le chiffrement du disque relève du système. Le guide prévient pour les sauvegardes.
  Les textes d’un film supprimé restent dans les copies de `secours/` jusqu’à leur remplacement, cinq jours d’utilisation plus tard,
  et sans limite dans un fichier abîmé mis de côté.
  Les originaux restent sur le disque pour ces copies. Sur demande, le moteur mesure les fichiers ordinaires
  de `originaux/` et ne renvoie au Studio que deux tailles, le total et la part sans lien avec les projets actuels.
  Aucune suppression ne découle de ce bilan.
- **Une source piégée qui dégrade le scénario.** Sans outil, l’IA ne peut que mal écrire. Le créateur relit avant de produire.
- **Un service IA compromis ou qui conserve ses données.** Le créateur choisit ses fournisseurs.
- **Un envoi vers le téléphone sans chiffrement.** Un certificat valable n’existe pas pour une adresse locale. Quelqu’un qui capte le trafic
  du même Wi-Fi pendant l’envoi peut voir le lien et le film, que le créateur s’apprête à publier.
- **Une première installation qui repose sur GitHub.** Le script PowerShell vérifie la taille et l’empreinte, pas la signature.
  L’app contrôle ensuite la signature à chaque mise à jour.
- **Un poste de développement qui sert ses sources.** Pendant `bun run app:dev`, comme avec `bun run dev`, tout programme du poste peut lire
  les sources sur le port de Vite, et la page peut lire les fichiers du dépôt que Vite sert. Rien n’écoute hors de `127.0.0.1`.
- **Un usage abusif par le créateur lui-même.** Il est seul sur sa machine : pas de rôles, de limites de débit ni de journal d’audit.

## Décider vite

- **Une donnée vient de l’extérieur** : la valider une fois, à l’entrée, côté bureau si elle touche au disque, au réseau ou à un programme.
  Ne pas répéter le contrôle à chaque étage.
- **Un contrôle de compte ou de prix est incomplet** : ne pas envoyer.
- **Un appel est ajouté à `window.studio`** : le déclarer dans `contrat.ts`, valider ses arguments et tester le refus.
- **Un secret est ajouté** : `safeStorage`, jamais rendu à la page, ni écrit dans le journal, une sauvegarde ou une fixture.
- **Une clé de signature, `publier.yml` ou `cles.ts` est concerné** : s’arrêter et demander.
