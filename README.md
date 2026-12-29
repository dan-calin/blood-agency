# Blood Agency

**Give a task to one AI agent or a team. Get the files, decisions and test results back in the same chat.**

I built Blood Agency to try [Blood](https://github.com/anomalyco/blood) on a real project. It runs as a native desktop app or CLI on Windows and Linux. Mix [Codex](https://github.com/openai/codex), [Claude Code](https://github.com/anthropics/claude-code), local models and custom endpoints on one team.

[Download the 0.9.0 preview](#download) · [Try it without an account](#start-here) · [Example briefs](docs/EXAMPLES.md) · [Build from source](docs/BUILD.md) · [Credits](#credits)

In this [scripted example](docs/EXAMPLES.md#developer-checks), Mara plans a pilot. Leo in marketing asks June in research what to measure, then drafts the invitation. Open `invitation.md` and `launch-plan.md` in chat or expand the updates to follow their conversation.

![Team chat with Mara’s launch plan, Leo’s draft invitation and nine collapsed team updates](docs/screenshots/team-chat.png)

## How the team works

- **Roles and handoffs.** Choose a [team preset](docs/QUICKSTART.md#from-brief-to-handoff) or create departments. Give each agent a model, reasoning effort and [Markdown skills](docs/QUICKSTART.md#memory-and-skills). The lead delegates work. Specialists can [ask each other questions](docs/QUICKSTART.md#follow-a-task-across-roles).
- **Shared project memory.** Save a decision like “Guest checkout comes first” once. The team can recall it in later tasks from a [local graph built in Blood](docs/QUICKSTART.md#memory-and-skills). You approve suggested notes. Direct chats skip project memory.
- **Web research.** [Blood Browser](https://github.com/context-dot-dev/blood-browser) turns approved public pages into Markdown. You [enable access by agent and site](docs/SAFETY.md#browser-and-notifications). Startup and conversion took [about 45 ms for 100 paragraphs](docs/TESTING.md#blood-browser-page-conversion) in a local test, excluding network time.
- **Voice and files.** [Dictate locally with Whisper](docs/MESSAGES.md#dictate-locally) and watch the draft update as you speak. Paste screenshots, drop PDFs or Word documents, queue a follow-up or steer an active run.
- **Decisions.** When an agent needs you, the question goes to **Inbox**. Enable [desktop alerts or a webhook](docs/QUICKSTART.md#notifications-and-browsing), or catch up across projects in **Daily brief**.

## Download

| Package | Windows x64 | Linux x86-64 |
| --- | --- | --- |
| Desktop, CLI and local dictation | [Windows ZIP](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-windows-x64.zip) | [Linux tar.gz](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-linux-x64.tar.gz) |
| CLI only | [Windows CLI ZIP](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-windows-cli-x64.zip) | [Linux CLI tar.gz](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-linux-cli-x64.tar.gz) |

[Release notes](https://github.com/dan-calin/blood-agency/releases/tag/v0.9.0) · [SHA-256 checksums](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/SHA256SUMS.txt) · [Requirements](docs/BUILD.md#package-layout) · [Upgrading](docs/QUICKSTART.md#upgrading-an-existing-workspace)

## Start here

1. Extract the whole archive. Open `Blood Agency.exe` on Windows or `./blood-agency` on Linux. Choose **Take a tour** to [explore the app offline](docs/QUICKSTART.md#explore-without-an-account) without an account.
2. For replies, [connect an existing provider](docs/QUICKSTART.md#choose-a-provider-before-sending-a-brief) or [start a local model](docs/QUICKSTART.md#use-a-local-model). You supply the chat model. The starter team defaults to Codex. Check **Recipients** before sending. A local lead can delegate to a cloud provider.
3. Try [a launch brief](docs/EXAMPLES.md#a-launch-with-two-files) without a repository or [a reading list web app](docs/EXAMPLES.md#a-small-web-app) with Git. Find results by task number or filename on **Board**.

**Prefer the terminal?** Run `.\agency.exe tour` on Windows or `./agency tour` on Linux. Replace `tour` with `doctor` to check your setup, `chat` to start or `help all` for the command list. Close the desktop before writing to the same workspace from the CLI.

[Desktop guide](docs/interface.md) · [Chat, files and dictation](docs/MESSAGES.md) · [Quick start](docs/QUICKSTART.md)

## Choose a mode

| Mode | Use it for | Default limits |
| --- | --- | --- |
| Direct | One agent and a focused question | 5 model attempts in 60 minutes |
| Team | A lead and specialists working together | 12 attempts in 60 minutes |
| Persistent | Longer work with checkpoints and retries | No total cap. An attempt times out after 15 minutes without output. |

**Persistent can keep using provider quota.** Set a budget in **Settings → Edit limits** and keep the app or CLI worker running. Repeated steps can pause the task for your input. Git and browser operations don’t count as model attempts.

[Recovery and owner decisions](docs/QUICKSTART.md#persistent-work-and-owner-decisions) · [Compare one agent with a team](docs/EVALUATION.md)

## Review a delivery

For a [Git project](docs/QUICKSTART.md#repository-work), one assigned developer works in a separate copy of committed code. Review the patch and choose what to integrate. Run tests only on trusted code. A separate copy does not sandbox processes.

For static web apps, [offline checks](docs/WEB-CHECKS.md) run before delivery by default. Playwright tests loading and layout on desktop and mobile using Node 24 and an installed Chromium-based browser. Add a scenario to test actions like adding and removing a book. A failed check goes back to the author for repair. [AI visual review](docs/WEB-CHECKS.md#optional-ai-visual-review) is opt-in.

Open the app, preview it or download a ZIP from the result. Choose **View changes** for a Git patch or **View source** for a standalone HTML file.

![An HTML delivery linked to task 132 with desktop and mobile smoke check results and a preview beside the chat](docs/screenshots/delivery.png)

## Credits

The desktop uses [Blood UI](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/ui). Both clients share a scheduler and memory graph written in Blood. The graph grew out of [shared-agent-memory](https://github.com/dan-calin/shared-agent-memory).

[**All repositories and what each contributed**](docs/research.md) · [Source layout](docs/BUILD.md#source-layout) · [Third-party notices](https://github.com/dan-calin/blood-agency/blob/main/assets/THIRD-PARTY-NOTICES.md)

<details>
<summary>Browse the repositories by role</summary>

| Role | Projects |
| --- | --- |
| Core and desktop | [Blood](https://github.com/anomalyco/blood) · [Blood UI](https://github.com/anomalyco/blood/tree/v0.0.25/pkg/ui) · [wgpu-native](https://github.com/gfx-rs/wgpu-native) |
| Page reading and app checks | [Blood Browser](https://github.com/context-dot-dev/blood-browser) · [Playwright](https://github.com/microsoft/playwright) · [Chromium](https://chromium.googlesource.com/chromium/src/) · [Node.js](https://github.com/nodejs/node) |
| Local dictation | [Whisper](https://github.com/openai/whisper) · [whisper.cpp](https://github.com/ggml-org/whisper.cpp) · [ggml](https://github.com/ggml-org/ggml) · [miniaudio](https://github.com/mackron/miniaudio) · [Model files](https://huggingface.co/ggerganov/whisper.cpp) |
| Document reader | [PDFium](https://pdfium.googlesource.com/pdfium/) · [PDFium binaries](https://github.com/bblanchon/pdfium-binaries) |
| Optional connections | [Codex](https://github.com/openai/codex) · [Claude Code](https://github.com/anthropics/claude-code) · [Git](https://github.com/git/git) · [curl](https://github.com/curl/curl) |
| Linux desktop helpers | [libnotify](https://gitlab.gnome.org/GNOME/libnotify) · [xdg-utils](https://gitlab.freedesktop.org/xdg/xdg-utils) |
| Local model examples | [llama.cpp](https://github.com/ggml-org/llama.cpp) · [Ollama](https://github.com/ollama/ollama) · [Qwen3](https://github.com/QwenLM/Qwen3) |

The following projects informed how we organize teams, share context and present results. Blood Agency implements those features in Blood.

| Reference | Projects |
| --- | --- |
| Memory and readability | [shared-agent-memory](https://github.com/dan-calin/shared-agent-memory) · [i-have-adhd](https://github.com/ayghri/i-have-adhd) |
| Agent design references | [Paperclip](https://github.com/paperclipai/paperclip) · [OpenAI Agents SDK](https://github.com/openai/openai-agents-python) · [Headroom](https://github.com/headroomlabs-ai/headroom) · [MCP-Zero](https://github.com/xfey/MCP-Zero) · [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) · [Pi](https://github.com/earendil-works/pi) |
| Related projects we explored | [OpenCode](https://github.com/anomalyco/opencode) · [Hex](https://github.com/anomalyco/hex) |

| Development | Projects |
| --- | --- |
| Build and release tools | [PowerShell](https://github.com/PowerShell/PowerShell) · [LLVM](https://github.com/llvm/llvm-project) · [patchelf](https://github.com/NixOS/patchelf) · [npm](https://github.com/npm/cli) · [CMake](https://github.com/Kitware/CMake) · [Ninja](https://github.com/ninja-build/ninja) · [GitHub CLI](https://github.com/cli/cli) |
| GPU tooling | [Vulkan headers](https://github.com/KhronosGroup/Vulkan-Headers) · [Vulkan loader](https://github.com/KhronosGroup/Vulkan-Loader) · [SPIR-V headers](https://github.com/KhronosGroup/SPIRV-Headers) · [Shaderc](https://github.com/google/shaderc) |
| Test tools and samples | [Xvfb](https://gitlab.freedesktop.org/xorg/xserver) · [xauth](https://gitlab.freedesktop.org/xorg/app/xauth) · [Weston](https://gitlab.freedesktop.org/wayland/weston) · [xdotool](https://github.com/jordansissel/xdotool) · [xclip](https://github.com/astrand/xclip) · [scrot](https://github.com/resurrecting-open-source-projects/scrot) · [util-linux](https://github.com/util-linux/util-linux) · [OpenSSL](https://github.com/openssl/openssl) · [FLEURS](https://huggingface.co/datasets/google/fleurs) |

See [Blood’s upstream credits](docs/research.md#notices) for the libraries, data and test material credited by the language itself.

</details>

## Project status and license

This is an early preview with an English interface. Workspaces are local, with no cloud sync or team accounts. Blood is pre-alpha.

[What we tested](docs/TESTING.md) · [Safety and data flow](docs/SAFETY.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

[Source-available license](LICENSE) © 2026 dan-calin. You can do paid work and sell what you create. The app, forks and access to them must stay free.
