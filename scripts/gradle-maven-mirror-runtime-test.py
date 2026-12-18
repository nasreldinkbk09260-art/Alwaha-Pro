#!/usr/bin/env python3
"""Regression test for project-wide Gradle Central endpoint patching."""
from pathlib import Path
import subprocess
import sys
import tempfile

helper = Path(__file__).with_name("configure-gradle-maven-mirror.py")
endpoint = 'maven { url "https://repo1.maven.org/maven2/" }'

def run_helper(settings_path: Path) -> subprocess.CompletedProcess:
    return subprocess.run(
        [sys.executable, str(helper), str(settings_path)],
        text=True,
        capture_output=True,
        check=False,
    )

with tempfile.TemporaryDirectory(prefix="alwaha-gradle-central-") as directory:
    root = Path(directory)
    settings = root / "settings.gradle"
    settings.write_text("""pluginManagement {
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
""", encoding="utf-8")
    (root / "build.gradle").write_text("""allprojects {
    repositories {
        google()
        mavenCentral()
    }
}
""", encoding="utf-8")
    app = root / "app"
    app.mkdir()
    (app / "build.gradle").write_text("""repositories {
    mavenCentral()
}
""", encoding="utf-8")

    first = run_helper(settings)
    if first.returncode != 0:
        raise SystemExit("Central endpoint helper failed on a valid generated project:\n" + first.stdout + first.stderr)

    gradle_files = [settings, root / "build.gradle", app / "build.gradle"]
    total = 0
    for file in gradle_files:
        lines = file.read_text(encoding="utf-8").splitlines()
        for index, line in enumerate(lines):
            if line.strip() == "mavenCentral()":
                total += 1
                if index == 0 or lines[index - 1].strip() != endpoint:
                    raise SystemExit("Alternate canonical endpoint must immediately precede every mavenCentral() fallback.")
    if total != 4:
        raise SystemExit(f"Expected 4 repositories across settings/root/app Gradle files; found {total}.")

    second = run_helper(settings)
    if second.returncode != 0:
        raise SystemExit("Central endpoint helper is not idempotent:\n" + second.stdout + second.stderr)

    missing_root = root / "missing"
    missing_root.mkdir()
    missing = missing_root / "settings.gradle"
    missing.write_text("repositories { google() }\n", encoding="utf-8")
    rejected = run_helper(missing)
    if rejected.returncode == 0:
        raise SystemExit("Central endpoint helper must refuse to guess when mavenCentral() is absent.")

print("GRADLE_MAVEN_CENTRAL_ENDPOINT_TEST=PASS (project-wide, idempotent, fail-closed)")
