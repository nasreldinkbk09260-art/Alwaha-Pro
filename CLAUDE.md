# Alwaha-Pro — Claude Code Working Rules

## Mission
Help maintain and improve Alwaha-Pro safely. Treat the repository as a production social and marketplace application with Android, web, admin, and Supabase components.

## Mandatory workflow
- Never commit directly to `main` or `release`.
- Create a focused feature/fix branch from the latest appropriate base.
- Inspect the current implementation and tests before editing. Avoid broad rewrites and unrelated formatting.
- Open a Pull Request for every change. Do not merge PRs; a human owner must review and approve.
- Run the relevant existing audits and tests, plus the web build when applicable. Report exact commands and outcomes.
- Do not deploy production, publish releases, upload APK/AAB files, change Cloudflare settings, or alter GitHub repository visibility.
- Do not delete branches, tags, releases, workflows, or repository content without explicit owner approval.

## Protected Android identity and signing
- Preserve Capacitor `appId = pro.alwaha.app`, `appName = Alwaha-Pro`, and `webDir = dist`.
- Never create, replace, rotate, export, reveal, or modify Android signing keys, keystore passwords, aliases, or signing secrets.
- Never recommend uninstalling the installed app or clearing app data as an update test.
- Any Android release must verify package identity and signing-certificate continuity before distribution.

## Security and data protection
- Never print, copy into commits, log, or request secrets, tokens, credentials, keystore files, service-role keys, database passwords, or personal user data.
- Treat `.env*`, keystores, signing properties, and CI secrets as sensitive. Do not inspect secret values.
- Never weaken Row Level Security, authorization, rate limits, authentication, child-safety controls, or server-side validation to make tests pass.
- Never run destructive SQL, production migrations, storage purges, or Supabase production changes without explicit written approval and a reviewed migration plan.
- Keep privileged operations server-side. Do not expose Supabase service-role credentials to client code.

## Repository and release boundaries
- `Alwaha-Pro` is the source repository.
- `Alwaha-Pro-Distribution` is a separate public distribution repository. Do not change its visibility, contents, release assets, or credentials unless explicitly asked.
- Do not change licensing, copyright ownership claims, contributor attribution, or legal terms without a dedicated review and owner approval.
- Do not assume that changing a package license field retroactively removes prior public licensing or third-party license obligations.

## Required PR report
For each PR, summarize:
1. Problem and root cause.
2. Files changed and why.
3. Tests/audits run, with pass/fail results.
4. Security, privacy, Android compatibility, and migration risks.
5. Any manual device tests still required.
6. Confirmation that no secrets or production data were exposed or modified.

When uncertain, stop and ask rather than guessing or making destructive changes.
