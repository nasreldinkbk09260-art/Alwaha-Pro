#!/usr/bin/env python3
"""Regression test for the generated Android Gradle Maven Central mirror patch."""
from pathlib import Path
import subprocess
import sys
import tempfile

helper = Path(__file__).with_name("configure-gradle-maven-mirror.py")
mirror = 'maven { url "https://repo1.maven.org/maven2/" }'
sample = """pluginManagement {
    repositories {
        gradlePluginPortal()
        google()
        mavenCentral()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = 'test'
include ':app'
"""

with tempfile.TemporaryDirectory(prefix="alwaha-gradle-mirror-") as directory:
    settings = Path(directory) / "settings.gradle"
    settings.write_text(sample, encoding="utf-8")

    first = subprocess.run(
        [sys.executable, str(helper), str(settings)],
        text=True,
        capture_output=True,
        check=False,
    )
    if first.returncode != 0:
        raise SystemExit("Central endpoint helper failed on a valid Capacitor settings file:\n" + first.stdout + first.stderr)

    patched = settings.read_text(encoding="utf-8")
    if patched.count(mirror) != 2 or patched.count("mavenCentral()") != 2:
        raise SystemExit("Expected one alternate official endpoint before each canonical mavenCentral() repository.")

    lines = patched.splitlines()
    for index, line in enumerate(lines):
        if line.strip() == "mavenCentral()":
            if index == 0 or lines[index - 1].strip() != mirror:
                raise SystemExit("Alternate canonical endpoint must be immediately before each mavenCentral() fallback.")

    second = subprocess.run(
        [sys.executable, str(helper), str(settings)],
        text=True,
        capture_output=True,
        check=False,
    )
    if second.returncode != 0 or settings.read_text(encoding="utf-8").count(mirror) != 2:
        raise SystemExit("Central endpoint helper is not idempotent.")

    missing = Path(directory) / "no-central.gradle"
    missing.write_text("repositories { google() }\n", encoding="utf-8")
    rejected = subprocess.run(
        [sys.executable, str(helper), str(missing)],
        text=True,
        capture_output=True,
        check=False,
    )
    if rejected.returncode == 0:
        raise SystemExit("Central endpoint helper must refuse to guess when mavenCentral() is absent.")

print("GRADLE_MAVEN_CENTRAL_ENDPOINT_TEST=PASS (2 repositories, idempotent, fail-closed)")
