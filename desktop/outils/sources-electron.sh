#!/usr/bin/env bash
# FFmpeg de lecture, chargé dynamiquement par Electron. Les exécutables de montage ont leur propre recette.
set -euo pipefail
version=46.0.0-beta.4
chromium=160.0.8195.20
revision=69fcec9338cdd9f1c48ee80851c2edbb337328b7
arbre=7514fc3ba211f15e34a79b1782a165150b5266b8
test "$(node -p "require('./desktop/package.json').devDependencies.electron")" = "$version"
racine=$(pwd)
sortie=${1:?dossier de sortie neuf}
mkdir "$sortie"
cd "$sortie"
mkdir avis
travail=$(mktemp -d)
trap 'rm -r -- "$travail"' EXIT

# Les dates de l'archive Gitiles varient. L'arbre Git authentifie aussi les chemins et les modes.
electron="https://raw.githubusercontent.com/electron/electron/v$version"
telecharger() { curl --fail --silent --show-error --location --proto '=https' --retry 4 --max-time 300 "$1" -o "$2"; }
telecharger "$electron/DEPS" DEPS.electron
telecharger "https://raw.githubusercontent.com/chromium/chromium/$chromium/DEPS" DEPS.chromium
grep -A1 "'chromium_version':" DEPS.electron | grep -F "'$chromium'"
grep -F "'ffmpeg_revision': '$revision'" DEPS.chromium
telecharger "$electron/patches/ffmpeg/.patches" serie
test "$(cat serie)" = link_with_loader_path.patch
telecharger "$electron/patches/ffmpeg/link_with_loader_path.patch" link_with_loader_path.patch
echo "023b89649d60c213747fbd6498eda26d06ce6e21f6f4ecf78b2affbf69a93aec  link_with_loader_path.patch" | shasum -a 256 -c -
telecharger "https://chromium.googlesource.com/chromium/third_party/ffmpeg/+archive/$revision.tar.gz" "$travail/code.tar.gz"
git init -q --object-format=sha1 "$travail/code"
tar xzf "$travail/code.tar.gz" -C "$travail/code"
git -C "$travail/code" -c core.autocrlf=false add -f -A
test "$(git -C "$travail/code" write-tree)" = "$arbre"
git -C "$travail/code" apply --check "$PWD/link_with_loader_path.patch"
git -C "$travail/code" archive --prefix=ffmpeg/ "$arbre" | tar xf -
for cible in mac/arm64 mac/x64 win/x64; do
  h="ffmpeg/chromium/config/Chrome/$cible/config.h"
  grep -Fx '#define FFMPEG_LICENSE "LGPL version 2.1 or later"' "$h"
  grep -Fx '#define CONFIG_NONFREE 0' "$h"
done
cp ffmpeg/{COPYING.LGPLv2.1,CREDITS.chromium} "$racine/desktop/outils/FFmpeg.txt" avis/
cp "$racine/desktop/outils/sources-electron.sh" .
tar czf "sources-ffmpeg-electron-$version.tar.gz" ffmpeg avis DEPS.* serie link_with_loader_path.patch sources-electron.sh
