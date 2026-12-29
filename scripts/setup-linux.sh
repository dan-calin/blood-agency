#!/usr/bin/env bash
# Source from build.sh. All downloaded components live under .tools/.
set -euo pipefail
[[ $(uname -m) == x86_64 && $(uname -s) == Linux ]] || { echo "Requires Linux x86_64" >&2; exit 1; }
mkdir -p .tools/browser
download() {
  local url="$1" dest="$2" digest="$3"
  if [[ -f "$dest" ]] && echo "$digest  $dest" | sha256sum -c --status -; then return; fi
  curl -q -fsSL --max-time 300 --retry 2 --proto '=https' --proto-redir '=https' -o "$dest.part" "$url"
  echo "$digest  $dest.part" | sha256sum -c -
  mv -f -- "$dest.part" "$dest"
}
if [[ -x .tools/blood-linux/blood ]]; then export PATH="$PWD/.tools/blood-linux:$PATH"; fi
if ! command -v blood >/dev/null || ! blood --version | grep -q '^blood 0\.0\.25\b'; then
  download https://github.com/anomalyco/blood/releases/download/v0.0.25/blood-0.0.25-linux-x86_64.tar.gz \
    .tools/blood-linux.tar.gz 0c5e90877eda2a174500dbe02f37b35b0c5e771a7e60919b3eb42cb517fd7e84
  mkdir -p .tools/blood-linux
  tar -xzf .tools/blood-linux.tar.gz -C .tools/blood-linux
  export PATH="$PWD/.tools/blood-linux:$PATH"
fi
if [[ -z "${BLOOD_CC:-}" ]] && command -v clang-19 >/dev/null; then export BLOOD_CC=clang-19; fi
if [[ ! -f pkg/ui/app/package.blood || ! -f pkg/image/package.blood || ! -f pkg/zip/package.blood || ! -f pkg/xml/package.blood ]]; then
  if [[ ! -d .tools/source/.git ]]; then
    git -c core.autocrlf=false clone --depth=1 --branch v0.0.25 --quiet https://github.com/anomalyco/blood.git .tools/source
  fi
  [[ $(git -C .tools/source rev-parse HEAD) == 427981f4d5a53da52eaa1f70b75170bd23c2de46 ]] || { echo 'Unexpected Blood revision' >&2; exit 1; }
  git -C .tools/source archive HEAD pkg/abi pkg/color pkg/gpu pkg/image pkg/motion pkg/verify pkg/ui pkg/zip pkg/xml |
    tar --exclude=pkg/ui/app/guide_tests.blood -xf -
fi
base=https://github.com/context-dot-dev/blood-browser/releases/download/v0.1.12
if [[ "${cli_only:-0}" != 1 ]]; then node scripts/transfers.mjs; fi
mkdir -p .tools/documents/linux documents/native
download 'https://github.com/bblanchon/pdfium-binaries/releases/download/chromium/8230/pdfium-linux-x64.tgz' \
  .tools/documents/pdfium-linux-x64.tgz c6574db9540041abed514ec5ab51a764a281b9c36bee764b81397ac39ead63a8
tar -xzf .tools/documents/pdfium-linux-x64.tgz -C .tools/documents/linux
cp .tools/documents/linux/lib/libpdfium.so documents/native/
command -v patchelf >/dev/null || { echo 'Install patchelf before building the PDF reader.' >&2; exit 1; }
download "$base/blood-browser-linux-x64.gz" .tools/browser/browser.gz 8671c280575f8b568869f02c2dc51c84338bcbe4a8cd6ff359641ea9d3a6fd2c
download "$base/NOTICES.txt" .tools/browser/NOTICES.txt 2ef435368d05f715096a22e47b72403b9463c4f77eb0a943deffbf5bb77ee3f6
if [[ "${cli_only:-0}" != 1 ]]; then
  wgpu=/usr/local/lib/libwgpu_native.so
  if [[ ! -f "$wgpu" || ! -f /usr/local/include/webgpu/wgpu.h ]] ||
    ! echo "be0d8270dd9d78e1039eeb413ee21be8a89776a752e56d6b0f57eefbbc2d749c  $wgpu" | sha256sum --status -c -; then
    download https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip \
      .tools/wgpu.zip 95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a
    unzip -oq .tools/wgpu.zip 'include/webgpu/*' 'lib/libwgpu_native.so' -d .tools/wgpu
    # Blood deliberately clears CPATH. Pin the include and library directories
    # in the compiler invocation and fail if renderer support is unavailable.
    # A second setup in the same shell must still call the real compiler.
    if [[ "${BLOOD_CC:-}" != "$PWD/.tools/wgpu-cc" ]]; then
      export AGENCY_REAL_CC
      AGENCY_REAL_CC=$(command -v "${BLOOD_CC:-clang}")
    fi
    real_cc=${AGENCY_REAL_CC:-$(command -v clang-19 || command -v clang)}
    [[ "$real_cc" != "$PWD/.tools/wgpu-cc" ]] || { echo 'Set BLOOD_CC to the underlying compiler.' >&2; exit 1; }
    {
      printf '#!/usr/bin/env bash\n'
      printf 'exec %q -DUI_LINUX_HAS_WGPU=1 -I%q -L%q "$@"\n' "$real_cc" "$PWD/.tools/wgpu/include" "$PWD/.tools/wgpu/lib"
    } > .tools/wgpu-cc
    chmod 755 .tools/wgpu-cc
    export BLOOD_CC="$PWD/.tools/wgpu-cc"
    wgpu="$PWD/.tools/wgpu/lib/libwgpu_native.so"
  fi
  command -v patchelf >/dev/null || { echo "Install patchelf before building the desktop." >&2; exit 1; }
fi
