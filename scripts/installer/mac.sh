#!/bin/bash
# Installe ou met à jour ClipClap sur un Mac Apple Silicon, sans glisser l'app ni confirmer la sécurité :
#   curl -fsSL https://raw.githubusercontent.com/navidemad/clipclap/main/scripts/installer/mac.sh | bash
# curl ne marque pas le fichier comme venu d'Internet : macOS ouvre l'app sans demander de confirmation.
# Le script lit le canal de mise à jour de l'app, vérifie la taille et l'empreinte SHA-256 du paquet,
# puis remplace ClipClap dans Applications. Tes projets et réglages restent en place.
set -euo pipefail

# Tout est dans une fonction : avec « curl | bash », un téléchargement coupé n'exécute rien.
installer() {
  depot="${CLIPCLAP_DEPOT:-https://github.com/navidemad/clipclap}"
  applications="${CLIPCLAP_APPLICATIONS:-/Applications}"
  app="$applications/ClipClap.app"

  echec() {
    echo "✕ $*" >&2
    exit 1
  }

  [ "$(uname -s)" = Darwin ] || echec "Ce script est pour Mac. Sous Windows, utilise la commande PowerShell."
  [ "$(uname -m)" = arm64 ] || echec "ClipClap demande un Mac Apple Silicon (M1 et suivants)."
  [ -w "$applications" ] || echec "Ton compte ne peut pas écrire dans $applications. Ouvre une session administrateur, puis relance la commande."

  travail="$(mktemp -d)"
  # Le bash de macOS (3.2) sort avec le code 0 quand une variable manque malgré set -u : la sortie échoue
  # tant que la dernière ligne n'est pas atteinte.
  fini=0
  trap 'rm -rf "$travail"; [ "$fini" = 1 ] || exit 1' EXIT

  echo "Recherche de la dernière version…"
  curl -fsSL "$depot/releases/download/canal-coquille/coquille.json" -o "$travail/index.json" || echec "Canal de mise à jour introuvable. Vérifie ta connexion internet."
  # L'index enveloppe son corps signé dans une chaîne JSON : plutil le lit deux fois.
  plutil -extract corps raw -o "$travail/corps.json" "$travail/index.json"
  lire() { plutil -extract "$1" raw -o - "$travail/corps.json"; }
  version="$(lire version)"
  nom="$(lire fichiers.darwin-arm64.nom)"
  taille="$(lire fichiers.darwin-arm64.taille)"
  empreinte="$(lire fichiers.darwin-arm64.sha256)"
  case "$nom" in ClipClap-*-mac-arm64.zip) ;; *) echec "Paquet inattendu dans le canal : $nom" ;; esac

  echo "Téléchargement de ClipClap ${version}…"
  curl -fL --progress-bar "$depot/releases/download/coquille-v$version/$nom" -o "$travail/$nom" || echec "Téléchargement interrompu. Relance la commande."
  [ "$(stat -f %z "$travail/$nom")" = "$taille" ] || echec "Fichier incomplet. Relance la commande."
  [ "$(shasum -a 256 "$travail/$nom" | cut -d' ' -f1)" = "$empreinte" ] || echec "Empreinte différente de celle du canal : rien n'a été installé."

  /usr/bin/ditto -x -k "$travail/$nom" "$travail/app"
  [ -d "$travail/app/ClipClap.app" ] || echec "Archive inattendue : rien n'a été installé."
  /usr/bin/codesign --verify --deep --strict "$travail/app/ClipClap.app" || echec "Signature de l'app invalide : rien n'a été installé."

  # Seule la copie remplacée compte : une autre app nommée ClipClap reste ouverte.
  ouverte() { pgrep -qf "$app/Contents/MacOS/"; }
  if ouverte; then
    echo "Fermeture de ClipClap… Si une génération est en cours, le Studio te demande d'abord de confirmer."
    osascript -e 'tell application id "fr.clipclap.app" to quit' >/dev/null 2>&1 || true
    for _ in $(seq 120); do ouverte || break; sleep 1; done
    if ouverte; then echec "ClipClap est toujours ouvert. Ferme-le, puis relance la commande."; fi
  fi

  # L'ancienne app reste en place jusqu'à ce que la nouvelle soit à sa place.
  rm -rf "$app.ancienne"
  if [ -e "$app" ]; then mv "$app" "$app.ancienne"; fi
  if ! mv "$travail/app/ClipClap.app" "$app"; then
    if [ -e "$app.ancienne" ]; then mv "$app.ancienne" "$app"; fi
    echec "Installation impossible dans $applications. L'ancienne version est conservée."
  fi
  rm -rf "$app.ancienne"

  echo "✓ ClipClap $version est installé dans $applications."
  if [ "${CLIPCLAP_OUVRIR:-1}" = 1 ]; then open "$app"; fi
  fini=1
}

installer
