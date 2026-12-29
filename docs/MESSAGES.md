# Chat, documents and dictation

## Check recipients before sending

Click **Recipients** or the provider count below an empty or typed draft. With attachments or a long message, use **Review sharing** above the composer. Read the first recipient, possible delegates and question recipients, provider destinations, models, file names, total size and run limits. A separate warning covers optional AI screenshot review. Choose **Back to draft** to keep editing or **Manage team** to inspect the roles.

![Sharing details for an example team, including first and possible recipients](screenshots/recipients.png)

In `agency chat` use `/recipients`. For a specific proposed message run `agency recipients 101 --mode team --attach ./brief.txt --json`. This does not send a message. It describes the routing available now. A queued request uses the configuration at dispatch, and steering a run uses its remaining budget. A model can still receive recent history from this room. Use a separate direct chat for a separate history.

The expanded editor, project brief, agent instructions, decision response, editable skill and memory note support multiline text. Press **Enter** for a line break in the expanded editor. Use the dialog action to apply your edits. In the compact chat field **Enter** sends or queues the message.

## Attach and review

In the terminal, `agency send 101 "Draft a plan" --queue` saves a pending run when the room is idle. Find it in `agency runs` or `agency tasks` and start pending work with `agency work`. When another run already occupies the room, the same command saves a follow-up. Find those messages in `agency queue` and remove one with `agency unqueue MESSAGE_ID`.

Drag to select text in the composer or the expanded editor. **Ctrl+C** copies the selection. Typing or pasting replaces it.

Place the cursor in the chat composer and press **Ctrl+V** to paste a screenshot, files copied in a file manager, or text. You can also drop files on the conversation. The sidebar and other rooms cannot receive the drop. A path copied as plain text stays text. Use the paperclip or **Ctrl+O** if a source app does not offer a supported clipboard format.

Click a file card to preview an image, review text, browse a ZIP directory or inspect binary bytes. **×** removes it from your draft. For a long paste, **Show in text field** moves the contents back into the editor. When the combined text would exceed 256 KiB, use **Read pasted text** for a paged preview. Larger inputs remain attached in full. A short title on the card comes from the first line. Only sending or queuing submits the contents.

![An image and a long paste attached to the same message](screenshots/attachments.png)

| Input | What the agent receives |
| --- | --- |
| PNG, JPEG, WebP | Image data. Large images may be resized for the provider. Choose a model with image support. Image metadata can travel with the file. |
| Plain text, code, CSV, JSON and other UTF-8 data | Text in the prompt or searchable windows for large files. |
| ZIP archive | A directory of allowed members. The agent can request individual entries and search their text. |
| Other binary files | Hexadecimal and printable bytes with offsets. An agent can also search for an embedded string and read the surrounding bytes. Format-specific interpretation depends on the model. |
| PDF with a text layer | A `.pdf.txt` extract. The reader runs locally. It skips image content and does no OCR. Use an unprotected PDF. |
| Word `.docx` | A `.docx.txt` extract from the main document, including paragraphs and tables. Convert legacy `.doc` files to `.docx` first. |
| Long paste into the message field | A separate `Pasted text.txt`. A long message still in the field at send time becomes `Message.txt`. |

Long means at least 2,000 UTF-8 bytes or more than 16 lines. The one-line field displays spaces for line breaks and tabs. Use the expand icon or click an attached text file for a longer preview. Edits change only your draft. The copy button on a sent message includes your typed or pasted text. To copy a reference file, open it and select **Copy contents**. Switching rooms keeps a separate draft for each room while the app stays open.

![Editing text extracted from a Word file on this device](screenshots/document.png)

Check the extract before sending, especially reading order, tables, hidden text and personal details. Formatting, figures, headers and linked content may be missing. Only the resulting text and its display name enter the conversation. The original Word or PDF stays where it was.

### Limits and inspection

| Input | Limit |
| --- | --- |
| All attachments in one message | 1 GiB, with no image count limit |
| Each PDF or DOCX before extraction | 500 MiB |
| Each UTF-8 text file, pasted message or document extract | 20 MiB |

Steer and queued messages each get their own allowance. Original document sizes count toward the total. In the interface, GB and MB stand for binary units. A local image preview requires up to 25 megapixels and 64 MiB. That preview limit does not change your attachment allowance.

The app keeps a complete local snapshot on send, or the extracted text for PDF and DOCX. It sends text, image data and file previews in bounded batches. For larger inputs, the agent can request a text search or byte range, a ZIP directory page, a member up to 20 MiB expanded, or an individual deferred image. Each follow-up uses a call from the same run. The provider may have lower context, image and upload limits. A file being attached alone does not confirm that every part was reviewed.

### Read a long reply

Chat and Board show a short excerpt and can highlight a sentence about missing tests or other uncertainty in English or Romanian. The reader uses the original reply. Open **Read full message**, then use **Next**, **Previous** or **Sections**. QA cases are grouped into small batches. **Original** and **Copy contents** preserve the complete message. Review the full report before acting on a short excerpt.

![A single section from a task result](screenshots/focused-reader.png)

## Queue a follow-up or change direction

**Enter** starts work in an idle chat. When the room already has work, including a pause or an Inbox decision, **Enter** queues your next message. Other rooms can continue working. Select **Manage** above the composer to inspect the waiting list, remove an item, or use **Steer now** for a compatible item. If a queued recipient becomes unavailable, resolve the problem and choose **Retry**, or remove that message.

![An active run with a queued follow-up and a draft that can steer it](screenshots/steer.png)

Use **Steer** for a correction to the current run. Select the same agent and mode as the active run. Blood Agency can interrupt an outstanding provider call and restart it with the update. Started calls still count. The original deadline, earlier results and call limit remain. Git and browser jobs already running can finish. A steer cannot undo an action or guarantee a refund. Answer pending questions in **Inbox** and resume paused work first.

Each chat holds up to 50 waiting messages. Queued requests are saved in order with their recipient, mode and files. They start their own budgets when dispatched. Closing a direct chat only hides it. Use **Stop** to cancel current work and remove waiting messages separately if you want the room to remain idle.

## Dictate locally

1. Click the microphone once. Choose automatic language detection, Romanian or English. Select **Use Turbo** if installed. **Save & start** saves your choices and starts listening. Later clicks start listening immediately. Change your choices under **Settings → Voice dictation → Configure**.
2. Watch **Live draft** in the composer. The badge shows **GPU** or **CPU** once the device is known. The preview updates as you speak and leaves your existing draft intact. With **Auto** on the GPU, Whisper compares early Romanian and English guesses before showing a short phrase. When it has more speech, it uses automatic language detection. Select a specific language for more predictable early words.
3. While listening, press **Enter** once. The app stops recording, transcribes locally and sends the whole draft, including earlier text and attachments. If the room is busy, it queues the message. To review the words before submission choose **Edit first**. **Esc** cancels.
4. After two minutes the transcript goes into the editor for review. The paperclip also offers **Choose audio** for a local WAV, MP3 or FLAC clip up to two minutes long. Importing audio leaves a draft.

![Dictation during a virtual microphone test](screenshots/dictation.png)

The final pass uses the full recording and your selected model. Only the final text can be sent. Live previews are provisional. Names, mixed languages and noisy speech can be misheard, so choose **Edit first** for precise wording.

**GPU auto** is independent of the language. It tries a hardware Vulkan device first. If the driver is unavailable, Whisper runs locally on the CPU. Choose **CPU only** to skip the GPU. With GPU acceleration the preview uses your selected model. CPU previews use Small. The first use after a driver change can take longer.

![Voice language, model and acceleration controls](screenshots/voice-settings.png)

The desktop archive includes Small. See [Build and run](BUILD.md) for the optional Turbo model. Recording and transcription need no chat provider. The app keeps recorded samples in memory and sends no audio to an agent. The text you choose to send follows your usual provider settings.

## Terminal examples

The Blood logo plays once in an interactive, colour-capable `agency chat` terminal with enough space. You can type right away. Piped input, output to a file, `TERM=dumb` and `NO_COLOR=1` skip it. `agency set startup-motion off` disables the logo in both clients. `BLOOD_AGENCY_NO_INTRO=1` disables it for a single process. The independent `welcome-motion` setting controls **Animate the welcome drop** in an empty desktop chat.

Use `.\agency.exe` on Windows or `./agency` on Linux. Replace the room, run and message IDs with IDs from your workspace. The first two commands print local previews without sending them.

```sh
agency extract "Launch plan.docx"
agency transcribe "Feedback.wav" --language auto
agency send 101 "Check the dates against this screenshot" --attach "Launch plan.pdf" --attach "Timeline.png" --queue
agency queue
agency work
```

`agency set voice-device auto` enables automatic GPU selection. `agency set voice-device cpu` saves CPU mode. For one file, add `--cpu`, `--small` or `--turbo` to `agency transcribe`. CLI-only installations need the voice directory from a matching desktop package.

`--queue` saves the request and exits without starting a worker. An idle room can already have a new run, so check `agency runs` as well as `agency queue`. In `agency chat 101`, use `/attach PATH` repeatedly, then type a brief. `/clear` clears pending files. You can keep typing while a reply is pending. Use `/runs`, `/steer RUN_ID TEXT`, `/queue` and `/unqueue MESSAGE_ID`. Use `/help` to see the other commands.

With the other writer closed, the standalone equivalents include `agency steer RUN_ID "Change the deadline"`, `agency steer-queued MESSAGE_ID RUN_ID`, `agency unqueue MESSAGE_ID` and `agency retry-queued MESSAGE_ID`.

## Where files go

Follow a linked filename or task number in an agent's reply to open its side panel. A file card identifies the task, agent and run that produced the file. **Copy path** copies its absolute location, including any numeric prefix. **Show in folder** opens the containing folder. HTML uses a static first viewport with JavaScript disabled. **Source** shows the text. Script-built interfaces can look incomplete here.

In **Board**, use **Ctrl+F** to search by task number, run number, filename or agent. Select **All chats** to search the whole project. **Ctrl+K** also finds tasks and files in other projects. Earlier conversations resolve saved files within the same room. A suggestion in an agent's prose cannot open an arbitrary path on your computer.

![Searching for task 132 in the project Board](screenshots/board.png)

You can open the Board directly with `& '.\Blood Agency.exe' --task 132` in PowerShell or `./blood-agency --file 143` on Linux. Both clients support `--task` and `--file`. Replace the example IDs with your own. These launches skip the startup animation.

A submission or queue action saves a local snapshot, so moving the source later does not change the message. Opening a sent file reads the saved copy. A team can send its files to several agent providers. For a single recipient, use a separate direct chat. Check [Safety and data flow](SAFETY.md) before attaching sensitive content.
