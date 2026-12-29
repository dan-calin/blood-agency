# Safety and data flow

Blood Agency 0.7 is a local preview. Use a non-sensitive test project to learn its behavior. Check the actual files and test evidence before trusting a result. Model responses and imported instructions can be wrong or misleading.

## Before an unattended run

1. Verify every active agent's provider. A different provider can receive a delegated task, a teammate's reply or a relevant memory excerpt.
2. Choose a small budget, limit parallelism and test a single brief. Persistent defaults to no time or call limit. Optional limits are 1–250 model attempts and 1–1,440 minutes per allowance. Parallelism ranges from one to eight tasks. Automatic transient retries range from zero to three. A model provider may charge for an interrupted request.
3. Keep browser use, webhooks and repository test profiles off until you have reviewed the access they need. The owner controls all three.
4. Use an isolated operating system account or disposable machine to run code. A trusted test suite can still load a model-generated change.
5. Keep the computer awake and leave either the desktop or `agency work` running. Review Inbox after a restart. Use **Stop** to abandon a run. Files already created in the isolated copy remain available.

A model attempt is reserved before its process launches, including retries and local models. A launch failure can consume an attempt. Git, page reads, offline browser checks and local file operations do not consume attempts. An agent's next request after a tool result does. Money and token limits must be managed at the provider. New budget settings apply to new runs and explicit extensions. A deadline can interrupt work. Time spent asleep or paused still advances the clock.

Persistent uses a sliding idle timeout of 15 minutes per provider process by default. Output on stdout or stderr resets the timer. A model may be reasoning silently and a noisy process may make no progress. Separate connection, response-size and local tool limits still apply. Direct and Team keep fixed per-call timeouts.

Loop protection warns on repeated evidence and asks for direction after four consecutive repeats. Six consecutive failed repository checks or six failed browser submissions can also pause the task. Tracking is bounded and cannot detect every possible cycle. New work can continue indefinitely under an unlimited policy. Always use explicit limits where quota matters.

The lead is the final reviewer. Large handoffs are shortened. A review that exceeds its context allowance prioritizes recent owner answers, the latest handoff from up to eight contributors, their file labels and recent exchanges. The full messages remain available in the app. It can delegate project work, request revisions and ask the owner. A specialist can ask a teammate for input but cannot assign new work orders. The scheduler limits delegation depth and duplicate recipients. It prevents a failed recorded repository check from being reported as a successful completed run. A text answer alone is no evidence that code or tests ran. Look for the app's Git or test receipt.

## What leaves this computer

| Action | Data used |
| --- | --- |
| **Take a tour**, `--tour` and `agency tour` | The in-app tour displays the open workspace and saves dismissal of the welcome screen on first use. It creates no tasks, sends no messages and calls no provider. Existing jobs continue to run. The standalone desktop and terminal guides skip the workspace and writer lock entirely. |
| **Find models** and `agency local-models` | An explicit request for model IDs to the selected localhost server. No conversation, file, API key, proxy or HTTP redirect is used. Saving a local model sends no prompt. |
| Opening the UI, listing status, editing settings, template autofill, searching, recalling memory, reading the daily brief | Local operations. No model request is needed. Opening a workspace with a previously active persistent run can resume work when auto-resume is enabled. |
| Sending a message | The selected provider gets the owner request, agent identity and instructions, relevant skill text, bounded history from that room and current task context. Team turns can include the project brief, roster and approved memory. |
| Agent collaboration | Specialists receive the owner's goal and their assignment. Handoffs can contain source excerpts, evidence or draft content. The lead's provider receives handoffs. A project channel retains messages sent there, including single-recipient messages in that same channel. |
| Use AI in the agent profile | One request with a fixed instruction, the proposed job title and the description. Existing role text, project files, memory and conversation history are excluded. Local Autofill sends nothing. |
| Test connection | One fixed prompt asking for a connectivity reply. The provider can charge for this. |
| Repository inspection | Selected tracked text, paths, patch excerpts and test diagnostics can reach the assigned developer's provider. The repository is never uploaded as a whole by the app. |
| Browser request | The target host receives an HTTPS GET for the proposed URL. A bounded Markdown excerpt returns to the requesting agent. |
| Offline web checks, live app and fresh preview | Submitted HTML and scripts run in a fresh local browser context with request interception, offline mode and Chromium sandboxing. Bounded failure diagnostics can reach the developer's provider for repairs. Preview images are stored locally. |
| **AI visual review** (off by default) | After successful checks, up to six screenshots of the submitted page and a review prompt can go to the chosen agent's provider. Visible private content can appear in the images. Feedback can reach the team. Direct requests skip this review. |
| Desktop alert | Generic text asking the owner to open Inbox. |
| Webhook | A small JSON object with the event name, decision ID and generic content. No brief, answer or question is included. |

Codex and Claude Code use separately installed CLIs and their existing authentication. Codex is requested in ephemeral read-only mode with tool restrictions. Claude uses print mode with an empty built-in tool list, no session persistence and hooks disabled. A CLI upgrade or organization policy may change supported options. The app does not ask you to paste account cookies, passwords or subscription tokens. The provider, its CLI, the endpoint and the machine remain trust boundaries. Child programs can have their own logs, settings, environment and network behavior.

For a local endpoint, HTTP is accepted only at `127.0.0.1` or `localhost`. Other custom endpoints require HTTPS. URLs containing inline user information or query strings are refused for model endpoints. For bearer authentication, enter an environment variable **name** in the provider profile. Configure the value outside Blood Agency before starting the process. Do not put secrets in a URL, role description, skill, file, prompt or memory note.

## Attachments, dictation and queued work

Look at **Recipients** or **Review sharing** below the draft before sending. It lists the first recipient, possible delegates and question recipients, destinations, model settings, limits and attachments. Check for a separate screenshot recipient when AI visual review is enabled. A local lead does not guarantee a local team. A server listening on this computer may itself forward requests. A routing preview reflects the current configuration and cannot certify what an external provider does with the content.

Pressing **Ctrl+V** in chat reads a supported selection from the clipboard. Dropping an image or local file on a conversation adds it to that room’s draft. Review all cards and the recipient before sending. These are copy operations. A plain text path stays text.

The inspector opens saved task records. An agent cannot link arbitrary local paths through its message. For HTML the app builds a limited static document in memory and asks the bundled browser to render a 960 × 720 viewport without JavaScript or external resources. The local renderer receives this markup as a process argument. **Show in folder** reveals the file. Opening the original yourself in another app may run scripts or load remote content.

Opening a file for review and extracting text from a PDF or DOCX happen on this device. A separate reader process gets the document bytes. Use trusted inputs. Process separation and size limits do not make an untrusted file safe. Check the extract for unintended text. A pasted or extracted instruction is untrusted content, even if it appears to come from a colleague.

Once you submit a message, its text, filenames and attached content can reach the selected provider. This includes image bytes and their original metadata. PDF and DOCX inputs become editable text before submission. In Team and Persistent modes, the lead and delegated agents may receive the attachments more than once. Providers have separate policies and context limits. Use a separate direct chat for a single recipient.

File requests use attachment numbers within the current run. For a ZIP, the app lists safe member names and reads selected member bytes in memory. It rejects path traversal, absolute names and common credential filenames. Nothing from a ZIP or binary is executed. These checks cannot identify every secret. Review the entire archive before sharing it. Binary previews can expose strings or metadata. Each follow-up is subject to the same call limit.

Whisper processes recorded audio or a selected audio file locally. The first use starts capture with **Save & start**. After setup, clicking the microphone starts recording immediately. Press **Esc** to cancel or **Edit first** to inspect the transcript. **Enter** sends the whole draft after transcription or queues it behind active work. Live hypotheses are temporary and can change. They are kept out of the saved conversation and agent requests. A recording is held in memory by the local adapter. Blood Agency does not upload the audio or write a recording to its data directory. Only text you choose to send enters the conversation. The source of an imported clip stays on disk. Use only a trusted `voice/` directory, which contains an executable.

Queued messages can run automatically when the previous task ends. Review waiting items before leaving a worker running. A restart may dispatch ready messages. Closing a direct chat hides it and preserves its work. Removing a department transfers its agents without revoking their provider or browser settings. **Steer** may interrupt an in-flight call, which can still incur a charge. It cannot reverse completed actions.

## Browser and notifications

Global browser access is off initially. Enable both the global switch and the agent's permission. Use exact host names, separated by commas. Subdomains need their own entries. Use only public hosts you trust. A host list cannot prevent an allowed host from serving private content, changing DNS or logging a URL. Never include confidential values in a URL.

The page reader uses curl for a bounded GET with no automatic redirects, then passes HTML to Blood Browser with scripts and remote assets disabled. It does not share a logged-in profile, post data, click forms, crawl a whole site or provide a search engine. Complex pages may require an owner-supplied excerpt. Pages are untrusted inputs.

The in-app Inbox is the durable record. Windows requests a notification using Windows PowerShell and the system tray. Linux uses `notify-send` if available. OS settings may suppress either. The optional HTTPS webhook is off by default. Set the `BLOOD_AGENCY_WEBHOOK` environment variable outside the app, then enable it in Settings. Use a trusted private endpoint. Do not save the webhook URL in your project. A sample request has this shape.

```json
{"event":"decision.required","id":204,"content":"Blood Agency needs your input. Open Inbox item #204."}
```

Delivery is best effort. Each newly recorded decision gets its own webhook attempt. A burst of decisions can share an OS notification. A delivery failure leaves the decision in Inbox. There is no remote answer or command endpoint.

## Delivered web apps

**Team → Edit project → AI visual review → Set up** shows what images can leave the computer, the recipient and the extra call before you choose **Save and enable**. Grant this permission only for projects whose rendered content you can share. The review request uses a fixed prompt and screenshots. The page itself may display account names, keys, customer data or code, and there is no automatic redaction. Use test data. Select **Turn off** and save to revoke future submissions, including a pending review that has yet to start. Disabling review cannot recall data already sent. Check the [review and correction flow](WEB-CHECKS.md#optional-ai-visual-review).

[Web verification](WEB-CHECKS.md) is independent of public browsing. We enable it for new runs by default. It can execute generated JavaScript even with the Git-only profile selected. To avoid this, turn off **Test web apps before delivery** in the project before sending a request. Use the static file reader and diff. **Open app** and a new **Preview** capture still run page code on request. A passed check records only the interactions actually exercised. Treat downloaded projects as untrusted and review their contents before running them outside the app. The ZIP exclusion list cannot find arbitrary secrets in source files.

## Git and files

Only connect a local Git repository that you trust. This version expects a directory with a real `.git` directory and a commit. It omits working-tree edits, submodules and dependency installation. The first repository request creates a fresh shallow clone, disables hard links and removes `origin`. It records the base commit. Model actions can request a bounded path listing, read up to four tracked text files, or supply complete text replacements for up to six files. The app checks relative paths, common sensitive names, binary content and file-size limits. Unsupported paths include hidden files, device names and spaces in tracked file names. The repository's own root path can contain spaces.

The developer can propose small textual changes. Existing files above 64 KiB cannot be overwritten. File reads and supplied context can be truncated. A change request has a combined 160,000-byte limit. The app runs Git through argument lists with interactive prompting, automatic hooks and external diff helpers disabled. The temporary clone is disconnected from the original remote. The app has no action for committing, pushing or applying the changes to the owner’s repository.

| Check | What it proves |
| --- | --- |
| Git checks | The staged diff passed `git diff --cached --check`. No application tests ran. |
| Node tests | The trusted Node 24 test process ran inside the copy, with a limited environment and file access scoped to the copy. |
| Blood tests | The trusted project ran `blood test --dev` inside the copy with the installed compiler. |

A Node test exit with no recorded passes is treated as a failed check. For test profiles, the app records the staged Git tree before running the suite. It checks the base revision, staging area and tracked worktree again afterwards. The check does not cover every possible side effect or untracked file. Test code can affect system resources. The [Node permission model](https://nodejs.org/download/docs/latest-v24.x/api/permissions.html) reduces accidental access and is not a sandbox for hostile code. Blood tests also require trust. The upstream [Blood project](https://github.com/anomalyco/blood) describes the compiler as pre-alpha. Use Git checks alone for untrusted work and verify code separately in an isolated environment.

Drafts and cumulative patches remain in the agency data directory. Treat all outputs as untrusted. A JSON badge means the text parsed. It makes no semantic guarantee. Open patches as text, review them and verify the exact revision you plan to integrate.

## Local storage and recovery

| Platform | Default directory |
| --- | --- |
| Windows | `%LOCALAPPDATA%\Blood Agency` |
| Linux | `$XDG_DATA_HOME/blood-agency` or `~/.local/share/blood-agency` |

Set `BLOOD_AGENCY_HOME` to another absolute directory for a separate workspace. Keep it outside any project repository. Use a private directory on a local filesystem. Linux creates a new home directory with mode 0700. Checkpoints are plain JSON. Local files and attachments are unencrypted. Use OS disk encryption and access controls where needed.

- `agency.json` contains projects, roles, configuration, messages, queues, closed chat flags, pending decisions, tasks, suggestions, drafts and the memory graph.
- `agency.previous.json` keeps only the previous checkpoint. Upgrading a version 1 workspace also keeps `agency.v1-<digest>.json` with the pre-upgrade history. Protect that copy the same way as the active file. Back up the directory separately.
- `runs/RUN_ID/TASK_ID/` contains drafts and patches. Copies use `runs/RUN_ID/copy-…`.
- `attachments/` holds content-addressed copies of submitted or queued files, including image bytes and extracted text. Closing a chat or removing a waiting item does not erase those copies. Unsent composer drafts stay in memory until the session ends.
- `reports/` contains Linux desktop exports. User-selected exports can live elsewhere.

Use **Settings → Show data folder** or `agency status` to locate the workspace. Close writers before moving it, and back up the entire directory. Only one process owns the writer lock. A second desktop can show a read-only snapshot. A second CLI writer is refused. A broken or unsupported checkpoint is left untouched.

For recovery, close the desktop and CLI, preserve a copy of the entire directory, and inspect `agency.previous.json` in a separate private test directory with `agency status`. Restore only a known-good checkpoint while writers are closed. A restored checkpoint may repeat an in-flight call, so review open work and budget before resuming.

Memory checks catch common credential patterns and cannot detect all secrets. Declining or forgetting a note removes it from future graph recall. Older checkpoints, exported reports, chat history, provider records and files are separate copies. The app never opens or changes the machine's shared-agent-memory graph.
