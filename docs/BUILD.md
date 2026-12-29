# Build and run

The desktop and CLI are native Blood programs. Both use the same core. Running an extracted release requires no compiler unless you enable Blood tests for a connected Git project. The main UI, CLI and built-in memory graph run without Node. Web app checks, live app windows and fresh app captures use Node 24 plus a sandbox-capable Edge, Chrome or Chromium. Keep the bundled `browser-checks/` directory beside the programs. See [Web checks](WEB-CHECKS.md).

## Package layout

To explore without opening a workspace, run `agency tour` from any package. The desktop supports `& '.\Blood Agency.exe' --tour` on Windows and `./blood-agency --tour` on Linux. The Windows package includes `Take a tour.cmd`. After building from source on Windows use `.\run.ps1 -Tour` or `.\run.ps1 -Cli -Tour`. See [first launch and local models](QUICKSTART.md).

Extract the whole archive into a writable folder. Linux archives contain a single directory. Windows archives put the programs at the root. Keep the executables and their companion files together. To check the download, compare its digest with `SHA256SUMS.txt` from the same build.

| Package | Start | Companion |
| --- | --- | --- |
| Windows x64 | `Blood Agency.exe` or `.\agency.exe chat` | `blood-browser.exe` |
| Windows CLI x64 | `.\agency.exe chat` | `blood-browser.exe` |
| Linux x64 | `./blood-agency` or `./agency chat` | `blood-browser` and `lib/libwgpu_native.so` |
| Linux CLI x64 | `./agency chat` | `blood-browser` |

Every package includes `documents/` with `agency-reader`, PDFium and notices. Keep this folder beside the executable for local PDF and DOCX extraction. The full desktop packages also include `voice/` with a C++ adapter, miniaudio, whisper.cpp and the multilingual Whisper Small model. Voice uses a CPU with AVX2, FMA, F16C, BMI2 and SSE4.2. CLI-only archives omit this folder. To enable `agency transcribe` there, copy the matching desktop package's `voice/` alongside the CLI or set `BLOOD_AGENCY_VOICE_DIR` to its absolute path.

Run `agency doctor` to inspect optional tools. Checking the installed programs is local. A connection test sends a short request when explicitly selected. A model is needed to reply to messages.

Windows requires a 64-bit Windows installation. The optional desktop alert uses Windows PowerShell and the notification area. Linux builds target x86-64 glibc and were exercised on Ubuntu 24.04. The desktop requires X11 or Wayland and a supported graphics driver. On Ubuntu, the following packages cover the desktop's main system dependencies and optional utilities.

```sh
sudo apt-get install libwayland-client0 libxkbcommon0 libxcb1 libxcb-randr0 \
  libharfbuzz0b libfontconfig1 libfreetype6 libvulkan1 mesa-vulkan-drivers \
  fonts-dejavu-core fonts-liberation libasound2t64 libpulse0 curl ca-certificates libnotify-bin xdg-utils
```

The Linux CLI runs without a display server or the GPU library. Install curl and CA certificates for HTTP providers, webhooks and browser reads. Install Git to use a connected repository. Select Node 24 or Blood to run the corresponding test profile. Automated browser checks run headlessly. The interactive `open` command requires a display.

## Windows source build

Open a PowerShell terminal with the x64 Visual Studio C++ development environment loaded. Install the x64 MSVC toolset, Windows SDK, LLVM Clang, Git, curl and tar. PowerShell 7 is recommended. This build was tested with MSVC 14.44 libraries, Windows SDK 10.0.26100.0 and Clang 22. The desktop build and integration suite use Node 24. Install LLVM with clang++, lld, llvm-ar and llvm-rc. The Windows voice build fetches pinned CMake and Ninja binaries. Work from the source root.

```powershell
.\scripts\setup.ps1
. .\scripts\Environment.ps1
blood --version
blood check core cli desktop documents
.\build.ps1 -Test -Archive
.\run.ps1 -Cli doctor
.\run.ps1
```

`build.ps1` runs setup automatically. Use `.\build.ps1 -CliOnly -Archive` for a terminal-only package. Use `-Dev` to build into `out`. With a complete desktop build, `.\scripts\shortcut.ps1` creates `dist\Open Blood Agency.lnk` for this checkout only. Recreate the shortcut after moving the project. The shortcut launches `run.ps1` with the local tool paths. It does not install a background process.

If an older window is using `dist\windows-x64`, use `.\build.ps1 -SideBySide -Test -Archive` to build into `dist\windows-x64-0.9.0`. Once that build succeeds, `run.ps1` and the checkout shortcuts prefer the newer copy. Close the previous window before using the new one with the same workspace.

If Windows has no suitable Clang on PATH, set `BLOOD_CC` to the installed compiler path. The development shell needs valid `INCLUDE` and `LIB` paths for the SDK and C++ libraries. No Microsoft toolchain binaries or SDK headers are included in the source archive.

## Linux source build

Use an x86-64 Linux filesystem with executable permissions. On Ubuntu 24.04, install the following in addition to the runtime packages. Install Node 24 and npm for builds and `unzip` for the desktop archive test.

```sh
sudo apt-get install build-essential git curl ca-certificates clang-19 pkg-config \
  unzip patchelf cmake ninja-build g++ libwayland-dev libxkbcommon-dev libxkbcommon-x11-dev libxcb1-dev \
  libxcb-randr0-dev libx11-dev libfreetype6-dev libharfbuzz-dev libfontconfig1-dev \
  libdbus-1-dev libvulkan-dev glslc spirv-headers
bash build.sh --archive
./dist/linux-x64/agency doctor
./dist/linux-x64/blood-agency
```

To build the CLI alone use `bash build.sh --cli-only --archive`. The workspace still fetches the pinned package graph. The document reader also needs patchelf in CLI-only builds. No graphics stack is linked into the CLI. Use `--dev` to build into `out`. Set `BLOOD_CC` if Clang is at a nonstandard location.

For the full integration suite, add the following test dependencies.

```sh
sudo apt-get install openssl xvfb xauth xdotool scrot xclip x11-utils weston util-linux
bash build.sh --test --archive
bash tests/wayland.sh dist/linux-x64/blood-agency out
```

The X11 and Wayland scripts create private displays. The webhook test creates a temporary TLS certificate for its loopback server. The public browser test is opt-in. See [Validation](TESTING.md).

## GPU dictation

The desktop build always includes an independent CPU worker. It also builds `agency-voice-vulkan` when it finds Vulkan headers and `glslc`. The Windows build looks for `Bin\glslc.exe` under `VULKAN_SDK` or `.tools\voice\vulkan-1.4.370.0`. Install the [Vulkan SDK](https://vulkan.lunarg.com/sdk/home) for development. For Ubuntu use the packages above. Set `AGENCY_VULKAN=1` to require the worker in a release build or `AGENCY_VULKAN=0` to skip it.

The packaged GPU worker uses the system Vulkan loader and driver. To check support without activating the microphone, open the app's `voice` folder in a terminal and run `.\agency-voice-vulkan.exe auto --probe` or `./agency-voice-vulkan auto --probe`. A successful probe names the GPU. If no hardware backend is available, **GPU auto** falls back to CPU. Select **CPU only** in **Settings → Voice dictation** to bypass the probe.

## Optional Whisper Turbo

From the source root, after the desktop build, choose the command for your system. Supply the actual extracted application folder if different. The script verifies the downloaded model (574 MB). Reopen Blood Agency and choose **Use Turbo** under **Settings → Voice dictation**, or add `--turbo` to `agency transcribe`. The standard archives include Small only.

```powershell
node scripts/voice.mjs dist/windows-x64 --turbo
```

```sh
node scripts/voice.mjs dist/linux-x64 --turbo
```

## Pinned inputs

Both builds use Node 24 and npm to stage the pinned Playwright Core package in `browser-checks/`. For the browser tests, install a compatible sandboxed Chromium browser before running the test suite. On Linux, use a regular user account and install the browser's shared libraries. With a built package you can also run `node browser-checks/node_modules/playwright-core/cli.js install chromium --no-shell` from its directory to install Chromium for the current user.

- Both setup scripts fetch Blood 0.0.25 from the [official release](https://github.com/anomalyco/blood/releases/tag/v0.0.25) if a matching compiler is missing. Downloaded tools live under `.tools/`.
- The UI comes from the matching upstream commit `427981f4d5a53da52eaa1f70b75170bd23c2de46`. The scripts extract the required packages into `pkg/` and omit a guide test that expects a workspace without any other application. Blood Agency uses the controls, layout and platform hosts from that library.
- The scripts check the SHA-256 digests of the browser release and notices, downloaded compiler packages and downloaded Linux wgpu archive. A matching system wgpu installation is also supported. Linux embeds a relative lookup path for its local renderer.
- Document reading uses Blood ZIP and XML from the same revision and PDFium chromium/8230. Both setup scripts verify the platform archive. The Linux reader finds its PDFium library beside itself.
- `scripts/voice.mjs` verifies the model weights, whisper.cpp 1.9.6 source, miniaudio 0.11.23 header and Windows build tools before use. An initial desktop build downloads the 190 MB Small model. The build disables whisper.cpp network support and compiles a CPU backend.
- Git, compiler packages, extracted libraries, private workspace state and prior build directories are excluded from the source bundle. The initial setup needs internet access. Later builds can reuse matching local copies.

See [Upstreams](research.md) and the notices next to the binaries for details. From a source tree, run `.\scripts\package-source.ps1` to produce the source archive. Run it with `-Checksums` after placing all four platform archives in `dist` to produce the complete checksum list.

## Runtime configuration

| Variable | Meaning |
| --- | --- |
| `BLOOD_AGENCY_HOME` | Absolute path to a private data directory. Close other writers before changing it. |
| `BLOOD_AGENCY_GIT`, `BLOOD_AGENCY_NODE`, `BLOOD_AGENCY_BLOOD` | Absolute executable paths for Git and the optional test runners. |
| `BLOOD_AGENCY_CHROMIUM` | Optional absolute path to the browser executable for offline web apps. An invalid override disables automatic discovery. |
| `BLOOD_AGENCY_CODEX`, `BLOOD_AGENCY_CLAUDE` | Absolute paths to the installed provider CLIs. Use an executable file on Windows. |
| `BLOOD_AGENCY_VOICE_DIR` | Absolute path to a trusted voice directory from the matching desktop package. |
| `BLOOD_BROWSER` | Optional absolute executable path for the reader. The app also checks beside its own executable. |
| `AGENCY_API_KEY` | Default environment-variable name for the Custom profile. Change the name in Providers as needed. |
| `BLOOD_AGENCY_WEBHOOK` | HTTPS destination for optional notifications. The setting is off until enabled. |

Do not write credentials in scripts, skills or configuration fields. Review [Safety and data flow](SAFETY.md) before connecting a provider or repository.

## Source layout

| Path | What to look for |
| --- | --- |
| `workspace.blood` | Compiler version and local package graph. Setup fetches the matching Blood UI source. |
| `core/` | Scheduler, task handoffs, provider adapters, project memory, permissions, Git copies and delivery checks. |
| `desktop/` and `cli/` | The native Blood controls and drawing code, interactive terminal and command handlers. Both clients use the same core. |
| `documents/` | Blood companion for DOCX extraction and the PDFium text API. |
| `voice/` | C++ adapter for miniaudio and whisper.cpp. The desktop manages dictation from Blood. |
| `browser-checks/` | The Node and Playwright runner for web deliveries. |
| `scripts/` and `tests/` | Setup, packaging, integration fixtures and benchmarks. Blood unit tests live beside their packages. |

See the [repository credits](research.md) for the source and role of each component.
