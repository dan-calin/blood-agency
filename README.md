# Blood Agency

Give a brief to a lead, review what the specialists delivered and decide which changes to keep. Blood Agency coordinates your own model providers from a native desktop or the terminal. It saves progress locally and can work on a separate Git copy.

**[0.9.0 preview](https://github.com/dan-calin/blood-agency/releases/tag/v0.9.0)** · Windows x64 · Linux x86-64 · English interface · [Source-available license](LICENSE)

| Download | Windows x64 | Linux x86-64 |
| --- | --- | --- |
| Desktop, CLI and local dictation | [Windows ZIP](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-windows-x64.zip) | [Linux tar.gz](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-linux-x64.tar.gz) |
| CLI only | [Windows CLI ZIP](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-windows-cli-x64.zip) | [Linux CLI tar.gz](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/blood-agency-0.9.0-linux-cli-x64.tar.gz) |

[SHA-256 checksums](https://github.com/dan-calin/blood-agency/releases/download/v0.9.0/SHA256SUMS.txt) · [System requirements](docs/BUILD.md#package-layout) · [Build from source](docs/BUILD.md)

**New here?** Choose **Take a tour** on first launch. Follow seven short steps through the workspace, from creating a project to finding files and choosing a model. The tour works offline and needs no account.

![The tour highlights the chat composer and explains how to work with one agent or a team](docs/screenshots/walkthrough.png)

**You can use this for paid work and sell what you create.** The application, forks and access to them must stay free. Read the [license](LICENSE) for the exact terms.

[Try a web app or a launch brief](docs/EXAMPLES.md) · [Quick start](docs/QUICKSTART.md) · [Chat, documents and dictation](docs/MESSAGES.md) · [Safety and data flow](docs/SAFETY.md) · [Build from source](docs/BUILD.md) · [What was tested](docs/TESTING.md) · [Upstreams and design notes](docs/research.md)

## Start here

Extract the entire package first. Keep the browser executable and `documents/` beside the programs. Desktop packages also need `voice/` for dictation and `lib/` on Linux for rendering.

| | Windows | Linux |
| --- | --- | --- |
| Desktop | Open `Blood Agency.exe` | Run `./blood-agency` |
| Standalone tour | Open `Take a tour.cmd` | `./blood-agency --tour` |
| Terminal guide | `.\agency.exe tour` | `./agency tour` |
| Check local setup | `.\agency.exe doctor` | `./agency doctor` |
| Interactive terminal | `.\agency.exe chat` | `./agency chat` |
| Terminal reference | `.\agency.exe help all` | `./agency help all` |

**To explore the app**, use **Next** and **Back** or the arrow keys. **Esc** leaves the tour. Press **F1** or choose **Take a tour** in **Settings** or **Providers** to see it again. The [quick start](docs/QUICKSTART.md) explains the screens and how to send your first request.

**For real local replies**, start a compatible server with a model loaded. In **Use a local model**, select **Find models** or enter its model ID. Save, then start with one question in **Direct**. The [local setup guide](docs/QUICKSTART.md#use-a-local-model) explains when this creates a separate project. The download includes Whisper for dictation. You supply the chat model.

### Connect another provider

1. Open **Providers** to check local installations or configure an endpoint. **Refresh status** is local. **Test** asks before sending one request. A detected CLI can still need sign-in.
2. Use **Settings → Default provider** for new projects and hires. The starter team uses Codex. Change it in **Providers → Set team provider**. Select **Local** there before sending anything if you want all five starter roles to use your own local model.
3. Open **Team** and select the pencil next to an agent. Set **Provider**, **Model** and **Reasoning effort**, or keep the provider defaults. Each role can have different settings.
4. In **Chat**, choose a starter or write a brief. Check the provider, mode limits and Git connection below the draft. Only sending it starts work. **Board** shows tasks and files. **Inbox → Daily brief** summarizes the teams without a model call.

**Try a small task first.** For a single question, use **Direct**. For a shared project, try [building a tested reading list](docs/EXAMPLES.md#a-small-web-app) or [preparing a launch with two files](docs/EXAMPLES.md#a-launch-with-two-files). Both include a brief you can paste and criteria for deciding whether the team helped.

**Upgrading from 0.6** — Close older windows and back up your private workspace first. Existing runs keep their limits and decisions. The first save upgrades the data format. Use a separate copy if you still need the old version. See [upgrade notes](docs/QUICKSTART.md#upgrading-an-existing-workspace).

You can use the terminal alone. The desktop and CLI share a directory with one writer at a time. Close the desktop before running a command that changes state. Listing status, history or Inbox from another terminal still works.

## The workspace

The first project includes Mara as lead, Theo in development, Iris in design, Leo in marketing and June in research. Add groups, projects, channels, direct chats, departments and agents. New projects offer eight team presets. Choose Mixed, Software development, Game development, Marketing, Product design, Research, Content studio or Lead only. **Autofill summary** turns an informal job description into editable instructions locally. **Use AI…** previews the two fields that would be sent to the selected provider. You review the result before saving.

![Game development team preview in the native project dialog](docs/screenshots/team-presets.png)

In **Direct chats**, use **×** to hide a conversation and **Closed chats** to reopen it with its history. In **Team**, the trash icon removes a department after you choose where its agents will move. The permanent **Project office** can take them.

Use the top-left panel button or **Ctrl+B** to hide or restore the sidebar. Your choice survives a restart.

Right-click a group, project, channel or direct chat to see its actions. Pin frequently used items, move projects between groups, or use **Archived items** to restore a project or channel with its history. Right-click a teammate, message, run, task or file for actions specific to it. **Shift+F10** opens the current chat menu.

### Write a brief

Before sending, click **Recipients**, the provider count or **Review sharing** above the attached files. Check who gets the first turn, which specialists can receive the work, where requests go, the files and the limits. Mixed teams can send content to external services even if the lead uses a local model.

- Paste images, copied files and text with **Ctrl+V**, drop files over the conversation or use **Ctrl+O**. A long paste becomes a card with its opening words and **Show in text field**. Review PDF and Word `.docx` extracts locally.
- Drag across text in a field to select it. The composer accepts 1 GiB of attachments per message, any number of images, up to 500 MiB per PDF or DOCX, and 20 MiB per text file. Agents can list ZIP members, search text and inspect binary ranges.
- Set up the microphone once. Each later click starts local Whisper dictation. Watch **Live draft** update as you speak. Press **Enter** to send or queue the final transcript, **Edit first** to review, or **Esc** to cancel. **GPU auto** tries your Vulkan GPU even with the language set to **Auto**. The live badge shows the active device. Change language, model or acceleration under **Settings → Voice dictation**.
- While the room is busy, **Enter** queues the next request. **Steer** changes the active run and can restart a provider call. Use **Manage** to inspect waiting items.
- The first launch goes straight to the welcome screen. Later launches and interactive `agency chat` can show the Blood drop. **Settings** has separate switches for the startup logo and the breathing drop in an empty chat.

See [Chat, documents and dictation](docs/MESSAGES.md) for limits, shortcuts and CLI examples.

### Read a result

After delivery, **Show team updates** reveals grouped handoffs. Your requests, decisions, system alerts and final result stay in the conversation. Long handoffs and results show the opening point and any detected testing caveat. Select **Read full message** or a section in the Board task panel. Use **Sections** to jump, **Original** for the complete reply, or **Copy contents** for the unabridged text.

![A concise task result with a verification caveat and section links](docs/screenshots/focused-task.png)

### Find a delivery

Web deliveries have actions in chat. **Open app** runs the submitted page in a separate, temporary offline browser profile. **Preview** shows a desktop or mobile capture. **Download project** saves a ZIP of the submitted project. **View changes** shows a Git diff, or **View source** shows a standalone page. Clicking the filename still opens the static file reader with **Copy path** and **Show in folder**.

**Test web apps before delivery** is on by default for new runs. Change it per project in **Edit project**. The check uses Node 24 and Edge, Chrome or Chromium. The browser runs the submitted JavaScript. Read the [browser checks guide](docs/WEB-CHECKS.md) for the offline restrictions, interaction scenarios and repair loop. A smoke check only covers page loading and basic layout.

**AI visual review** is off by default. In **Team → Edit project**, review the destination and the privacy notice before enabling it. A reviewer with image support can inspect up to three states on desktop and phone after web tests pass. One extra model call can request up to three changes, followed by a correction pass and technical retest. [See the scope and limits](docs/WEB-CHECKS.md#optional-ai-visual-review).

**Board** has **Runs**, **Tasks** and **Files** views. Press **Ctrl+F** and type a task number such as `#132` or part of a filename. Select **All chats** to include other rooms in the project. **Ctrl+K** also finds work across projects.

![A linked file opened in the conversation that produced it](docs/screenshots/delivery.png)

## Choose a mode

Use the [evaluation worksheet](docs/EVALUATION.md) to compare a lead working alone with a full team, or to try the first-launch flow with new users.

| Mode | Who works | Defaults |
| --- | --- | --- |
| Direct | One agent, no delegation or project recall | Up to 5 attempts in 60 minutes |
| Team | The lead delegates, specialists can ask one another questions and the lead consolidates | Up to 12 attempts in 60 minutes |
| Persistent | The same team with recovery and automatic retries | No call or time limit, 15 minutes of provider inactivity per attempt |

**Persistent can use your provider quota until the work ends.** In **Settings → Edit limits**, enable either or both limits and choose the inactivity timeout. Each model attempt counts, including retries and follow-up requests. Git, document extraction, page reads and local browser checks use no model calls. Parallelism defaults to three. Lower settings also constrain Team and Direct. Repeated work without progress can pause in Inbox. This protection cannot guarantee a spending ceiling.

**Codex model routing** uses Astra 6.3 when your local catalogue offers it with the required effort levels. Development, architecture and UX get High, research and QA get Medium, and routine editing gets Low. You can turn this off in Settings or override a role in Team. A requested model ID records what was sent to the CLI. Availability depends on your account.

Leave the desktop or the foreground CLI worker running while you want progress. Persistent work can resume from a checkpoint after restart. The operating system must stay awake to make progress. An interrupted request may still count against provider quota. There is no background service.

![Start a brief, check the provider and review the current limits](docs/screenshots/home.png)

*Check the connection and limits below the draft. A starter fills in a message you can edit.*

## What stays under your control

- **Providers** use local Codex and Claude Code CLI sessions, a loopback chat completions server or a custom HTTPS endpoint. Blood Agency has no account-linking step. API credentials and the optional webhook URL are read from the environment.
- **Git work** starts in an independent clone of committed code. Only the assigned developer can use the repository actions. Changes are staged and checked in the clone. The owner reviews patches and decides what to integrate. No built-in action merges, commits, publishes or pushes them.
- **Memory** lives in a project-scoped Blood graph. Add topics, observations and links. Approve or decline suggested facts. The original shared-agent-memory database remains separate.
- **Skills** are text documents. Assign one of the eight built-ins, load a reviewed Markdown file or choose Discover installed.
- **Browsing** uses the bundled Blood Browser CLI for public page reads. Enable it globally and for the agent, then select exact allowed hosts.
- **Escalation** persists questions in Inbox before requesting an OS alert or an optional HTTPS webhook.

![Local daily brief for two test projects](docs/screenshots/brief.png)

*The sidebar shows which teams need a reply. Live work, pauses and new results are visible without switching projects.*

### Before running unattended

Use a small trial brief first. Check the selected providers and data they may receive. Start with Git checks. Node and Blood test profiles execute code locally and are appropriate only for trusted work. A Git clone does not isolate processes from the computer. Read [Safety and data flow](docs/SAFETY.md).

Blood is pre-alpha. The current version uses local JSON checkpoints, has no team login system or cloud sync, and relies on the available CLI versions. See [Validation](docs/TESTING.md) for the tested environments and limits.

## Source layout

- `core/` contains the Blood model, directory, state transitions, permissions, memory graph, provider adapters, browser, Git and reporting.
- `desktop/` contains the Blood UI window, controls, canvas art and interaction tests.
- `cli/` contains the Blood command-line entry point and interactive chat.
- `documents/` is the Blood companion for DOCX extraction and PDF text reading through PDFium.
- `voice/` contains the small C++ adapter for whisper.cpp and miniaudio. The desktop manages dictation from Blood.
- `scripts/` and `tests/` contain build helpers and external test fixtures. `browser-checks/` contains the offline browser runner. These tools and the Node repository profile use Node.js.
- `workspace.blood` pins the compiler and local package graph. The build fetches matching upstream UI packages.

Read [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md) before sharing a change or reporting a sensitive issue. Third-party components retain their own licenses. Notices are distributed beside the binaries. The [upstream register](docs/research.md) distinguishes runtime dependencies from research references.
