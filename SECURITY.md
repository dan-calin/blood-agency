# Security and privacy

Blood Agency is a local preview. A Git copy protects the original working tree. It does not isolate processes from your operating system. Review [data flow and trust boundaries](docs/SAFETY.md) before running agents against a real project.

## Reporting a problem

Use the repository's private vulnerability reporting option if enabled. If it is unavailable, request a private contact from the maintainer without including sensitive details in a public issue. Share the affected version, platform, minimal reproduction with synthetic data, expected behavior and observed impact through a private channel.

Do not send a real workspace, tokens, full process logs, user prompts, original attachments or recordings. Replace private identifiers with synthetic ones. If a credential may have been exposed, revoke or rotate it with the provider.

## What to review before running

- Confirm the provider for each role, including any custom endpoint. Model calls can transmit task context.
- Use only trusted code for repository test profiles. Prefer a disposable account or machine for unfamiliar workloads.
- Keep the workspace directory private. Files, checkpoints, prompts and drafts are stored locally without application-level encryption.
- Persistent runs may have no time or call limit. Set limits for a first trial and leave notifications enabled if you need intervention.
