#!/usr/bin/env python3
"""Add Sonatype's alternate canonical Central endpoint before every mavenCentral() fallback.

Capacitor Android templates place repositories in different generated Gradle files.
This script scans the generated Android project rather than assuming that settings.gradle
owns every repository declaration. It does not change dependency coordinates or versions.
"""
from pathlib import Path
import re
import sys

CENTRAL_URL = "https://repo1.maven.org/maven2/"
MARKER = 'maven { url "' + CENTRAL_URL + '" }'
IGNORED_PARTS = {".gradle", ".git", "build", "node_modules"}

if len(sys.argv) != 2:
    raise SystemExit("Usage: configure-gradle-maven-mirror.py <settings.gradle>")

settings_file = Path(sys.argv[1]).resolve()
if not settings_file.is_file():
    raise SystemExit(f"Expected generated Gradle settings file: {settings_file}")

root = settings_file.parent
gradle_files = sorted(
    file for pattern in ("*.gradle", "*.gradle.kts")
    for file in root.rglob(pattern)
    if file.is_file() and not any(part in IGNORED_PARTS for part in file.relative_to(root).parts)
)
if settings_file not in gradle_files:
    gradle_files.append(settings_file)

changed_files = []
total_repositories = 0

for gradle_file in sorted(set(gradle_files)):
    source = gradle_file.read_text(encoding="utf-8")
    lines = source.splitlines(keepends=True)
    output = []
    found = 0
    inserted = 0

    for line in lines:
        match = re.match(r"^(\\s*)mavenCentral\\(\\)\\s*(?://.*)?(?:\\r?\\n)?$", line)
        if match:
            found += 1
            previous = output[-1].strip() if output else ""
            if previous != MARKER:
                indent = match.group(1)
                newline = "\\n" if line.endswith("\\n") else ""
                output.append(indent + MARKER + newline)
                inserted += 1
        output.append(line)

    if found:
        total_repositories += found
        if inserted:
            gradle_file.write_text("".join(output), encoding="utf-8")
            changed_files.append(str(gradle_file.relative_to(root)))

if total_repositories == 0:
    raise SystemExit(
        f"No mavenCentral() repository found anywhere below {root}; refusing to guess a Gradle structure."
    )

print(
    "Configured repo1.maven.org before "
    f"{total_repositories} mavenCentral() fallback(s); updated "
    f"{len(changed_files)} file(s)."
)
