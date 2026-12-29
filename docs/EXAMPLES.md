# Two briefs to try

A quick question usually needs one agent. Use **Direct** for that. Try **Team** when two people can work on separate parts and you want the lead to bring them together.

Use the [guided tour](QUICKSTART.md) to learn the interface without a model. These two briefs use real providers and the Mixed team. Check **Recipients** before sending. Your team may share the brief with several providers.

## A small web app

Use a disposable Git repository with an initial commit, even if the commit is empty. Connect it with **Team → Connect Git**. Select Theo, **Git checks**, and leave browser checks enabled. Install [the web prerequisites](WEB-CHECKS.md). Return to **Chat**, select Mara and **Team**, then paste this brief.

> Build an offline reading list for a phone and a laptop. Have Iris define the empty state and the focus behavior. Give those decisions to Theo. He should implement it in the separate Git copy with index.html, style.css and app.js. No dependencies or network requests.
>
> I need to add and remove a title. Save agency.browser.json with a scenario that adds “Dune”, checks it appears exactly once, removes it and verifies the empty state. Run the checks on both viewports. In the final reply link the deliverable, state what passed and name one thing I should still test myself.

Read the [scenario format](WEB-CHECKS.md#exercise-real-controls). **Smoke checks passed** covers loading and basic browser errors. Look for **Scenario passed** to confirm that the automated interactions ran. Check the actual assertions. Try adding a second book and using the keyboard yourself.

Use **Open app** for interaction, **Preview** for saved screenshots, **Download project** for the submitted tree and **View changes** to inspect the patch. In a standalone HTML draft, **View source** replaces the patch action. Only you decide what goes into your original repository.

## A launch with two files

No repository is needed. In **Team chat**, choose **Draft a launch plan and email** or paste the following brief.

> Plan a small pilot for our shared reading list. Ask Iris how a new member should be invited and Leo how to measure activation. Produce launch-plan.md with the target audience, one risk, the pilot size and one measurable success criterion. Save invitation.md as a separate draft. Do not send the invitation or contact anyone. End with the most important decision I still need to make.

Open the files from the result and expand the team updates. Look for a specific decision the specialist changed. An assignment alone does not establish that the collaboration helped. Try the same brief in **Direct** in a fresh chat and compare the actual files, corrections needed, elapsed time and model attempts.

## Developer checks

These are engineering fixtures with scripted model replies. They run in disposable directories, use loopback servers and do not use your provider credentials. They do not evaluate model quality. Use the source checkout, Node 24 and a matching [build](BUILD.md). The web check also requires Git and a supported browser. Replace the path below with the CLI you extracted, such as `dist/windows-x64/agency.exe` or `dist/linux-x64/agency`.

```sh
node tests/agency.mjs PATH_TO_CLI
node tests/web.mjs PATH_TO_CLI
node tests/workflow-benchmark.mjs PATH_TO_CLI
```

The first check verifies a specialist question, two drafts, a memory suggestion and a decision in another project. The second breaks an interaction and verifies the correction and exported revision. The third compares scheduling costs with the same scripted outcome. See [Validation](TESTING.md) for scope and limitations.
