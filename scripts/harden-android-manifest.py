#!/usr/bin/env python3
"""Apply conservative release-only security defaults to a generated Android manifest."""
from __future__ import annotations

import argparse
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ANDROID_NS = "{http://schemas.android.com/apk/res/android}"
REQUIRED = {
    "allowBackup": "false",
    "usesCleartextTraffic": "false",
    "debuggable": "false",
}


def application_tag_span(source: str) -> tuple[int, int]:
    marker = "<application"
    starts: list[int] = []
    cursor = 0
    while True:
        pos = source.find(marker, cursor)
        if pos < 0:
            break
        after = pos + len(marker)
        if after < len(source) and (source[after].isspace() or source[after] == ">"):
            starts.append(pos)
        cursor = after
    if len(starts) != 1:
        raise ValueError(f"Expected exactly one <application> element, found {len(starts)}")

    start = starts[0]
    quote: str | None = None
    for index in range(start + len(marker), len(source)):
        char = source[index]
        if quote:
            if char == quote:
                quote = None
        elif char in ("'", '"'):
            quote = char
        elif char == ">":
            tag = source[start:index + 1]
            if tag.rstrip().endswith("/>"):
                raise ValueError("The Android <application> element must contain child elements")
            return start, index + 1
    raise ValueError("Unterminated <application> start tag")


def set_android_attribute(tag: str, name: str, value: str) -> str:
    key = "android:" + name
    positions: list[int] = []
    cursor = 0
    while True:
        pos = tag.find(key, cursor)
        if pos < 0:
            break
        after = pos + len(key)
        before_ok = pos == 0 or not (tag[pos - 1].isalnum() or tag[pos - 1] in "_:")
        after_ok = after < len(tag) and (tag[after].isspace() or tag[after] == "=")
        if before_ok and after_ok:
            positions.append(pos)
        cursor = after
    if len(positions) > 1:
        raise ValueError(f"Duplicate android:{name} attributes")
    if not positions:
        closing = tag.rfind(">")
        return tag[:closing].rstrip() + f' android:{name}="{value}"' + tag[closing:]

    pos = positions[0] + len(key)
    while pos < len(tag) and tag[pos].isspace():
        pos += 1
    if pos >= len(tag) or tag[pos] != "=":
        raise ValueError(f"Malformed android:{name} attribute")
    pos += 1
    while pos < len(tag) and tag[pos].isspace():
        pos += 1
    if pos >= len(tag) or tag[pos] not in ("'", '"'):
        raise ValueError(f"Malformed android:{name} attribute value")
    quote = tag[pos]
    end = tag.find(quote, pos + 1)
    if end < 0:
        raise ValueError(f"Unterminated android:{name} attribute value")
    return tag[:pos + 1] + value + tag[end:]


def harden_manifest(source: str) -> str:
    start, end = application_tag_span(source)
    tag = source[start:end]
    for name, value in REQUIRED.items():
        tag = set_android_attribute(tag, name, value)
    result = source[:start] + tag + source[end:]

    root = ET.fromstring(result)
    app = root.find("application")
    if app is None:
        raise ValueError("Could not parse the Android <application> element")
    for name, value in REQUIRED.items():
        actual = app.get(ANDROID_NS + name)
        if actual != value:
            raise ValueError(f"Required android:{name}={value!r}; got {actual!r}")
    return result


def self_test() -> None:
    fixture = '''<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="example.test">
    <application android:label="@string/app_name" android:allowBackup="true"
        android:usesCleartextTraffic="true" android:debuggable="true">
        <activity android:name=".MainActivity" android:exported="true" />
    </application>
</manifest>
'''
    fixed = harden_manifest(fixture)
    if harden_manifest(fixed) != fixed:
        raise AssertionError("Manifest hardening is not idempotent")
    ET.fromstring(fixed)
    if any(f'android:{key}="{value}"' not in fixed for key, value in REQUIRED.items()):
        raise AssertionError("Not all required release security flags were applied")
    print("ANDROID_MANIFEST_HARDENING_SELF_TEST=PASS")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", nargs="?", help="Path to a generated AndroidManifest.xml")
    parser.add_argument("--self-test", action="store_true", help="Run the built-in idempotency and XML test")
    args = parser.parse_args()
    if args.self_test:
        self_test()
        if not args.manifest:
            return 0
    if not args.manifest:
        parser.error("manifest path is required unless --self-test is used alone")

    path = Path(args.manifest)
    if not path.is_file():
        raise SystemExit(f"Android manifest not found: {path}")
    original = path.read_text(encoding="utf-8")
    hardened = harden_manifest(original)
    if hardened != original:
        path.write_text(hardened, encoding="utf-8")
    print(f"ANDROID_MANIFEST_HARDENING=PASS ({path})")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, ET.ParseError) as exc:
        print(f"ANDROID_MANIFEST_HARDENING=FAIL: {exc}", file=sys.stderr)
        raise SystemExit(1)
