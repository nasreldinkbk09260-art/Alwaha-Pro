# Security Policy — Alwaha-Pro

## Reporting a vulnerability

Please do not publish exploit details, credentials, personal data, or an unpatched vulnerability in a public issue or discussion.

Use GitHub's **Report a vulnerability** action in the repository Security tab (private vulnerability reporting):
https://github.com/nasreldinkbk09260-art/Alwaha-Pro/security/advisories/new

The repository owner must enable private vulnerability reporting in repository Settings → Security before this route is available. If GitHub does not offer a private report form, do not post technical exploit details publicly; contact the repository owner through a verified private channel and ask for a secure reporting route.

## Scope

This policy covers the Alwaha-Pro source repository, the public distribution repository, the official web application, Android packages, Supabase database and Edge Functions, and the separate administration application.

## What to include

Provide the affected component, impact, reproducible steps, affected version/commit, and a suggested mitigation when available. Redact tokens, passwords, signing material, user identifiers, and private user content.

## Response expectations

Reports are triaged by the repository owner. Do not assume a fixed response time or that a report is accepted until the owner confirms receipt. The owner should rotate any credential that may have been exposed, preserve relevant audit logs, and publish a fix or mitigation after responsible coordination.

## Credential handling

Never commit access tokens, passwords, private keys, Android keystores, Supabase service-role credentials, recovery codes, or production exports. Treat a credential found in Git history as compromised even after it is deleted from the latest commit. Rotate it at the issuing service, then review the affected history and access logs.

## Disclosure

Do not test against real user accounts or production data without authorization. Avoid denial-of-service, data exfiltration, persistence, destructive testing, and actions that affect other users.
