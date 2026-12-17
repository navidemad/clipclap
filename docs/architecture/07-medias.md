# 07 · Découpler la transcription et mesurer les traitements locaux

**Contexte.** Whisper fonctionne en WebAssembly dans un worker de la page. Un essai WebGPU a produit
du texte incohérent sans erreur technique. Une mesure de vitesse seule ne justifie pas un changement de moteur.

**Décision.** Le moteur de production possède les tâches, la progression, les résultats et l’annulation.
Pour la référence WASM, héberger le worker dans un contexte Chromium dédié à la transcription,
indépendant de la fenêtre principale et sans accès aux commandes privilégiées.
Comparer cette solution à Whisper natif sur les mêmes extraits français et les mêmes modèles lorsque disponibles.
Pour les images clés et les raccords, comparer FFmpeg à l’extraction existante sur les mêmes instants vidéo.

**Sortie.** Mesurer durée, pic mémoire, erreurs de transcription et décalage temporel sur un corpus versionné
ou reproductible. Publier les mesures par système et les écarts de qualité. Vérifier le premier téléchargement,
la reprise hors ligne depuis le cache, la fermeture de fenêtre, l’annulation et la conservation du dernier texte valide.
Tester une vidéo longue sans charger son contenu intégral dans l’interface.

**Repli.** Conserver WASM et l’extracteur validé si le gain mesuré ne compense pas une régression.
La décision justifiée de garder un moteur existant clôt la comparaison.

## Mesures du 16 décembre 2026

Le [rapport de la PR #26](https://github.com/navidemad/studio-tiktok/actions/runs/49712526885)
porte sur le commit `7435473`. Rejouer le workflow sur une branche avec l’option `mesures`.
Les temps ci-dessous viennent d’un passage par configuration. Ils ne prédisent pas le débit en production.

### Voix

La [source commune](../../test/fixtures/voix-fr.mp3) contient deux phrases de synthèse meSpeak 2.0.2
en français, à la vitesse 145, séparées par du silence. Le second bloc commence à 5 s.
Lors de ces mesures, le [test Electron](../../test/electron/transcription.mjs) utilisait Whisper Base quantifié en WASM. Il teste désormais Qwen3-ASR 1.7B via llama.cpp avec et sans réseau.
Il détruit la fenêtre pendant le premier passage puis redémarre avec résolution réseau bloquée.
Le texte et les marques temporelles doivent rester identiques.

| Plateforme et moteur | Premier passage | Hors ligne | Pic du premier passage | Pic hors ligne | Erreurs sur 13 mots | Début du second segment |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mac arm64 CI, WASM | 14 304 ms | 9 383 ms | 1 109 776 Kio | 1 240 848 Kio | 16 | 5 s |
| Windows x64 CI, WASM | 7 581 ms | 6 709 ms | 1 006 904 Kio | 977 056 Kio | 16 | 5 s |
| Mac arm64 local, WASM | 6 861 ms | 2 784 ms | 1 317 536 Kio | 1 239 168 Kio | 16 | 5 s |
| Mac arm64 local, whisper.cpp | — | 2 540 ms | — | 320 339 968 octets | 2 | 5 s |
| Windows x64 CI, whisper.cpp | — | 3 592 ms | — | 244 224 000 octets | 2 | 5 s |

Compter les insertions, suppressions et substitutions par distance de Levenshtein entre mots.
Ignorer la casse et la ponctuation, unifier les apostrophes et garder « aujourd’hui » en un mot.
La sortie WASM contient 19 mots, avec assez d’insertions pour dépasser 100 % d’erreur.
La sortie native remplace « Aujourd’hui » par « Bonjour et ». Le résultat natif est meilleur sur cet extrait.

Le premier passage WASM comprend le téléchargement. Les pics additionnent les tailles résidentes
des processus Chromium de type `Tab`, échantillonnées toutes les 150 ms. Le CLI utilise un modèle déjà
présent et une entrée décodée en WAV mono 16 kHz. Mesurer son propre pic avec `/usr/bin/time -l`
sur Mac ou `PeakWorkingSet64` sur Windows. Les périmètres mémoire et les chronomètres diffèrent.
La durée native est celle rapportée par Whisper sur Mac et celle du processus sur Windows.

Pour reproduire le contrôle natif, utiliser le [script Windows](../../desktop/essai/whisper.ps1)
avec whisper.cpp b5907. Sur Mac, utiliser whisper-cli 1.9.5_2, le même `ggml-base-q8_0.bin`
contrôlé par SHA-256 et les options `-ng -t 1 -l fr -oj`. Comparer les transcriptions sur le même MP3 décodé.
La quantification et les implémentations du décodage peuvent différer.

Un deuxième contrôle local sur Mac utilise les mêmes phrases, synthétisées séparément par
`say -v Thomas -r 150`, complétées à 5 s chacune puis concaténées en MP3 mono 16 kHz à 48 kbit/s.
Passer ce fichier dans `STUDIO_CORPUS` avec `STUDIO_VOIX=1`. Les deux moteurs reconnaissent les 13 mots.
WASM commence le second segment à 2,24 s (2,76 s d’avance) et le CLI à 2 s (3 s d’avance).
En cache, WASM prend 2 770 ms et 1 239 248 Kio, le CLI 2 899 ms et 321 486 848 octets.

**Décision.** Conserver le moteur WASM isolé. Le résultat sur meSpeak justifie une suite sur des voix humaines
avec accents, bruits et pauses annotées avant de distribuer un autre modèle ou binaire. Les deux voix de synthèse
ne suffisent pas à valider un changement général de moteur. Garder la correction manuelle des timings.
WebGPU reste désactivé.

### Images clés et raccord

Le [test vidéo](../../test/electron/medias.mjs) génère 600 s à 5 images/s en 180 × 320.
Après rechargement, il interdit un téléchargement intégral via `fetch` dans la page puis compare les niveaux
de gris aux six positions choisies par le Studio et au raccord à 90 % de la durée. L’écart admis est de 4 sur 255.

| Plateforme | Chromium | Sept processus FFmpeg | Écart maximal |
| --- | ---: | ---: | ---: |
| Mac arm64 CI | 1 465 ms | 255 ms | 0 |
| Windows x64 CI | 133 ms | 244 ms | 3 |
| Mac arm64 local | 53 ms | 118 ms | 0 |

Les chronomètres incluent des tâches différentes. Chromium crée les images du Studio, FFmpeg lit un pixel
par invocation. Le gain change de sens selon la machine. Conserver la lecture des médias par URL interne
et l’extracteur actuel. Ces aplats vérifient la position temporelle, sans mesurer la qualité visuelle d’une scène réelle.
