# Design notes and upstreams

Blood Agency owns its workspace, task queue, approval policy, memory graph and native views. A provider supplies a turn, and the local scheduler decides which actions are allowed.

The short [DeepSeek Harness startup motif](https://github.com/deepseek-ai/deepseek-harness/tree/a27af8b2726eccfcbdbffc1c79b5100248bb81bc/packages/client/ui-brand-official/src/client/home-whale) inspired a brief appearance of the product mark. Blood Agency draws its own cutout drop, glint and ripples in Blood. The terminal samples the same silhouette using half-block characters.

## Components used at runtime

| Component | How it is used |
| --- | --- |
| [Blood](https://github.com/anomalyco/blood/tree/v0.0.25) | The agency, CLI, native controls and drawing code compile with 0.0.25. The build pins the [UI library](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/ui) to the matching source checkout. Blood is pre-alpha. Changing the compiler can break source or binary compatibility. |
| [Blood Browser](https://github.com/context-dot-dev/blood-browser/releases/tag/v0.1.12) | A bundled companion executable converts an explicitly allowed HTTPS page to Markdown. An independent curl request supplies bounded HTML. Scripts, remote assets and browser session reuse are disabled. |
| [Codex](https://github.com/openai/codex) | Uses a locally installed CLI for an ephemeral read-only response. The app supplies context on stdin and restricts built-in actions. |
| [Claude Code](https://code.claude.com/docs/en/cli-reference) | Uses the installed print-mode CLI with an empty tool list and session persistence switched off. |
| [curl](https://curl.se/docs/manpage.html) | Handles HTTP transport, optional webhooks and constrained page reads. Credentials and POST data enter through stdin. |
| [Git](https://git-scm.com/docs/git-clone) | Creates a separate committed snapshot on demand. Blood Agency removes its remote, stages changes there and exports a reviewable patch. |
| [wgpu-native](https://github.com/gfx-rs/wgpu-native/releases/tag/v29.0.1.1) | Bundled for the Linux renderer. Windows uses the native graphics host supplied by Blood UI. |

The [Blood image package](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/image) decodes previews. [ZIP](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/zip) and [XML](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/xml) support the DOCX reader. The Blood document helper calls the [PDFium text API](https://pdfium.googlesource.com/pdfium/+/refs/heads/main/public/fpdf_text.h) through the [chromium/8230 binary distribution](https://github.com/bblanchon/pdfium-binaries/releases/tag/chromium%2F8230).

Dictation uses [whisper.cpp 1.9.6](https://github.com/ggml-org/whisper.cpp/tree/v1.9.6), [Whisper](https://github.com/openai/whisper#license) [quantized weights](https://huggingface.co/ggerganov/whisper.cpp) and [miniaudio 0.11.23](https://github.com/mackron/miniaudio/tree/0.11.23). [FLEURS](https://huggingface.co/datasets/google/fleurs) provided short Romanian recordings for a limited local comparison. These recordings are excluded from the releases.

## Decisions informed by existing projects

These are design references. Their services and execution engines are not installed by the app.

- [shared-agent-memory](https://github.com/dan-calin/shared-agent-memory) inspired project-scoped topics, short observations, typed links, keyword recall and a check for likely credentials. All of that logic runs in Blood. The app has its own workspace and never opens the existing MCP graph.
- [Headroom](https://github.com/headroomlabs-ai/headroom) focuses on controlling the cost of tool output. The current implementation limits the amount of history, skills, notes, web content and test output sent to a provider. It does not run Headroom or claim its compression ratios.
- [MCP-Zero](https://github.com/xfey/MCP-Zero) explores tool discovery. The app describes only actions relevant to the current role and permissions, then checks requests again locally. There is no automatic third-party MCP execution.
- [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) and [Pi](https://github.com/earendil-works/pi) demonstrate extensible agent tooling. Blood Agency separates transports from the scheduler. Importing a skill adds text. A skill cannot register executable code.
- [Paperclip](https://github.com/paperclipai/paperclip) informed the organizational model and budget controls. Budgets here are measured in attempts and elapsed time. They do not predict currency or tokens.
- [OpenAI Agents SDK](https://github.com/openai/openai-agents-python) helped frame delegation and guardrails. A task records a parent, receiving agent, attempts and status. The parent waits for its children before continuing.

## Runtime boundaries

The operating system runs the selected provider CLI, curl, the browser helper, Git and any enabled test profile. The app does not start a network listener. Its terminal interface and graphical interface share one local single-writer store. The model never receives a command prompt into the host. Code executed by an approved test suite still runs on that host, so use trusted code and a low-privilege account. The [Node permission model](https://nodejs.org/download/docs/latest-v24.x/api/permissions.html) describes the limits of its process protections.

See [Safety and data flow](SAFETY.md) and [Validation](TESTING.md) for the controls and the scope of the tests.
