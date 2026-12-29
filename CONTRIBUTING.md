# Contributing to Blood Agency

Start with a task someone should be able to finish. Useful examples include finding the right file after a handoff, resuming a paused run and understanding which connection will receive a brief.

Read [the license](LICENSE) before contributing. This is a source-available project. Contributions are submitted under the same terms as the project. Only submit work you have permission to share. Include the source and terms for any added dependency or asset.

## Make a change

1. Follow [the build instructions](docs/BUILD.md) for your platform. Use a disposable workspace for development. Set `BLOOD_AGENCY_HOME` to an absolute directory outside the checkout.
2. Reproduce the problem with a small example. Prefer a local fixture in `tests/` to a real model account.
3. Keep scheduler rules in `core/` so the CLI and desktop agree. Add a regression test beside the behavior. For data changes, exercise a prior workspace and confirm read-only commands preserve it.
4. Run the relevant tests and [the platform checks](docs/TESTING.md). State which platform, compiler and checks you used. Say what remains untested.
5. For a UI change, include synthetic captures at 840 × 580 and a typical desktop size. Check pointer and keyboard navigation. Avoid screenshots of private projects or local accounts.

## Before sharing

- Describe the intended result, what happened before the change and what happens now.
- Exclude credentials, user data, model conversations, recordings, generated project files and local machine paths.
- Keep any new provider requests explicit. Document the data involved and possible quota use.
- Follow [the security reporting guidance](SECURITY.md) for sensitive issues.
