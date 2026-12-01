# Security policy

Document Vault holds a household's most sensitive papers, so security reports are welcome and taken seriously.

## Reporting a vulnerability

Please report vulnerabilities privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue.

Include what you found, how to reproduce it, and what an attacker could do with it. Never attach real documents or personal data; describe the problem with made-up examples.

You should get a first answer within a week. Fixes are released as a new version, and the advisory is published once people have had time to update.

## Supported versions

Only the latest release gets security fixes.

## Threat model in short

Document Vault runs on a trusted home server for one household. The server reads files to make previews and OCR text, so there is no end-to-end encryption; encrypting the disk is the host's job. Every page and file requires a signed-in session, and the vault is designed to sit behind Cloudflare Tunnel or a similar proxy that ends HTTPS. See `docs/architecture.md` for details.

## If something sensitive was committed

This repository is public, so a leaked secret or personal data is public at once, even if the commit is removed.

1. **Rotate the secret immediately.** Deleting the commit is not enough.
2. Remove the file from the history (for example with `git filter-repo`) and force-push.
3. If personal data was exposed, ask GitHub Support to purge cached views and pull request refs.
