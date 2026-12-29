# Validation for the 0.9.0 preview

These engineering checks demonstrate specific behaviors. Model quality and user acceptance require separate evaluation.

## First launch and local work

- `node tests/onboarding.mjs PATH_TO_CLI` reads the terminal tour with an inaccessible workspace, checks plain and JSON output and verifies that replay leaves an existing queue untouched. A loopback fixture covers local model discovery, Direct replies and recipient previews. `tests/terminal.mjs` checks navigation in a real terminal.
- `node tests/visual-review.mjs PATH_TO_CLI` uses a real browser with a scripted reviewer. It checks opt-in, one- and three-state captures in both viewports, private prompt exclusions, Direct, invalid replies, correction requests, budget exhaustion, changes in permission and modified images. `tests/web.mjs` also exercises a correction in a Git copy followed by a technical retest.
- `desktop/onboarding_tests.blood`, `desktop/access_tests.blood` and `desktop/writing_tests.blood` cover the welcome screen, tour geometry at three window sizes, dismissal, draft safety, workspace restoration, multiline selections, editing, focus order, sharing pages and the narrow consent dialog. They use synthetic data.
- `tests/windows-ui.ps1` checks the four welcome actions and the seven tour steps through native UI Automation, with targeted key input for navigation, replay and exit. `tests/linux-onboarding.mjs` uses Xvfb, xdotool and xclip to navigate the tour, check the unchanged project, edit a role and connect to a local fixture. Run it only in a dedicated display as shown in `build.sh`.
- UI Automation and keyboard checks cover a subset of accessibility behavior. A private X11 test queried the AT-SPI registry on Ubuntu 24.04. A GTK control appeared there, while the native Blood window did not. The desktop on Linux lacks this connection in the current runtime. Use `agency tour` in an accessible terminal. Full NVDA, Orca and Wayland assistive technology sessions remain untested. Run the [new-user and comparison exercises](EVALUATION.md) separately to evaluate comprehension and quality.

## Persistent runs and profile routing

- `node tests/progress.mjs PATH_TO_CLI` exercises a local Git copy with repeated and reordered path sets. Pass a 0.6 executable as a second path to compare with the original behavior. The fixture stops after 29 inspections even without loop protection. A second case invents a different unavailable path every time and must pause after four such attempts. Both checks restart the CLI and require the original Git tree to remain clean.
- `node tests/idle.mjs PATH_TO_CLI` exercises a silent provider, a provider returning chunks and an independent time limit. Add `--long` to keep the active response open for 251 seconds. An optional 0.6 binary after that flag provides a control. Use `--default` instead of `--long` for the real 15-minute inactivity threshold alongside a 922-second active stream. `node tests/shift.mjs PATH_TO_CLI` tests another team's independence, a deadline, an extension and a retry.
- `core/limits_tests.blood`, `core/progress_tests.blood` and `core/models_tests.blood` cover old workspace migration, tool accounting, parallel work, loop recovery and role-based defaults. Linux also records the arguments delivered to fake Codex and Claude executables in `tests/cli-media.mjs`.
- `desktop/guardrails_tests.blood` checks effective limits and connection state, saved drafts, explicit extensions and expandable updates. The desktop test scene simulates pointer and keyboard events. The native platform scripts exercise actual windows.
- `node tests/benchmark.mjs PATH_TO_CLI` measures local status and memory searches on three synthetic data sizes. It includes process startup and JSON I/O. It measures neither provider latency nor output quality.
- `node tests/workflow-benchmark.mjs PATH_TO_CLI` compares Direct, Team with one and three slots, and Persistent with three slots. A loopback endpoint waits 300 ms for each scripted reply. Seven measured runs per configuration follow a warm-up. The fixture checks identical outcomes and reports median wall time, request count, prompt bytes, peak concurrency and checkpoint size. Prompt bytes are a workload measure, not a token or price estimate.

## What coordination costs in this fixture

Each request gets a scripted answer after a 300 ms wait. Direct returns the same three-line result as a lead delegating to development, design and marketing and then reviewing the handoffs. The task is intentionally simple. Setup runs outside the timer. The measured command includes startup, scheduling, local HTTP and saves. No real model or subscription is involved.

| Mode | Peak parallel calls | Model attempts | Input bytes across prompts | Windows | Ubuntu under WSL 2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Direct | 1 | 1 | 3,289 | 416 ms | 367 ms |
| Team, sequential | 1 | 5 | 19,185 | 1,944 ms | 1,826 ms |
| Team, parallel | 3 | 5 | 19,185 | 1,205 ms | 1,099 ms |
| Persistent, parallel | 3 | 5 | 19,250 | 1,203 ms | 1,098 ms |

These are medians of seven timed runs per configuration on a Ryzen 7 7435HS, using the 0.7 release CLI, Node 24 and Ubuntu 24.04.5 for the Linux run. Parallelism shortened the team run without reducing the number of calls. The extra work bought no quality improvement in this fixture because all four answers were fixed. For real work, compare the delivered files and the amount of manual rework too.

## Blood Browser page conversion

How much time does the reader itself add? On a Ryzen 7 7435HS running Windows x64, starting Blood Browser 0.1.12 and converting a 7,727-byte HTML sample to Markdown took **45.4 ms at the median** and **59.2 ms at the 95th percentile**. This measures a local input with 100 paragraphs. Fetching a site, waiting for a model and testing a delivered web app are outside this measurement.

The test used the executable in the 0.9.0 desktop package with Node 24.22.3. It starts a fresh process each time with the same Markdown options as `browser_render` in `core/providers.blood`. It discards the first run and times 25 more. The script checks the heading and all 100 item numbers in order after each run.

<details>
<summary>Reproduce the local measurement</summary>

Save this as `reader.cjs`. Run `node reader.cjs "PATH_TO_BLOOD_BROWSER"` with the path to the extracted `blood-browser.exe` or `blood-browser`. The test generates its input locally and needs no provider.

```js
const { spawnSync } = require('node:child_process')
const { performance } = require('node:perf_hooks')
const assert = require('node:assert/strict')
const os = require('node:os')

const paragraphs = Array.from({ length: 100 }, (_, i) =>
  '<p>Item ' + (i + 1) + '. Check the mobile layout and keyboard controls before release.</p>')
const html = '<body><h1>Release notes</h1>' + paragraphs.join('') + '</body>'
const args = ['markdown', '--no-js', '--block', 'image,font,style,script,media',
  '--proxy', 'http://127.0.0.1:1', '--timeout-ms', '15000', '--html', html]
const times = []
for (let i = 0; i < 26; i++) {
  const start = performance.now()
  const r = spawnSync(process.argv[2], args, { encoding: 'utf8', timeout: 18000, windowsHide: true })
  const ms = performance.now() - start
  assert.equal(r.status, 0, r.error?.message || r.stderr)
  assert.ok(r.stdout.includes('Release notes'))
  assert.deepEqual([...r.stdout.matchAll(/Item (\d+)\./g)].map(m => Number(m[1])),
    paragraphs.map((_, j) => j + 1))
  if (i > 0) times.push(ms)
}
times.sort((a, b) => a - b)
console.log({ platform: os.platform(), cpu: os.cpus()[0].model, node: process.version,
  bytes: Buffer.byteLength(html), runs: times.length, medianMs: times[12], p95Ms: times[23] })
```

</details>

## Web delivery checks

- Run `node tests/web.mjs PATH_TO_CLI`. A loopback fixture produces a broken interaction, then corrects it using the same run budget. It exercises a project opt-out, a missing browser, exhaustion before repair, a standalone draft, ZIPs of different revisions and a single developer starting at an empty Git commit.
- Run `node tests/browser.mjs PATH_TO_CLI`. The packaged companion launches real browsers and checks assertions, local assets, errors and request restrictions.
- Blood tests in `core/web_tests.blood` and `desktop/delivery_tests.blood` cover handoff policy, result actions, edit controls and opening a prepared message without submitting it.
- The Linux UI regression runs in a private Xvfb display. It clicks **Open app**, checks the text produced by a script in the real browser, closes the window, exports and inspects a ZIP, then opens the preview and the static reader. A headless-only test missed a regression where the interactive child did not inherit the display and X11 authorization environment. The visible child receives these now.
- A check on an intermediate Git action previously interrupted work before a developer finished. The regression expects browser checks at handoff. A download can create a transient empty target in Chromium. The download check requires a completed download and the separate pop-up case remains a failure.

The environment, timings and earlier checks below document the 0.5.0 release and its predecessors.

## Earlier environment

| Windows x64 | Linux x86-64 |
| --- | --- |
| Native Windows desktop and terminal, Clang 22.1.8, MSVC 14.44 libraries and SDK 10.0.26100 | Ubuntu 24.04 under WSL 2, Clang 19, X11 with Xvfb and a private Wayland compositor using Weston |
| Git 2.56, Node 24.22.3 | Git 2.43, Node 24.14.0 |
| Blood 0.0.25, Blood Browser 0.1.12 | Blood 0.0.25, Blood Browser 0.1.12, wgpu-native 29.0.1.1 |

The test directories and Git repositories are disposable. Mock model transports bind only to loopback. The automation does not need a Codex or Claude subscription. It does not send workspace files to any live model.

## Changes checked for 0.5.0

- **Context menus** cover pointer and keyboard selection, dismissed menus, read-only actions, scoped task and file navigation, pinned rows, renaming and moves. The archive checks protect active runs, pending work and the last open project or channel. A conflicting project name prevents an entire group transfer before anything moves.
- **Voice routing** checks a missing hardware device, forced CPU, saved preferences and native fallback before capture starts. The Windows GUI test uses private worker executables and recorded speech. Linux uses an isolated audio sink. No physical microphone is involved.
- **GPU replay** on Windows used an AMD Radeon RX 9070 XT. With the shader cache warm and language set to Auto, one timed run produced an English Small preview at 0.82 s, Romanian Small at 2.22 s and Romanian Turbo at 1.67 s. Measured from the worker's ready signal, these times include any leading silence. The final pass on these short clips took 0.11–0.19 s. Early words sometimes changed. These observations do not predict response times on other hardware or with a cold cache. The WSL test environment had software Vulkan and exercised CPU fallback only.

## Earlier changes checked again

- **Live dictation** uses the native voice adapter and a timed recording. The test expects several partial transcripts before the final pass and a single complete result. Romanian and English recordings also ran through an isolated virtual microphone on Linux. Early words can change. The CPU preview uses Small and the GPU preview uses the selected model.
- **Mouse and keyboard** tests drag across existing text, replace the selection and hide or restore the sidebar. Private X11 checks also verify the selected text on the clipboard. Windows uses messages addressed to the test window.
- **Reading** tests cover concise handoffs, verification caveats, numbered headings, ranges of five test cases and navigation between sections and the original. The formatter is local. It cannot determine whether an agent's claims are true.
- **Agent settings** use local HTTP and command fixtures. They check model and effort overrides, inheritance, provider changes, role drafting and task requests. No new subscription calls were made.
- **Attachments** include 18 images, a deferred image, a ZIP member and a binary string crossing a 1 MiB read boundary. The optional large-file suite checks individual and combined limits, including a full 1 GiB binary snapshot, two 20 MiB text files and a message with two 500 MiB documents plus a 20 MiB text file. One-byte excesses are rejected.

## Regression coverage

The suite below includes checks from earlier versions. Live connectivity, OS notifications, motion recordings and the timing comparisons are historical observations.

- **Blood** passed 66 core and 48 desktop tests per platform. These cover settings and role inheritance, delegation, questions, lead review, late replies, isolated files, context limits, memory permissions, state recovery, navigation and native input. The build also runs `blood check` and `blood lint`.
- **Native input** was driven in an application window on Windows and a private X server on Linux. The tests type a message, press Enter, verify the saved Inbox decision for an unavailable local endpoint and reject a concurrent writer. Windows also queues another message while the first is blocked on an Inbox decision. The Linux test also exercises Ctrl+K, two-step AI-assisted role drafting and explicit save. The Wayland test disables X11 fallback, opens the desktop, captures the compositor and checks a second timed launch.
- **Chat controls** were exercised with a loopback endpoint that held the first call open. A queued request stayed separate from the active run. Steer replaced the outstanding call, then the waiting message ran. The terminal and the Linux desktop both drive this flow. Native X11 input also attached a PNG and formatted UTF-8 text, reopened a closed direct chat, moved members out of a deleted department and created a game development team.
- **Documents** used generated PDF and compressed DOCX fixtures, including Unicode, multiple pages, tables, malformed files and empty scans. The automated fixture checks the text at a loopback provider. An additional Romanian Word document and its LibreOffice PDF export retained all 34 reference words in the Windows and Linux readers. Reading order, headers and layout depend on the source.
- **Images** were sent to a loopback chat completions fixture. Local command doubles checked Codex image arguments and Claude's structured image input and result handling on Linux. These tests verify the requests and response parser. They cannot establish a real model's ability to interpret an image.
- **Voice** used an English speech recording, silence, a clip over two minutes, invalid audio and Unicode file paths. A private PulseAudio null sink on Linux exercised local Whisper through first setup, restart, review and Enter to send. The Windows native UI test uses a simulated microphone adapter to exercise recording, cancellation, restart and a single Enter. No physical microphone was accessed. See the model comparison below.
- **Logo** tests cover the cutout, timing, skip controls, independent motion preferences and transition back to chat. A private X11 recording shows the actual desktop startup. Interactive checks used Windows ConPTY and Linux xterm. `tests/terminal.mjs` uses a Linux pseudo-terminal to test prompt input during animation, once-only playback, cleanup, small terminals, colour settings and the off switch. Piped chat tests reject escape sequences.
- **Clipboard and drop** tests cover PNG, bitmap, copied files and native drop callbacks in an isolated Windows fixture. The X11 test checks the received bytes, including multiple files and a long paste, and rejects a sidebar drop. A separate private Wayland check tested a PNG paste and a local file drop.
- **Task and file links** use a generated workspace with older messages. Checks cover a follow-up in a separate run, duplicate filenames, the original task link, filtering beyond the first page, tab changes, preview, path copy, folder handoff and widening or narrowing chat at the bottom or while reading history.
- **Welcome motion** was captured from the Linux desktop at 60 frames per second. The drop stays visible through its six-second cycle. Tests check frame-to-frame movement, highlight and ripple continuity at the seam, pause conditions and separate motion preferences. The capture is specific to the test display.
- **Providers** in the earlier 0.1.0 check received one user-authorized, short connectivity test each through installed Codex CLI 0.178.0 and Claude Code 2.1.358 on Windows. Both returned the expected confirmation. Each check verified connectivity only. Separately, two authorized Codex team reviews ran through the Agency CLI in an isolated workspace. Each used five calls. Their briefs contained technical requirements and selected code. The reproducible suite uses scripted replies and requires no paid account.
- **Team handoff** used two local chat completions endpoints, two projects and five agents. Mara delegated to development, design and marketing. Marketing asked research a question. The lead reviewed and returned two files across seven provider calls. No extra reviewer ran. Another project requested a decision. The daily brief highlighted it and the unapproved memory suggestion. A separate fixture checked concurrent work, private chat isolation, invalid actions, a JSON artifact, a report, an imported skill and malformed storage.
- **Browser** in the earlier opt-in run made a public HTTPS GET to `https://blood-lang.org/`. The bundled reader converted the HTML and the requesting agent received a bounded excerpt. The test includes no private browsing session. The network check is opt-in.
- **Recovery** forcibly terminated a foreground worker on five independent turns. A persistent call resumed, a Team call paused, auto-resume opt-out was respected, exhausted budget required an explicit extension, and an interrupted lead review recovered with one final artifact.
- **Deadline** used the actual clock on both systems. One endpoint held its connection open while a second team completed. At one minute the app closed the slow connection and recorded exactly one limit decision. Only `extend` released it. A subsequent HTTP 503 triggered one ten-second retry. The run ended with one draft after approximately 70 seconds overall. Unit tests also advance logical time. This did not include an uninterrupted eight-hour shift.
- **Repository work** used a local committed fixture plus an unrelated uncommitted change. Real Git commands cloned it into an independent copy without a remote. Git checks and both trusted test profiles ran there. Tests verified the original HEAD, worktree and status and checked the exported patch using `git apply --cached --check` without applying it to the original.
- **Alerts** used a generic local Windows test. Windows raised the notification-shown event. Visual appearance of the Windows banner was not independently confirmed. On Linux a private D-Bus notification service received one alert, with a visible notification captured under X11. The optional webhook was tested on a local HTTPS server with two simultaneous decisions, a 503 and opt-out. No real destination was contacted.

## Regressions kept in the suite

The startup checks include input during the first frames. Typing the first part of `/help` used to leave the echo on a different line. The terminal now draws below the active prompt, restores its cursor and stops when a command arrives. In chat, opening the inspector used to hide the last task buttons below the composer. The layout test checks both bottom-pinned and scrolled-up transcripts.

| Observation | Correction and repeat check |
| --- | --- |
| Pasting a formatted brief collapsed newlines and tabs in the single-line field. | Handle the raw clipboard value before the control normalizes it. The X11 test compares the exact text, including diacritics, received by the loopback provider. Blood tests cover UTF-8 selection boundaries and draft isolation. |
| Stop & transcribe failed to respond to four virtual microphone clicks. | Give the separator and action row distinct keys. The same four trials then responded. The native test now checks the action row, the active state and the inserted transcript. |
| Copy returned the 30-byte internal prompt for a 3,273-byte long message. | Read and verify the text snapshot on demand. The same clipboard test now matches the original bytes. Separate document content is excluded. |
| A webhook fixture expected two simultaneous decisions in one room after the queue became sequential. | Run two independent rooms and an extra follow-up in the first. Both concurrent decisions get alerts. The waiting message stays queued with no alert. |
| A provider flagged a length limit but the embedded message was valid JSON. The app accepted the incomplete delivery. | Check the provider's finish reason before processing actions. Both length and filter interruptions now leave one decision, no draft and no automatic retry. |
| A valid JSON file could contain a self-parent, an unrelated task parent or a blocked task with no active child. | Validate the task relationships and decision records before reading or saving a checkpoint. Invalid data stays untouched. See `core/store_tests.blood`. |
| Long handoffs could remove the first owner decision and contributors from lead context. | Select structured answers and excerpts from each recent contributor before filling the remaining allowance. The four-department fixture checks evidence at both ends of the reports, filenames and call count. |
| A test returned success after altering tracked source. | Record the staged tree and verify the revision, index and tracked files after tests. The mutation is now flagged, and only a corrected repeat passes. |
| Node reported zero tests using the spec reporter and returned exit 0. | Pin the TAP reporter and require a positive pass count. The empty suite fails before a real test is added. |
| An unchanged file hid the failing baseline check under “No changes”. | The developer now sees both the empty diff and the failure. The original error remains a completion blocker. |
| An invalid recipient could silently select the lead. | Twelve invalid CLI invocations now fail before any provider call or modification. Test cases include duplicate recipients and a misspelled queue flag. |
| A large message hid the next reply, and activity elsewhere could move the current transcript. | The 350-line fixture opens a full reader and leaves the next response visible. A second project raises a sidebar indicator without scrolling this room. |
| Linux Ctrl+K did not open Search. | Bind the host's primary modifier as well as Windows Ctrl. The X11 test captures the resulting search view. |
| A missing Linux renderer produced an unusable desktop build. | Supply explicit compiler paths, bundle wgpu and check the resolved shared library before packaging. |

## Earlier speech sample

In a small CPU comparison on four short Romanian [FLEURS recordings](https://huggingface.co/datasets/google/fleurs), the Small model produced 20 word edits against 77 reference words. Turbo produced 7. The comparison ignored punctuation, case and accents. Processing all four clips took roughly 12 seconds with Small and 58 with Turbo on this test machine. This limited sample cannot predict recognition quality on another microphone, speaker or vocabulary. Both can miss names, numbers and rapid speech. Review every transcript.

## Earlier local timing

`tests/benchmark.mjs` loads generated JSON in a private workspace. Each entry is the median of 11 separate CLI process launches after one warm-up. Times include startup, reading, parsing and validation. Recall searches for `checkout`. No language model or network request participates.

| Observations + posts | JSON size | Windows status / recall | Linux under WSL status / recall |
| --- | --- | --- | --- |
| 0 + 0 | 5 KiB | 22.9 / 21.3 ms | 1.9 / 1.6 ms |
| 1,000 + 1,000 | 536 KiB | 26.0 / 23.0 ms | 3.7 / 3.5 ms |
| 5,000 + 5,000 | 2,673 KiB | 34.7 / 30.2 ms | 10.9 / 12.1 ms |

This is a small local benchmark. OS caching, antivirus, filesystem, model latency and real project content can change the result. There is no comparative speed claim. The store rewrites a JSON checkpoint on changes and is intended for small teams.

## Reproduce

Start with the [build prerequisites](BUILD.md). Full builds run integration tests against release executables and Blood tests with the development engine.

```powershell
.\build.ps1 -Test -Archive
node tests/shift.mjs dist/windows-x64/agency.exe
node tests/benchmark.mjs dist/windows-x64/agency.exe
```

```sh
bash build.sh --test --archive
bash tests/wayland.sh dist/linux-x64/blood-agency out
node tests/shift.mjs dist/linux-x64/agency
node tests/benchmark.mjs dist/linux-x64/agency
```

For a separate large-file run, allow at least 3 GiB of temporary space. Use `node tests/boundaries.mjs dist/windows-x64/agency.exe --large` on Windows or `node tests/boundaries.mjs dist/linux-x64/agency --large` on Linux.

Use `node tests/voice-gpu.mjs PATH_TO_CLI --require-gpu --latency` to require hardware and enforce the warm draft and final-pass budgets. Add `--check-ro` for the Romanian sample below and `--check-turbo` after installing the optional weights. Without these flags the normal suite works on CPU-only machines.

To test live Romanian recognition as well, place FLEURS clip `10079749733289859357.wav` at `.tools/voice/ro1.wav` and run `node tests/voice.mjs CLI_PATH --check-ro`. The test replays the same clip in Romanian and Auto modes. It checks early language detection, punctuation-only previews and the final transcript. The clip is separate from the application packages.

For the optional input test use a disposable Linux session with `pulseaudio` and `pulseaudio-utils`. Set `AGENCY_VIRTUAL_AUDIO=private-null-sink` before the test build to add the virtual microphone fixture. It creates its own audio server and verifies that its only source is the test sink's monitor.

Set `AGENCY_LIVE_PAGE=1` before running the integration suite to include the public page read. Leave it unset to use only local provider fixtures. Setup can download build inputs. `node tests/agency.mjs CLI_PATH DESKTOP_PATH` writes the example screenshots to `out/preview/`. The example messages are generated test data. The commands above do not run paid model tests or request an OS notification from the owner's desktop.

## Limits of the checks

These checks exclude production deployment, signing, a real external webhook, physical microphones, Windows Explorer drag gestures, the owner’s system clipboard, other Linux distributions, physical Wayland keyboard input and screen-reader certification. The developer tests cover the app's behavior around an agent. Model output still requires review. Review [Safety and data flow](SAFETY.md) before unattended use.
