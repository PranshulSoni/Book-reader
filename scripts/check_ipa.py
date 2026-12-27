"""Check that an IPA holds an iPhone app with a correctly linked Watch app.

Usage: python scripts/check_ipa.py BookReader.ipa
"""
import plistlib
import re
import sys
import zipfile


def check(path):
    """Return a list of problems; an empty list means the package is good."""
    problems = []
    with zipfile.ZipFile(path) as ipa:
        names = set(ipa.namelist())

        def load(pattern, label):
            found = [n for n in names if re.fullmatch(pattern, n)]
            if len(found) != 1:
                problems.append(f"expected one {label} app, found {len(found)}")
                return None, {}
            info = plistlib.loads(ipa.read(found[0]))
            folder = found[0].removesuffix("Info.plist")
            executable = info.get("CFBundleExecutable")
            if not executable or folder + executable not in names:
                problems.append(f"{label} app has no executable")
            return folder, info

        phone_dir, phone = load(r"Payload/[^/]+\.app/Info\.plist", "iPhone")
        watch_dir, watch = load(r"Payload/[^/]+\.app/Watch/[^/]+\.app/Info\.plist", "Watch")

    if phone_dir is None or watch_dir is None:
        return problems

    phone_id = phone.get("CFBundleIdentifier", "")
    watch_id = watch.get("CFBundleIdentifier", "")
    if not phone_id:
        problems.append("iPhone app has no bundle ID")
    if watch.get("WKCompanionAppBundleIdentifier") != phone_id:
        problems.append("Watch app is not linked to the iPhone app")
    if not watch_id.startswith(phone_id + "."):
        problems.append("Watch bundle ID must start with the iPhone bundle ID")
    if watch.get("WKApplication") is not True:
        problems.append("Watch app is missing WKApplication")
    for key in ("CFBundleVersion", "CFBundleShortVersionString"):
        if not phone.get(key) or phone.get(key) != watch.get(key):
            problems.append(f"{key} is missing or differs between the apps")
    return problems


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    issues = check(sys.argv[1])
    for issue in issues:
        print("FAIL:", issue)
    if issues:
        sys.exit(1)
    print("OK: iPhone app with linked Watch app")
