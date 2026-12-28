---
paths:
  - "src/lib/{db,indexed,backup,studioArchive,studioTransfer,settings.svelte}.ts"
  - "src/lib/platform/projets.ts"
  - "desktop/src/{donnees,dossiers,stockage}.ts"
  - "desktop/src/moteur/{base,bibliotheque,originaux,secours,service}.ts"
  - "test/{backup,db,studioArchive}.test.js"
---

# Projets, profils et archives

- Le dossier de données s'appelle `ClipClap` (Application Support sous Mac, `%LOCALAPPDATA%` sous Windows).
  Vérifié le 16 décembre 2026, `desktop/src/donnees.ts` renomme au premier lancement l'ancien `Studio local app`
  (nom d'avant ClipClap). Les médias y sont rangés par chemin relatif et la liaison recrée son lien quand les chemins changent.
- Depuis le passage à ClipClap (`productName`, `appId` `fr.clipclap.app`, `ClipClap.app`, fichiers `ClipClap-<version>-…`),
  les versions « Studio local » déjà installées ne se mettent plus à jour seules : `preparerMac` refuse un autre nom de bundle
  ou d'identifiant. Seule la base IndexedDB `studio-local` garde l'ancien nom : c'est celle des anciens profils, que
  `src/lib/db.ts` copie une fois dans SQLite.
- Les sauvegardes s’écrivent en `.clipclap` au format `clipclap/1`.
  L’extension `.studio-local` et le format `studio-local/1` se restaurent toujours.
- Une donnée ajoutée à `PkgState` ou à `StoredPkg` se classe dans `REGLES_ETAT` ou `REGLES_FILM` (`src/lib/backup.ts`) : gardée avec
  son contrôle de lecture, ou exclue avec la raison. Sans règle, `bun run check` échoue (vérifié le 24 décembre 2026). La sauvegarde
  complète `.clipclap` garde tout par défaut et contrôle dans `portable()`.
- Une sauvegarde `.studio` porte l’heure (`at`) de chaque fichier. La `source` d’un prompt Higgsfield contient ces heures :
  sans elles, tout prompt restauré paraît périmé et le prochain lot le réécrit, corrections comprises (vérifié le 23 décembre 2026).
  Une donnée ajoutée à `sourceMagi` doit donc aussi revenir à l’identique dans `restore`.

## Migration des projets (vérifié le 16 décembre 2026)

- Sous Electron, `src/lib/db.ts` copie une seule fois les magasins `pkgs`, `media`, `state` depuis IndexedDB au démarrage.
  Après bascule, `studio.sqlite` fait foi. L’ancienne base reste intacte. L’aperçu web garde son stockage IndexedDB.
  La migration locale préserve les demandes à récupérer. Une restauration portable les retire.
- Vérifié le 27 décembre 2026, les bases sont en mode WAL avec 5 s d’attente (`base.ts`). Sans lui, un script qui lisait
  `studio.sqlite` faisait échouer l’écriture suivante (`database is locked`) et le moteur s’arrêtait, relances comprises.
  Un profil passe en WAL à sa première ouverture. Une copie à la main prend aussi `studio.sqlite-wal`, qui contient les dernières écritures.
  L’erreur qui arrête le moteur est dans `journal.log`, ligne « Erreur du moteur ».
- Vérifié le 27 décembre 2026 sur un volume plein, une écriture refusée n’arrête plus le moteur (`service.ts`). Une génération terminée
  garde son résultat et réessaie toutes les 5 s. SQLite signale le manque de place par son code 13, jamais par `ENOSPC` : passer par `raison()`.
  `fullfsync` coûte 4 ms par enregistrement sous Mac. Sans lui, une coupure de courant peut effacer la dernière tentative inscrite.
- Depuis le 27 décembre 2026, `secours.ts` garde une copie de `studio.sqlite` par jour d’utilisation, cinq au plus, dans `secours/`.
  La base est contrôlée (`quick_check`) à l’ouverture, car SQLite ouvre un fichier abîmé sans erreur. Une base abîmée ou absente
  fait échouer `active` et ne répond jamais `false` : la page recopierait les anciens projets IndexedDB par-dessus.
  La restauration demande un clic, écarte l’ancien fichier avec ses `-wal` et `-shm`, et refuse d’agir si les projets s’ouvrent.
  Les copies s’appuient sur `originaux/`, que rien ne nettoie : tout futur nettoyage doit aussi lire leurs références.
- Dans les essais de migration, comparer les noms, dates et octets des fichiers. Pour vérifier le remplacement
  d’une image, comparer deux propriétés `img.src`. L’attribut relatif `/media/…` diffère de la propriété absolue dès le départ.

## Migration entre installations

Vérifié en décembre 2026 dans Chromium avec deux identifiants d’extension distincts.

- Un média IndexedDB peut être un `File`. Sa conversion en tranche de `Blob` conserve les octets mais perd le nom et la date. Les conserver dans l’index de la sauvegarde et les rétablir à la lecture.
- Le test de migration de `test/parcours/ecrans/sauvegarde.mjs` supprime l’archive avant la reprise des réglages. Garder cette étape pour détecter les références au fichier source et comparer les données des deux profils après redémarrage.
- Lors d’un ajout à `window.studio.stockage`, vérifier si la clé doit rejoindre `preferences` dans `src/lib/studioArchive.ts`. Les identifiants de téléchargement, onglets, autorisations de dossier, comptes vérifiés (`comptes`) et largeur de la barre latérale (`rail`) restent propres au profil.
- Vérifié le 24 décembre 2026, une ligne du journal suffit à faire refuser la restauration (`canRestore`). Un contrôle lancé sans clic
  sur un profil neuf ne doit donc rien écrire, ni au journal ni dans `preferences`.
