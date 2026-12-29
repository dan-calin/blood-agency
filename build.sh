#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
dev=0 test_build=0 cli_only=0 archive=0
for arg in "$@"; do
  case "$arg" in
    --dev) dev=1 ;;
    --test) test_build=1 ;;
    --cli-only) cli_only=1 ;;
    --archive) archive=1 ;;
    *) echo "Usage: bash build.sh [--dev] [--test] [--cli-only] [--archive]" >&2; exit 2 ;;
  esac
done
source scripts/setup-linux.sh
platform=linux-x64
if ((cli_only)); then platform=linux-cli-x64; fi
mode=--release
target=dist/$platform
if ((dev)); then mode=--dev; target=out; fi
mkdir -p "$target"
cli="$target/agency"
app="$target/blood-agency"
mkdir -p "$target/documents"
cp .tools/documents/linux/{lib/libpdfium.so,LICENSE} "$target/documents/"
cp -r .tools/documents/linux/licenses "$target/documents/"
blood build documents.main "$mode" -o "$target/documents/agency-reader"
patchelf --set-rpath '$ORIGIN' "$target/documents/agency-reader"
ldd "$target/documents/agency-reader" | grep -F 'documents/libpdfium.so' || { echo "Cannot find packaged PDFium" >&2; exit 1; }
gzip -dc .tools/browser/browser.gz > "$target/blood-browser"
chmod 755 "$target/blood-browser"
node scripts/web.mjs "$target"
cp .tools/browser/NOTICES.txt assets/Blood-LICENSE.txt assets/UNICODE-LICENSE.txt assets/THIRD-PARTY-NOTICES.md "$target/"
if ((!dev)); then cp -r README.md LICENSE SECURITY.md CONTRIBUTING.md docs "$target/"; fi
blood build agencyctl.main "$mode" -o "$cli"
if ((!cli_only)); then
  node scripts/voice.mjs "$target"
  mkdir -p "$target/lib"
  cp "$wgpu" "$target/lib/"
  cp assets/wgpu-native-LICENSE.* assets/blood-agency.png "$target/"
  blood build studio.main "$mode" -o "$app"
  patchelf --set-rpath '$ORIGIN/lib' "$app"
  ldd "$app" | grep -F 'lib/libwgpu_native.so' || { echo 'Blood did not link the required wgpu library.' >&2; exit 1; }
fi
if ((test_build)); then
  packages=(core cli documents)
  if ((!cli_only)); then packages+=(desktop); fi
  blood check "${packages[@]}"
  blood lint "${packages[@]}"
  blood test core --dev
  node tests/cli.mjs "$cli"
  node tests/onboarding.mjs "$cli"
  node tests/visual-review.mjs "$cli"
  node tests/context.mjs "$cli"
  node tests/messages.mjs "$cli"
  node tests/interactive.mjs "$cli"
  node tests/terminal.mjs "$cli"
  node tests/media-size.mjs "$cli"
  node tests/inspection.mjs "$cli"
  node tests/boundaries.mjs "$cli"
  node tests/documents.mjs "$cli"
  node tests/cli-media.mjs "$cli"
  node tests/agency.mjs "$cli"
  node tests/deliveries.mjs "$cli" --legacy
  node tests/progress.mjs "$cli"
  node tests/web.mjs "$cli"
  node tests/browser.mjs "$cli"
  node tests/recovery.mjs "$cli"
  node tests/webhook.mjs "$cli"
  node tests/repository.mjs "$cli" git
  node tests/repository.mjs "$cli" node --empty
  node tests/repository.mjs "$cli" node --unchanged
  node tests/repository.mjs "$cli" node --mutate
  node tests/repository.mjs "$cli" blood
  if ((!cli_only)); then
    node tests/voice.mjs "$cli"
    node tests/voice-gpu.mjs "$cli"
    # Blood runs the native UI tests from a temporary folder with a clean
    # environment. Link that runner to this build's copy of wgpu. The shipped
    # application keeps its relative $ORIGIN/lib search path.
    test_cc="$PWD/.tools/wgpu-test-cc"
    {
      printf '#!/usr/bin/env bash\n'
      printf 'exec %q -Wl,-rpath,%q "$@"\n' "$(command -v "${BLOOD_CC:-clang}")" "$PWD/$target/lib"
    } > "$test_cc"
    chmod 755 "$test_cc"
    BLOOD_CC="$test_cc" blood test desktop --dev
    timeout 60s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" bash tests/linux-ui.sh "$app" "$cli" out
    timeout 90s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" node tests/linux-onboarding.mjs "$app" "$cli" out --private-xvfb
    timeout 45s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" node tests/linux-context.mjs "$app" "$cli" out --private-xvfb
    timeout 50s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" node tests/linux-role.mjs "$app" "$cli" out --private-xvfb
    timeout 105s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" node tests/linux-composer.mjs "$app" "$cli" out --private-xvfb
    timeout 80s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" bash tests/linux-links.sh "$app" "$cli" out --private-xvfb
    if [[ "${AGENCY_VIRTUAL_AUDIO:-}" == private-null-sink ]]; then
      timeout 105s xvfb-run -a -s "-screen 0 1600x1000x24 -noreset" node tests/linux-composer.mjs "$app" "$cli" out --private-xvfb --virtual-voice
    fi
  fi
fi
if ((archive && !dev)); then
  bundle="dist/blood-agency-0.9.0-$platform.tar.gz"
  chmod 644 "$target"/*.md "$target"/*.txt "$target/LICENSE"
  find "$target/docs" -type f -exec chmod 644 {} +
  find "$target/docs" -type d -exec chmod 755 {} +
  if ((!cli_only)); then chmod 644 "$target"/wgpu-native-LICENSE.* "$target"/blood-agency.png; fi
  members=("$platform"/{agency,blood-browser,NOTICES.txt,Blood-LICENSE.txt,UNICODE-LICENSE.txt,THIRD-PARTY-NOTICES.md,README.md,LICENSE,SECURITY.md,CONTRIBUTING.md,docs,documents,browser-checks})
  if ((!cli_only)); then
    members+=("$platform"/{blood-agency,blood-agency.png,wgpu-native-LICENSE.APACHE,wgpu-native-LICENSE.MIT,lib/libwgpu_native.so})
    if [[ -f "$target/voice/agency-voice-vulkan" ]]; then members+=("$platform/voice/agency-voice-vulkan"); fi
    members+=("$platform/voice"/{agency-voice,ggml-small-q5_1.bin,WHISPER-MODEL-LICENSE.txt,WHISPER-CPP-LICENSE.txt,MINIAUDIO-LICENSE.txt})
  fi
  tar --owner=0 --group=0 -czf "$bundle" -C dist "${members[@]}"
  sha256sum "$bundle"
fi
echo "Built $target"
