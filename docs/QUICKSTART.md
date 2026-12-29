# First project

## Explore without an account

![Welcome screen with tour, local model, provider and skip options](screenshots/welcome.png)

Choose **Take a tour** to see where to work. **Next** and **Back** move through the actual screens. During the tour the highlighted controls are for orientation. Exit the tour before using them. **Skip for now** opens Studio directly.

| Stop | What to look for |
| --- | --- |
| Projects | Use the **+** to create a project with a team preset and brief. |
| Team | Select an agent to set their role, skills, provider, model and reasoning effort. |
| Chat | Attach files and choose Direct, Team or Persistent. Check **Recipients** before sending. |
| Inbox | Answer a question or open **Daily brief** for an overview. |
| Board | Search for a task number, an agent or a filename with **Ctrl+F**. |
| Memory | Save a project rule with **Add observation** or review a suggestion. |
| Providers | Choose a local model or set the team provider. **Test** sends one request after confirmation. |

On first launch, finish with **Open Providers** or **Go to chat**. To replay, press **F1** in the workspace or choose **Take a tour** in **Settings** or **Providers**. Replay returns to the page you started from. The tour leaves your drafts and team assignments in place. Existing work can keep running in the background.

![The third stop highlights the chat composer and explains when to use each mode](screenshots/walkthrough.png)

**Keyboard** — Press Tab then Enter on the welcome screen. Use the right and left arrows for the next and previous steps. Press Esc to leave.

| Explore separately | Windows | Linux |
| --- | --- | --- |
| Desktop | Open `Take a tour.cmd` or run `& '.\Blood Agency.exe' --tour` | `./blood-agency --tour` |
| Terminal | `.\agency.exe tour` | `./agency tour` |

The separate desktop tour opens an empty Studio in memory and closes when you finish. The terminal guide shows example commands without executing them. Both work with your workspace closed or locked. In an interactive terminal, press Enter to advance, `b` to go back or `q` to quit. Piping prints the whole guide. Add `--json` for the steps as structured data.

**Screen readers** — Windows exposes UI Automation controls. The Linux desktop currently lacks an AT-SPI connection. The terminal guide works in an accessible terminal. Full NVDA and Orca sessions still need testing.

## Use a local model

1. Start a chat completions server you trust on this computer. Load a model and note its ID. The desktop package includes a speech model for dictation. Chat models and their servers are installed separately.
2. Choose **Use a local model** on the welcome screen or in **Providers**. Enter the full chat URL. The default is `http://127.0.0.1:11434/v1/chat/completions`.
3. Select **Find models** to request the server's list. Choose an ID or enter one manually. Listing is optional. Some servers support chat without listing their models.
4. Check which project will change. On a fresh workspace the entire Studio team switches to this model. In a workspace you have used, the app creates a separate **Local studio** project. **Also use for new projects and hires** changes the future default. Saving sends no prompt.
5. Start in **Direct** with a simple question. For example, ask Mara for the sum of 26 and 15. If the model answers, try your own request. Choose **Team** when the model can follow structured instructions and handle a larger context.

![The chat URL, model selector and project scope in the local setup window](screenshots/local-setup.png)

If you already have llama.cpp and a compatible GGUF file, you can serve it on the default port with the following command. Replace the file path. Leave the terminal running while you work. If port 11434 is occupied, pick an unused port in both places.

```text
llama-server --model "path/to/model.gguf" --alias my-local-model --host 127.0.0.1 --port 11434 --no-webui
```

Choose `my-local-model` in the app. This example uses a server on your machine. It does not install a model or sign in to a hosted provider.

If the server is unavailable, check the port, model ID and running process. **Configured** only means the app has settings. **Providers → Test** sends one fixed prompt. For a private setup, check the server's own network behavior and any other destinations under **Recipients**.

## Choose a provider before sending a brief

**Providers → Refresh status** checks executable availability and configuration. It makes no connection test. **Test → Send test** requests one fixed reply from that saved provider. It can use quota, and includes no agency conversation, skill, project memory or repository content. The provider's own policies and local configuration still apply.

| Initial ID | Connection | Setup |
| --- | --- | --- |
| 1 | Codex | Install the Codex CLI and sign in there with `codex login`. Check the role policy in Settings. |
| 2 | Claude | Install Claude Code and sign in there with `claude auth login`. |
| 3 | Local | Start an OpenAI-compatible chat completions server on this computer. Edit Local to match its URL and installed model. |
| 4 | Custom | Configure an HTTPS chat completions URL, a model ID and an optional credential variable name, then enable it. |

Only use trusted providers. The local example starts with `http://127.0.0.1:11434/v1/chat/completions` and `qwen3:8b`. You install and start the chat model separately. Whisper only handles dictation. The server must accept non-streaming chat completions and return a text message at `choices[0].message.content`. A model that follows JSON instructions is important for multi-step work. Plain text is treated as a final answer.

When the server supplies `finish_reason`, the app accepts `stop`, `eos` or `end_turn`. A length limit, filter or incomplete response requires your decision in Inbox before the run can continue. If the server omits this field, the app must rely on the message content.

In **Settings → Default provider**, choose the provider for future projects and hires. In **Providers → Set team provider**, choose the provider for all existing agents on the currently selected project. Finish or stop any open runs in that project before this bulk change. Open a profile in **Team** for an individual override.

### Local-only CLI setup

The snippets below assume `agency` is on your PATH. Otherwise substitute `.\agency.exe` in PowerShell or `./agency` on Linux. Use your actual model ID. No Claude or Codex account is required for these local commands.

```sh
agency local-models
agency local qwen3:8b --default
agency recipients 101 --mode direct
agency chat 101 --mode direct
```

These IDs assume a fresh workspace. Use the room printed by `agency local` on an existing installation. Omit `--default` to keep the provider default for future projects. Both local commands accept `--endpoint http://127.0.0.1:8080/v1/chat/completions` for a server on a different port. A new call to `agency local` can create another project. To update an existing configuration use `agency provider` and `agency use` instead. Run `agency help` for the short guide or `agency help all` for the reference.

For a strictly local agency, keep **Blood Browser** and **HTTPS webhook** off. You can also disable the unused providers with `agency provider 1 --enabled off` and `agency provider 2 --enabled off`. Check that the local model server itself keeps data local.

In interactive terminals you can type as soon as the first prompt appears. Use `agency set startup-motion off` to skip the startup logo on future launches. In interactive chat enter `/help`, `/mode persistent`, `/agents`, `/runs`, `/brief`, `/room ID` or `/quit`. The current job runs while you type. Follow-ups wait in order. `/steer RUN_ID TEXT` adjusts an active run. Use `/attach PATH`, `/queue` or `/unqueue MESSAGE_ID` to manage files and requests.

## From brief to handoff

The starter project pairs Mara, the lead, with Theo in development, Iris in design, Leo in marketing and June in research. For a new project, choose Mixed, Software development, Game development, Marketing, Product design, Research, Content studio or Lead only.

![Game development preset with the proposed team and its roles](screenshots/team-presets.png)

Create a group from **New group**. Add a project using the plus by the group. Select one of the eight presets and check the roster preview before creating the project. You can change the roster later. Use **Team → New department** and **Add agent**. A plain-language description plus **Autofill summary** creates an editable role template on this device. Choose skills and a provider. To promote a specialist, open the profile and enable **Make this agent the project lead**.

### Choose a model for one agent

On a new workspace or the first upgrade from 0.6, Blood Agency checks the local Codex catalogue. If it lists `gpt-6.3-astra` with Low, Medium and High, **Use Astra 6.3 by role for Codex** starts enabled. Availability still depends on the account. A missing catalogue leaves routing off. Use `agency set astra-roles on` or `off` to choose manually.

The assigned developer, engineers, architects, UI/UX roles and technical artists request High. General research and QA request Medium. Routine editing uses Low. Role names and skills inform this choice. Inspect **Team** to check the effective setting. Manual model and effort choices take priority. The policy leaves other providers alone. An agent snapshot records the requested model and effort for its latest attempt. It cannot confirm which server processed the request.

Open **Team** and click the pencil beside the person. Set **Provider** first. Select **Model** to inherit the provider setting, choose a known model or type its exact ID. Select **Reasoning effort** and **Save changes**. A new provider clears the previous overrides. Selecting **Provider default** clears just that field. A call already in progress keeps its original settings.

![Agent profile showing model and reasoning effort](screenshots/agent-profile.png)

Codex choices come from the local CLI catalogue when available. Claude offers aliases and exact IDs. Local and custom servers receive a `reasoning_effort` field only when set. Leave it at the default for a server that does not support that option. Availability and cost depend on the provider, model and account. The effort named `persistent` on some Codex models and Blood Agency’s **Persistent** run mode are independent.

```sh
agency agents
agency edit-agent 102 --model MODEL_ID --effort high
agency edit-agent 102 --model default --effort default
```

### Draft instructions

The instructions field is a multiline editor. Click and drag to select, press **Enter** for a new line and use **Ctrl+Z** or **Ctrl+Y** to undo or redo. **Save changes** commits the profile. **Cancel** discards the edits.

**Use AI…** is optional. Review the job title, description and destination. **Send request** uses one provider call. **Back to profile** keeps your existing instructions. **Use instructions** replaces the editable draft. You still need to save the profile. The CLI equivalents print a suggestion without modifying an agent.

```sh
agency autofill "Growth strategist" "Prepare a campaign and define a success measure"
agency autofill "Growth strategist" "Prepare a campaign and define a success measure" --provider 3
```

The first command uses the local template. The second one requests one model response.

### Follow a task across roles

Try this brief with a configured team.

> Plan a two-week launch for our project tracker. Research should list assumptions, Design should sketch the onboarding flow, Marketing should draft the invitation, and Development should identify technical risks. Have Marketing ask Research about the audience. Bring me one plan, proposed success measures and any unanswered questions. Do not publish or contact anyone.

Team members can work concurrently. Only the lead delegates work orders. Specialists can ask other members for missing information. The scheduler prevents cycles, duplicate assignments within a turn, and delegating outside the project. The lead receives the handoffs, reviews evidence and produces the final result. A failed technical check prevents the lead from closing the run as successful.

The sidebar shows **Reply** when a decision is waiting, **Live** while a team is working, **Paused** for suspended work and **New** when a result has arrived elsewhere in this window. Open the conversation to clear **New**. Incoming activity in another room leaves your current transcript in place. Use **Read full message** on a long reply or report to view or copy all its text.

**Ctrl+B** hides or restores the sidebar, including after you restart. The panel icon stays at the top left. **Ctrl+N** starts a direct chat. **Ctrl+K** searches across projects. **Ctrl+O** chooses a file. Paste a screenshot, copied files or text with **Ctrl+V**, or drop files over the conversation. **Enter** sends or queues the message. **Steer** redirects an active run. The microphone remembers your first setup. Click to listen and press **Enter** to send. **Edit first** puts the transcript in your draft. **Esc** cancels recording. See [Chat, documents and dictation](MESSAGES.md).

Right-click a group to collapse, pin, rename or remove it. If it contains projects, choose where to move them first. A project menu opens its board, files, team or memory. **Move to group** lets you choose an existing group or create one. Right-click a channel or direct chat for its tasks and files. **Shift+F10** opens this menu for the current chat. Use the arrow keys and **Enter** to select an action, or **Esc** to dismiss it.

![Project menu in the sidebar](screenshots/context-menu.png)

**Archive project** and **Archive channel** hide inactive work. Reopen it from **Archived items** under Projects. Restore the project before restoring one of its channels. Keep at least one project and one channel per project open. Finish or stop outstanding work and empty its queue before archiving. To find inactive items in the terminal, use `agency projects --archived`, `agency rooms --archived` and `agency rooms --closed`. Use `agency restore-project PROJECT_ID` or `agency restore-channel ROOM_ID` to bring back archived items.

Follow a filename or task link in chat to see the delivery in a side panel. On **Board**, choose **All chats**, press **Ctrl+F** and type a filename or a number such as `#132`. **Tasks** lists assignments and **Files** lists saved outputs. To see only tasks assigned to Theo, type `@Theo` or right-click Theo and choose **View tasks**. A search for `Theo` also finds mentions in other people’s briefs. **Copy path** and **Show in folder** point to the actual saved file. **Esc** closes the panel.

Use **New direct chat** (Ctrl+N) for a private history with one agent. Selecting Direct as a mode inside a project channel still puts the message in that channel. Separate direct chats have their own histories and exclude project memory, briefs, repository actions and delegation.

Use **×** beside a direct chat to hide it. In the same project, choose **Closed chats → Reopen** to bring back its history. Closing a chat leaves any active work and pending decisions in place. To delete a department, open **Team**, click its trash icon and confirm where to move its members. Their conversations and assignments remain intact.

## Organize agents in the terminal

The starter workspace has group 10, project 100, team room 101 and lead 102. New IDs are printed as each object is created. Substitute the IDs printed by your workspace.

```sh
agency groups
agency presets
agency project 10 "Summer launch" --preset marketing --brief "A pilot for small design teams"
agency departments
agency agents
agency agent 100 103 Sage "QA engineer" --summary "Check release changes and reproduce defects" --skills 16
agency edit-agent 104 --provider 3 --web off
agency channel 100 "Release notes"
agency direct 104 "Engineering desk"
agency rooms
```

The keys are `mixed`, `software`, `game`, `marketing`, `design`, `research`, `content` and `lead`. Omitting the preset uses Mixed. For example, `agency project 10 "Night Racer" --preset game` creates a game director and four specialists. `--empty` is shorthand for `--preset lead`.

Use `agency close-chat ROOM_ID`, `agency rooms --closed` and `agency reopen-chat ROOM_ID` for direct chats. `agency delete-department DEPT_ID --move-to OTHER_ID` moves everyone into another department in the same project. Omit `--move-to` for Project office. The CLI applies this change immediately.

Set a lead from the project roster or use `agency lead AGENT_ID`. The global default applies to a newly created project and to subsequent hires. It never rewrites older agent assignments by itself.

## Persistent work and owner decisions

Choose **Persistent** from the mode picker and set clear acceptance criteria. It starts without a call ceiling or a deadline. The line beneath the composer opens the provider list, run limits and optional Git setup. A provider test applies to this session. A successful connection test does not guarantee access to every model.

**Settings → Edit limits** can set either limit independently for new runs and extensions. The example below opts into limits. Use `agency set calls unlimited` and `agency set minutes unlimited` to remove them. This leaves Direct and Team capped. Use `agency settings` to check the current settings. Queueing a brief lets you inspect the configuration before starting a worker.

```sh
agency set calls 18
agency set minutes 480
agency set idle-minutes 15
agency set parallel 3
agency set retries 1
agency set auto-resume on
agency send 101 "Prepare the launch plan, verify the draft and flag open decisions." --mode persistent --queue
agency work
agency brief
agency inbox
```

The worker exits when no active work remains. Exit code 3 means at least one unresolved decision is in Inbox. Use `agency answer DECISION_ID "Your answer"` or `agency stop RUN_ID`.

- For a deadline or call limit, select **Review limits**. `agency answer DECISION_ID extend` applies a new allowance from your current settings. For a Persistent run, `agency answer DECISION_ID unlimited` removes both caps for that run only. You can leave the decision open.
- For a loop warning, review the saved work and give one different next step or stop. The worker pauses a repeating task and retains the Git copy, tests and existing files. It warns after two consecutive steps without new evidence and pauses after four. A different inaccessible path does not count as progress. Parallel responses count as one round. Repeated failed checks warn at three and pause at six. Different answers can still be unproductive. Set limits for a hard ceiling on attempts or time.
- A Persistent attempt stops after 15 minutes without output by default. Change this with **Idle timeout** or `agency set idle-minutes N` (1–1440). A quiet provider can be busy internally. The timer measures output the app can see. A retry counts as another model attempt.

**Board → View run** shows assignments, check results, files and the final response. **Inbox → Daily brief** includes non-direct runs active in the last 24 hours plus older open work and outstanding proposals. It is assembled on this computer without sending a prompt.

![Daily brief showing a project waiting for a decision and another with two files ready](screenshots/brief.png)

```sh
agency runs
agency tasks
agency history 101
agency files
agency show RUN_ID
agency export RUN_ID report.md
```

Use a new destination for CLI export. On Windows the app offers a save dialog. On Linux the desktop writes to the `reports` subdirectory of the data folder. Keep the process open and the computer awake during a shift. A closed app does no work. On restart interrupted persistent calls can run again. An ordinary interrupted Team or Direct mission pauses for manual resumption.

## Upgrading an existing workspace

Close other writers and copy the whole private workspace before upgrading. When you open an older format 1 workspace, Blood Agency reads it in memory. Read-only commands leave the original unchanged. Before writing format 2, the first save preserves the original JSON as `agency.v1-<digest>.json` in the same directory. That file survives later saves. It contains private data. Keep an independent backup of the entire folder including attachments and Git copies for a full rollback.

Historical call counts now exclude Git and browser tasks. Old runs retain their own ceilings and unanswered decisions. The old default pair of 18 calls and 480 minutes becomes unlimited for future Persistent work. A custom pair remains in place. A pair manually set to exactly the old defaults is indistinguishable from those defaults.

## Memory and skills

For example, add **Checkout** and **Billing** as topics, link Checkout to Billing with **uses**, and record the decision “Guest checkout comes first.” When a later Team or Persistent brief mentions checkout, keyword matches and related topics help choose which approved notes to include. The graph belongs to the project. Direct mode skips this recall.

![Linked project topics and an observation in the example workspace](screenshots/memory.png)

Open **Memory → New topic**. Add short observations and link topics with a relationship. Select **Review** to accept or decline agent proposals. Only approved notes are eligible for recall. Review is a human decision. It does not use a second model.

```sh
agency topic 100 Checkout --kind Feature
agency topic 100 Billing --kind Service
agency topics
agency note 100 "Guest checkout comes first." --topic CHECKOUT_ID
agency link 100 CHECKOUT_ID "uses" BILLING_ID
agency recall 100 checkout
agency notes
agency accept-note NOTE_ID
agency forget NOTE_ID
```

**Skill library → Discover installed** lists one level of `SKILL.md` in the current user's `.agents/skills`, `.codex/skills` and `.claude/skills` folders, in that order. Matching folder names appear once. The list is capped at 600. Select a document to review it, save it, then assign it to agents under **Team**. **Add skill** also accepts a local Markdown path. To use a public skill, inspect its source and license first, save the Markdown locally and import only the text. Companion scripts, files and plugins are not imported.

```sh
agency discover
agency skill "Release checklist" "/absolute/path/to/SKILL.md"
agency skills
agency edit-agent 104 --skills 12,16
```

`--skills` replaces the assigned list. Imported text can reach each assigned agent's provider. Keep secrets and untrusted instructions out of it.

## Repository work

1. Use a trusted local repository with a `.git` directory and at least one commit. Save the changes you want included in a commit first. The copy omits uncommitted edits.
2. Open **Team → Connect Git**. Choose the path, one developer and **Git checks**, **Node tests** or **Blood tests**. A trusted test profile executes project code locally. Confirm only if that is acceptable.
3. Ask the lead to delegate inspection and the change to that developer. Include what should pass. The copy is made when the developer first requests repository access.
4. Review the status and individual patch files in **Board → View run**. The latest patch is cumulative. Older patches may contain intermediate failures. **Show copy** opens the isolated directory when supported.

```sh
agency repo 100 "/absolute/path/to/repo" --developer 104 --checks git
agency send 101 "Have Theo inspect the repository, fix the issue, run the configured checks and report evidence." --mode persistent
agency checkout RUN_ID
agency files
agency detach 100
```

On Windows use a full Windows path such as `C:\Work\Project`. The default Git check runs `git diff --cached --check`. That checks the staged diff for whitespace errors and conflict markers. It does not run a test suite. Node uses the Node 24 built-in test runner and permissions. Blood runs `blood test --dev` with the available toolchain. There is no arbitrary command entry, dependency installation or automatic integration.

To inspect the proposed change, use `git -C "COPY_PATH" diff --cached`. To check compatibility without applying a patch, use `git -C "ORIGINAL_PATH" apply --check "PATCH_PATH"`. The owner decides which changes to integrate.

## Notifications and browsing

Inbox always records decisions. Use **Settings → Test desktop alert** to ask the OS for a sample notification. Windows notification settings and focus modes can hide it. On Linux install `notify-send` and run a desktop notification service. For optional webhook setup, see [Safety and data flow](SAFETY.md).

Turn on **Blood Browser** globally, edit the allowed host list under **Edit limits**, and grant the individual agent access. Supply a public HTTPS URL in the brief. The browser reader returns limited text and a source URL. It cannot use your normal browser session, log into a site or submit a form.

Try supplying one approved documentation URL and asking the researcher to quote the relevant setting and link the page. For a JavaScript-only page, attach an excerpt instead. [Testing a web delivery](WEB-CHECKS.md) uses a separate offline browser and does not require permission to read websites.
