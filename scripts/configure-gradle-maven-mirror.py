#!/usr/bin/env python3
"""Place Sonatype's alternate canonical Central HTTPS endpoint before the default Central fallback.

This runs against a freshly generated Capacitor Android settings.gradle in CI.
It does not change dependency coordinates or versions.
"""
from pathlib import Path
import re
import sys

MIRROR_URL = "https://repo1.maven.org/maven2/"
MARKER = "maven { url \"" + MIRROR_URL + "\" }"

if len(sys.argv) != 2:
    raise SystemExit("Usage: configure-gradle-maven-mirror.py <settings.gradle>")

path = Path(sys.argv[1])
if not path.is_file():
    raise SystemExit(f"Expected generated Gradle settings file: {path}")

source = path.read_text(encoding="utf-8")
if MARKER in source:
    print(f"Alternate Maven Central HTTPS endpoint already configured in {path}.")
    raise SystemExit(0)

matches = list(re.finditer(r"(?m)^(\s*)mavenCentral\(\)\s*$", source))
if not matches:
    raise SystemExit(f"No mavenCentral() repository found in {path}; refusing to guess a Gradle structure.")

# Add the mirror immediately before every canonical Maven Central repository.
# The official Maven Central endpoint remains as a fallback.
for match in reversed(matches):
    indent = match.group(1)
    replacement = indent + MARKER + "\n" + match.group(0)
    source = source[:match.start()] + replacement + source[match.end():]

if source.count(MARKER) < 1:
    raise SystemExit("Maven Central mirror insertion did not take effect.")

path.write_text(source, encoding="utf-8")
print(f"Configured repo1 Maven Central HTTPS endpoint before the mavenCentral() fallback in {path} ({len(matches)} repository blocks).")
