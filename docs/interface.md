# Blood Agency desktop

## Choose who gets the brief

A fresh workspace offers **Take a tour**, **Use a local model**, **Set up a provider** and **Skip for now** in keyboard order. The welcome screen replaces the startup logo on that launch. The [tour](QUICKSTART.md) shows seven real screens and highlights the controls needed for a first project. Press **F1** to revisit it, use the arrow keys to move and **Esc** to leave. The local setup panel contacts a loopback server for model IDs only when the user selects **Find models**.

The left sidebar holds projects, channels, direct chats and the Inbox. Use **Ctrl+B** to hide or restore it. The right panel shows the current team and run limits. Choose a starter in the middle to load an editable draft. Check the agent, mode and **Recipients** before sending.

![An empty Studio chat with three suggested briefs, the project team and the current limits](screenshots/home.png)

When work is in progress, **Send** changes to **Queue**. For a compatible active run, choose **Steer** to redirect it. Open the sharing summary to check possible recipients, attached files and limits. See [Chat, documents and dictation](MESSAGES.md) for keyboard shortcuts.

## Find a task or a file

Open **Board** and press **Ctrl+F**. Search for an agent, a filename or a task number such as `#134`, then switch between **Runs**, **Tasks** and **Files**. You can also follow a task number or file card directly from chat.

The inspector shows the assignment, the result and a link back to the run. For a long answer, open a section or select **Read full message**. On narrow screens the inspector slides over the workspace. **Esc** returns to the previous view.

![Board filtered to task 134, with Iris’s result and a list of sections in the inspector](screenshots/focused-task.png)

For a web project, [open the app or inspect the patch](WEB-CHECKS.md#work-from-the-result). For pending decisions across projects, go to **Inbox → Daily brief**.

## Context menus

Right-click a row to act on that item without changing the current conversation. Menus show the target name and stay inside the window. Select an action by clicking or using the arrow keys and **Enter**. Click outside or press **Esc** to dismiss. **Shift+F10** targets the open chat. Pinned rows appear first in their own lists.

- In the sidebar, right-click **Projects** to collapse or expand every group. Right-click **Direct chats** to start a conversation or return to a closed one.
- In **Team**, right-click a department to add an agent or manage the department. An agent menu opens its tasks or profile and can start a private chat.
- In **Chat**, right-click a message to read or copy it, or follow a linked task or run.
- In **Board**, right-click a run or task to inspect details or copy its result. Right-click a delivered file to preview it, find its task, copy its path or open the containing folder.

## Visual design and motion

On a regular launch, points rise from a pair of ripples and form the cutout drop from the sidebar. The mark holds, dissolves and clears before the conversation appears. Click or press **Esc** to skip it. The desktop and terminal sample the same geometry. In an interactive terminal, the prompt accepts input during the animation. In **Settings**, **Play the Blood logo on startup** controls both clients.

In an empty team chat the same dotted drop floats over two small rings. Its six-second breathing cycle moves the icon by about six points without shifting the heading. A smaller version fits short windows. A dialog, an inactive window or the motion preference can pause it.

The desktop pairs an ink background (`#101011`) and charcoal sidebar (`#171719`) with light text (`#f1efec`) and muted labels (`#aaa8ad`). Blood red (`#dc1f3a`) marks primary actions. Smaller actions use rose (`#ff6176`). Conversations use the platform’s sans serif font, with monospace for technical values. Each speaker has a distinct avatar.

[First project](QUICKSTART.md) · [Back to the README](../README.md)
