# Repositories and credits

[Blood Agency](../README.md) runs a scheduler and a project memory graph written in Blood. This page separates the software in the release, the tools you can connect, and the projects we learned from. The individual projects retain their own licenses.

[Included in the release](#included-in-the-release) · [Optional connections](#optional-connections) · [Design references](#design-references) · [Build and test tools](#build-and-test-tools) · [Notices](#notices)

## Included in the release

| Project | What it contributes |
| --- | --- |
| [anomalyco/blood](https://github.com/anomalyco/blood) | Blood 0.0.25 compiles the agency core, CLI, desktop and document reader. The native controls use [Blood UI](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/ui). The [image](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/image), [ZIP](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/zip) and [XML](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/xml) packages handle previews and DOCX extraction. The compiler is a build dependency. |
| [context-dot-dev/blood-browser](https://github.com/context-dot-dev/blood-browser) | The bundled [0.1.12 reader](https://github.com/context-dot-dev/blood-browser/releases/tag/v0.1.12) converts HTML to Markdown for agents. A separate curl request fetches a bounded public page. Scripts and remote assets are disabled. See [the local conversion timing](TESTING.md#blood-browser-page-conversion). |
| [microsoft/playwright](https://github.com/microsoft/playwright) | The web runner uses `playwright-core` 1.62.1 for [offline checks and previews](WEB-CHECKS.md) of a delivered app. The user supplies Node 24 and a browser. |
| [PDFium](https://pdfium.googlesource.com/pdfium/) and [bblanchon/pdfium-binaries](https://github.com/bblanchon/pdfium-binaries) | The local document helper calls the [PDFium text API](https://pdfium.googlesource.com/pdfium/+/refs/heads/main/public/fpdf_text.h) using the [chromium/8230 builds](https://github.com/bblanchon/pdfium-binaries/releases/tag/chromium%2F8230). |
| [gfx-rs/wgpu-native](https://github.com/gfx-rs/wgpu-native) | The Linux desktop ships the renderer. Setup can use an installed library or fetch [v29.0.1.1](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1). Windows uses the graphics host in Blood UI. |

### Local dictation

The full desktop download includes the speech worker and Small model. CLI-only downloads omit the voice folder. [Voice setup and controls](MESSAGES.md#dictate-locally) cover recording, live drafts, editing and CPU fallback.

| Project | What it contributes |
| --- | --- |
| [openai/whisper](https://github.com/openai/whisper) and [ggerganov/whisper.cpp model files](https://huggingface.co/ggerganov/whisper.cpp) | Multilingual speech recognition with quantized Small `q5_1` weights. [Turbo `q5_0`](BUILD.md#optional-whisper-turbo) is a separate download. |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | [1.9.6](https://github.com/ggml-org/whisper.cpp/releases/tag/v1.9.6) supplies inference and its bundled copy of [ggml](https://github.com/ggml-org/ggml). The desktop build creates a CPU worker and can also create a Vulkan worker. |
| [mackron/miniaudio](https://github.com/mackron/miniaudio) | The C++ helper captures microphone input with [0.11.23](https://github.com/mackron/miniaudio/tree/0.11.23). The Blood desktop controls recording and the editable transcript. |

## Optional connections

Install only the tools for the workflows you use. [Provider setup](QUICKSTART.md#choose-a-provider-before-sending-a-brief) and [data flow](SAFETY.md#what-leaves-this-computer) explain which processes and services can receive content.

| Project | Connection |
| --- | --- |
| [openai/codex](https://github.com/openai/codex) | Uses an existing Codex CLI session. The adapter requests an ephemeral, read-only turn and supplies the prompt on standard input. |
| [anthropics/claude-code](https://github.com/anthropics/claude-code) | Uses the installed [Claude Code CLI](https://code.claude.com/docs/en/cli-reference) in print mode with an empty built-in tool list, hooks disabled and session persistence off. |
| [ggml-org/llama.cpp](https://github.com/ggml-org/llama.cpp), [ollama/ollama](https://github.com/ollama/ollama) and [QwenLM/Qwen3](https://github.com/QwenLM/Qwen3) | Optional examples for a local chat completions endpoint. The [setup guide](QUICKSTART.md#use-a-local-model) shows `llama-server`. The default local settings use port 11434 and `qwen3:8b`. You supply the server and model. |
| [curl/curl](https://github.com/curl/curl) | HTTP transport for chat endpoints, optional webhooks and approved page reads. The [curl CLI](https://curl.se/docs/manpage.html) receives credentials and POST data on standard input. |
| [git/git](https://github.com/git/git) | [Clones](https://git-scm.com/docs/git-clone) committed project code on demand. Blood Agency removes the remote, stages changes in the copy and exports a patch for review. |
| [nodejs/node](https://github.com/nodejs/node) and [Chromium](https://chromium.googlesource.com/chromium/src/) | Node 24 runs the web checks with an installed Edge, Chrome or Chromium. A separate Node test profile runs trusted repository tests. See [Node permissions](https://nodejs.org/download/docs/latest-v24.x/api/permissions.html). |

On Linux, desktop alerts use `notify-send` from [libnotify](https://gitlab.gnome.org/GNOME/libnotify) and folder actions use `xdg-open` from [xdg-utils](https://gitlab.freedesktop.org/xdg/xdg-utils).

The desktop and CLI share a local store with one writer. A Git copy protects the original checkout from direct edits by the workflow. Tests and other processes still run on the host. See [repository safety](SAFETY.md#git-and-files).

## Design references

These links credit ideas, reading material and comparisons. The scheduler, role permissions and project memory run in Blood. Installing a Markdown skill adds text to a role.

| Project | Connection to Blood Agency |
| --- | --- |
| [dan-calin/shared-agent-memory](https://github.com/dan-calin/shared-agent-memory) | Inspired the local graph of topics, observations and relationships. Blood Agency ranks approved notes by keyword and nearby topics within a project. It keeps a separate data store and never opens the MCP graph. |
| [paperclipai/paperclip](https://github.com/paperclipai/paperclip) | Team organization and budget controls. Blood Agency tracks attempts and elapsed time, with no token or currency estimate. |
| [openai/openai-agents-python](https://github.com/openai/openai-agents-python) | Delegation and guardrails. A parent task waits for specialist replies before continuing. |
| [headroomlabs-ai/headroom](https://github.com/headroomlabs-ai/headroom) | Keeping tool output manageable. Blood Agency bounds the history, notes, skills, web text and check output sent to a provider. It makes no claim to Headroom’s compression results. |
| [xfey/MCP-Zero](https://github.com/xfey/MCP-Zero) | Tool discovery. Blood Agency describes actions relevant to each role and checks requests locally. It does not launch third-party MCP tools. |
| [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness) | Extensible agent tooling and the [startup animation](https://github.com/deepseek-ai/deepseek-harness/tree/a27af8b2726eccfcbdbffc1c79b5100248bb81bc/packages/client/ui-brand-official/src/client/home-whale). Blood Agency draws its own drop, glint and ripples. The CLI samples the silhouette with half-block characters. |
| [earendil-works/pi](https://github.com/earendil-works/pi) | Separating provider adapters from the agent loop. The local scheduler controls the task queue and allowed actions. |
| [ayghri/i-have-adhd](https://github.com/ayghri/i-have-adhd) | Ayoub Ghriss’s [skill](https://github.com/ayghri/i-have-adhd/blob/main/skills/i-have-adhd/SKILL.md) informed concise replies, visible verification caveats and the section reader. |
| [anomalyco/opencode](https://github.com/anomalyco/opencode) and [anomalyco/hex](https://github.com/anomalyco/hex) | Related projects from the Blood ecosystem. OpenCode provides background on coding agents and Hex is a comparison for local dictation. Neither is required to run Blood Agency. |

## Build and test tools

- **Native builds** use [LLVM](https://github.com/llvm/llvm-project) and platform toolchains. The Windows scripts run in [PowerShell](https://github.com/PowerShell/PowerShell). The Linux build uses [patchelf](https://github.com/NixOS/patchelf) to find bundled libraries. The web runner uses the [npm CLI](https://github.com/npm/cli) and a lockfile for Playwright Core. We used the [GitHub CLI](https://github.com/cli/cli) to publish the preview.
- **Voice builds** use [CMake](https://github.com/Kitware/CMake) and [Ninja](https://github.com/ninja-build/ninja). Windows setup pins 3.31.9 and 1.13.1 respectively. Optional GPU builds use [Vulkan headers](https://github.com/KhronosGroup/Vulkan-Headers), [SPIR-V headers](https://github.com/KhronosGroup/SPIRV-Headers) and [Shaderc](https://github.com/google/shaderc) from the [Vulkan SDK](https://vulkan.lunarg.com/sdk/home) or system packages. The driver and [Vulkan loader](https://github.com/KhronosGroup/Vulkan-Loader) come from the user’s system.
- **Linux UI checks** run on private displays using [Xvfb](https://gitlab.freedesktop.org/xorg/xserver), [xauth](https://gitlab.freedesktop.org/xorg/app/xauth) and [Weston](https://gitlab.freedesktop.org/wayland/weston). The X11 tests use [xdotool](https://github.com/jordansissel/xdotool) for input, [xclip](https://github.com/astrand/xclip) for clipboard checks and [scrot](https://github.com/resurrecting-open-source-projects/scrot) for screenshots.
- **Terminal and webhook checks** use `script` from [util-linux](https://github.com/util-linux/util-linux) to allocate a terminal and [OpenSSL](https://github.com/openssl/openssl) to create a short-lived certificate for a local test server.
- **Validation** uses local fixtures. [FLEURS](https://huggingface.co/datasets/google/fleurs) supplied the Romanian recordings for an [earlier speech comparison](TESTING.md#earlier-speech-sample). The recordings stay out of the downloads. See [Linux test prerequisites](BUILD.md#linux-source-build) and [what was tested](TESTING.md).

## Notices

The [third-party notices](https://github.com/dan-calin/blood-agency/blob/main/assets/THIRD-PARTY-NOTICES.md) include Blood’s own upstream credits. Those cover libraries, algorithms, data and tests in the wider Blood source tree. A credit there does not imply that Blood Agency uses the project as a runtime service.

<details>
<summary>Projects credited by Blood itself</summary>

| Area | Sources |
| --- | --- |
| Terminal, UI and protocols | [notcurses](https://github.com/dankamongmen/notcurses) · [Ghostty](https://github.com/ghostty-org/ghostty) · [OpenTUI](https://github.com/anomalyco/opentui) · [wayland-protocols](https://gitlab.freedesktop.org/wayland/wayland-protocols) · [wlr-protocols](https://github.com/swaywm/wlr-protocols) |
| Compression and images | [Zstandard](https://github.com/facebook/zstd) · [libdeflate](https://github.com/ebiggers/libdeflate) · [Brotli](https://github.com/google/brotli) · [image-rs](https://github.com/image-rs/image) |
| Numbers and math | [musl](https://musl.libc.org/) · [FDLIBM](https://www.netlib.org/fdlibm/) · [Żmij](https://github.com/vitaut/zmij) · [Dragonbox](https://github.com/jk-jeon/dragonbox) |
| Source tooling, benchmarks and tests | [OpenCode](https://github.com/anomalyco/opencode) · [tree-sitter-javascript](https://github.com/tree-sitter/tree-sitter-javascript) · [jsdiff](https://github.com/kpdecker/jsdiff) · [Zoekt](https://github.com/sourcegraph/zoekt) · [1BRC](https://github.com/gunnarmorling/1brc) · [Wycheproof](https://github.com/C2SP/wycheproof) |

The notices also cover Unicode data and indicate which files each credit applies to.

</details>

In an extracted release, see `THIRD-PARTY-NOTICES.md`, Blood Browser’s `NOTICES.txt`, `documents/licenses/`, and the licenses under `browser-checks/node_modules/playwright-core/`. Desktop packages also carry voice licenses and the Linux desktop includes wgpu-native notices.

[Build inputs and versions](BUILD.md#pinned-inputs) · [Source layout](BUILD.md#source-layout) · [Blood Agency license](../LICENSE)
