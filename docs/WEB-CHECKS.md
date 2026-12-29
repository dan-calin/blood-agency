# Web deliveries

## Work from the result

| Action | What it does |
| --- | --- |
| **Open app** | Launches a separate interactive browser window with a temporary profile. Close the window to discard its session. |
| **Preview** | Shows the initial desktop or mobile capture. With no saved passing capture, it renders a fresh one offline. This is a still image. |
| **Download project** | Exports the submitted Git tree or the standalone draft and its sibling files as a ZIP. Windows offers a save dialog. Linux saves to Downloads. |
| **View changes** | Opens the patch in the side panel with added and removed lines. A standalone HTML draft has **View source** instead. |

Opening an individual HTML filename uses the static reader. A local file path points to the working copy on disk. The app window and ZIP use the saved submission even if a later task changed those files. Keep the isolated checkout. For older Git patches without a saved tree, the current staged diff must match exactly. Older results have no browser verdict until a new run is checked. Viewing an app is never recorded as a passed test.

## Project policy

**Test web apps before delivery** in the project editor applies to new runs. It starts enabled. This setting is separate from permission to read public websites. The scheduler checks the latest eligible Git submission at handoff after the configured repository checks pass. It also checks standalone HTML submissions. Tests cover a single automatically detected entry. Prefer a root `index.html`. Supply ready-to-serve files with relative paths. No build, dependency installation, backend, external API, CDN or sign-in is available.

Each handoff uses clean Chromium contexts at 1366×768 and 390×844. The mobile viewport uses touch emulation. Checks flag uncaught errors, console errors, unexpected pop-ups and dialogs, missing or blocked resources, empty content and horizontal overflow. With no scenario the result says **smoke checks only**. It cannot establish that a game is winnable, the controls feel right or behavior is correct across browsers.

A failure returns the task to its author with short diagnostics. The author works within any remaining allowance. Model attempts to diagnose and repair a failure count. Git actions and local checks are free of the call limit. Missing dependencies, exhausted limits and repeated failed repairs can pause the run in Inbox. Changing the project setting during a run cannot silently skip its checks.

## Optional AI visual review

Browser tests start enabled. Sending screenshots to an AI reviewer starts **off**. With web checks on, open **Team → Edit project → AI visual review → Set up**, choose a teammate with an image-capable provider and read the destination and data notice. **Save and enable** applies to new Team and Persistent runs in this project. **Back** cancels setup. To revoke, select **Turn off** and save. It cannot recall images already sent.

![The visual review permission screen shows the recipient and model next to the confirmation](screenshots/visual-review.png)

The first eligible delivery that passes technical checks can use **one** extra model call from the current budget. The reviewer receives a fixed prompt and JPEG captures of the page in the two viewports. The reviewer can report a pass or request up to three specific corrections. The author gets one correction pass and repeats the technical tests. Corrections can require more provider calls. There is no second AI review. Direct requests, previews and **Open app** do not trigger this process.

Put `"capture": true` on the scenario steps that show the states you want assessed. The runner uses the first three marked steps in order on both desktop and phone. With no marked steps it captures the initial page. For a game, mark a wave, the upgrade menu and the boss after a visible assertion in each state. The reviewer sees still images. You still need to play the result to judge response timing, motion and sound.

The reviewer setting is bound to the selected agent and provider configuration. An unavailable recipient, incomplete captures or an invalid response cannot yield a visual pass. Look for **Not reviewed** in the run and inspect the delivery yourself. A browser retest after feedback only confirms the new technical checks.

In the CLI, inspect the destination without `--consent` first. This command returns a notice and a nonzero status so a script cannot mistake it for approval. Use the actual project and reviewer IDs from `agency projects` and `agency agents`.

```sh
agency visual-review 100 106
agency visual-review 100 106 --consent
agency visual-review 100 off
```

## Exercise real controls

Ask the developer to supply `agency.browser.json` in the project root or beside the entry. The same steps run on both viewports. A scenario may contain 1–30 steps and must include an assertion. Maximum size is 32 KiB. Selectors are short CSS selectors. Use strings for values, including counts.

```json
{
  "steps": [
    {"action":"fill","selector":"#title","value":"Example"},
    {"action":"click","selector":"#create"},
    {"action":"count","selector":"#items li","value":"1"},
    {"action":"text","selector":"#items li","value":"Example","capture":true}
  ]
}
```

| Action | Meaning |
| --- | --- |
| `click`, `fill`, `select` | Activate, fill a form field or choose an option by value. |
| `press` | Press one letter, digit or supported key such as Enter or Escape. |
| `upload` | Fill a file input with a literal `value` and a simple `name` ending in .json, .csv or .txt. There is no local path parameter. |
| `visible`, `count`, `text`, `value` | Assert visibility, exact count, contained visible text or exact input value. |
| `download` | Click, wait for a completed download, optionally match its filename, then discard it. The contents are not validated. |

The runner intercepts requests for an internal origin. It serves allowed local resources from submitted text or Git blobs. It blocks external requests, WebSockets, frames and service workers. Limits include 16 MiB per Git resource, 64 MiB read in total and 450 requests per viewport. The runner accepts no shell commands or JavaScript test snippets in the scenario. Generated page scripts still execute. See [Safety](SAFETY.md).

## CLI and setup

Use Node 24, a sandbox-capable installation of Microsoft Edge, Chrome or Chromium, and the bundled `browser-checks` directory. Git deliveries also need Git. Use `BLOOD_AGENCY_CHROMIUM` for a custom absolute browser path. If the sandbox cannot start, restore the OS sandbox and browser dependencies before retrying. Automatic checks run headlessly. Opening a window requires a graphical session.

```sh
agency browser-checks 100 on
agency show 122
agency open 157
agency bundle 157 "/home/me/Downloads/project.zip"
agency browser-checks 100 off
```

The setting takes a project ID. The `show` command takes a run ID. Use the artifact ID for `open` and `bundle` and a new absolute ZIP path. The numbers above are examples.
