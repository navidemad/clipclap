#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-or-later
# Sur un Mac Apple Silicon (Xcode, pkg-config, nasm) ou Ubuntu (Windows via MinGW).
# Voir NOTICE.txt. Relancer depuis le dossier sources livré pour compiler sans réseau.
set -euo pipefail
cible=${1:?darwin-arm64, darwin-x64 ou win32-x64}
ici=$(cd "$(dirname "$0")" && pwd)
mkdir "${2:?dossier de sortie neuf}"
dest=$(cd "$2" && pwd)
src="$dest/sources"
lic="$dest/licences"
mkdir "$src" "$lic"
cp "$ici"/{construire.sh,sources.txt,NOTICE.txt,unicode.txt} "$src/"
travail=$(mktemp -d)
trap 'rm -r -- "$travail"' EXIT
cd "$travail"
prefix="$travail/prefix"
jobs=${JOBS:-4}
mkdir -p "$prefix"/{include,lib}
while read -r sha nom url; do
  if [[ -f "$ici/$nom" ]]; then
    cp "$ici/$nom" "$src/$nom"
  else
    curl -fsSL --retry 4 --max-time 300 --proto '=https' "$url" -o "$src/$nom"
  fi
  echo "$sha  $src/$nom" | shasum -a 256 -c -
  mkdir "${nom%%.*}"
  tar xf "$src/$nom" --strip-components=1 -C "${nom%%.*}"
done < "$src/sources.txt"

cp "$ici"/unicode.txt "$lic/"
cp harfbuzz/src/ms-use/COPYING "$lic/harfbuzz-ms-use.txt"
cp freetype/src/bdf/README "$lic/bdf.txt"
cp freetype/src/pcf/README "$lic/pcf.txt"
for lib in x86inc libyuv nalloc; do cp "libvpx/third_party/$lib/LICENSE" "$lic/$lib.txt"; done
cp ffmpeg/COPYING.* ffmpeg/LICENSE.md "$lic/"
cp x264/COPYING "$lic/x264.txt"
cp freetype/LICENSE.TXT "$lic/freetype.txt"
cp freetype/docs/{FTL,GPLv2}.TXT "$lic/"
cp fribidi/COPYING "$lic/fribidi.txt"
cp harfbuzz/COPYING "$lic/harfbuzz.txt"
cp libass/COPYING "$lic/libass.txt"
cp libvpx/LICENSE "$lic/libvpx.txt"
cp libvpx/PATENTS "$lic/"
cp zlib/LICENSE "$lic/zlib.txt"

export PKG_CONFIG_PATH= PKG_CONFIG_LIBDIR="$prefix/lib/pkgconfig"
export LC_ALL=C
exe=
case "$cible" in
  darwin-arm64|darwin-x64)
    cpu=arm64
    if [[ $cible == darwin-x64 ]]; then cpu=x86_64; fi
    system=darwin
    export MACOSX_DEPLOYMENT_TARGET=12.0
    export CC=clang CXX=clang++ AR=ar CFLAGS="-arch $cpu" CXXFLAGS="-arch $cpu" LDFLAGS="-arch $cpu"
    extra=("--host=$cpu-apple-darwin")
    ff=(--cc=clang --arch="$cpu" --target-os=darwin --extra-libs=-lc++)
    font=coretext
    ;;
  win32-x64)
    cpu=x86_64
    system=windows
    exe=.exe
    pre=x86_64-w64-mingw32-
    export CROSS_PREFIX="$pre"
    export CC="${pre}gcc" CXX="${pre}g++" AR="${pre}ar" CFLAGS= CXXFLAGS= LDFLAGS=-static
    extra=(--host=x86_64-w64-mingw32 --cross-prefix="$pre")
    ff=(--target-os=mingw32 --arch=x86_64 --cross-prefix="$pre" --extra-libs=-lstdc++)
    font=directwrite
    ;;
  *) exit 2 ;;
esac
cat > cross.ini <<EOF
[binaries]
c = '$CC'
cpp = '$CXX'
ar = '$AR'
windres = '${pre:-}windres'
pkg-config = 'pkg-config'
[host_machine]
system = '$system'
cpu_family = '${cpu/arm64/aarch64}'
cpu = '${cpu/arm64/aarch64}'
endian = 'little'
[properties]
needs_exe_wrapper = true
pkg_config_libdir = '$PKG_CONFIG_LIBDIR'
EOF

meson_lib() {
  local lib=$1
  shift
  meson setup --cross-file cross.ini --prefix="$prefix" --libdir=lib --buildtype=release \
    --default-library=static --wrap-mode=nodownload -Dauto_features=disabled "$@" "obj-$lib" "$lib"
  ninja -C "obj-$lib" -j "$jobs" install
}
meson_lib freetype -Dharfbuzz=disabled -Dzlib=internal
meson_lib fribidi -Ddocs=false -Dbin=false -Dtests=false
meson_lib harfbuzz -Dtests=disabled -Dutilities=disabled -Dsubset=disabled -Draster=disabled -Dgpu=disabled -Dvector=disabled
meson_lib libass -D"$font"=enabled

(cd zlib && ./configure --prefix="$prefix" --static && make -j "$jobs" install)
(cd x264 && ./configure --prefix="$prefix" "${extra[@]}" --enable-static --disable-cli --disable-lavf --disable-swscale &&
  make -j "$jobs" install)
# libvpx utilise CROSS pour l’éditeur de liens, même si CC est déjà défini.
(cd libvpx && CROSS="${pre:-}" LD="$CC" ./configure --target=generic-gnu --prefix="$prefix" --disable-examples --disable-tools \
  --disable-unit-tests --disable-docs --disable-vp8 --disable-vp9-decoder --disable-webm-io --disable-libyuv || { tail -60 config.log; exit 1; }
  make -j "$jobs" install)

cd ffmpeg
./configure --prefix="$prefix" "${ff[@]}" --enable-cross-compile --disable-autodetect --pkg-config=pkg-config \
  --pkg-config-flags=--static --extra-cflags="$CFLAGS -I$prefix/include" --extra-ldflags="$LDFLAGS -L$prefix/lib" \
  --enable-static --disable-shared --disable-doc --disable-debug --disable-ffplay --disable-network \
  --enable-gpl --enable-version3 --enable-libx264 --enable-libvpx --enable-libass --enable-zlib \
  --disable-everything --enable-protocol=file,pipe --enable-indev=lavfi \
  --enable-encoder=libx264,libvpx_vp9,aac,pcm_s16le,rawvideo,wrapped_avframe,movtext \
  --enable-decoder=h264,hevc,vp8,vp9,mpeg4,mjpeg,rawvideo,wrapped_avframe,flac,alac,vorbis,opus,aac,mp3,mp3float,pcm_*,srt,subrip,movtext \
  --enable-parsers --enable-bsfs --enable-muxer=mp4,mov,webm,wav,pcm_s16le,rawvideo,null \
  --enable-demuxer=mov,matroska,concat,wav,mp3,aac,srt --enable-filters || { tail -60 ffbuild/config.log; exit 1; }
grep -Fx '#define CONFIG_NONFREE 0' config.h
grep -Fx '#define CONFIG_GPLV3 1' config.h
grep -Fx '#define CONFIG_LIBFDK_AAC 0' config.h
grep -Fx '#define CONFIG_SUBTITLES_FILTER 1' config_components.h
cp ffbuild/config.mak config.h config_components.h "$src/"
for p in ffmpeg ffprobe; do
  make -j "$jobs" "$p$exe"
  if [[ $system == darwin ]]; then
    lipo "$p" -verify_arch "$cpu"
    otool -L "$p" | awk 'NR > 1 && $1 !~ /^\/(System\/Library|usr\/lib)\// { print; exit 1 }'
  else
    "${pre}objdump" -p "$p$exe" | grep 'DLL Name:' > "$src/$p-dll.txt"
    if grep -Ei 'lib(winpthread|gcc|stdc|ssp)|zlib' "$src/$p-dll.txt"; then exit 1; fi
  fi
  cp "$p$exe" "$dest/"
done
cd "$dest"
shasum -a 256 ffmpeg* ffprobe* sources/* licences/* > SHA256SUMS
