import io
import plistlib
import unittest
import zipfile

from check_ipa import check

PHONE = "Payload/A.app/"
WATCH = PHONE + "Watch/W.app/"


def ipa(watch=True, executable=True, **watch_changes):
    versions = {"CFBundleVersion": "1", "CFBundleShortVersionString": "0.1.0"}
    phone_info = {"CFBundleIdentifier": "x.app", "CFBundleExecutable": "A", **versions}
    watch_info = {
        "CFBundleIdentifier": "x.app.watchkitapp",
        "CFBundleExecutable": "W",
        "WKCompanionAppBundleIdentifier": "x.app",
        "WKApplication": True,
        **versions,
        **watch_changes,
    }
    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        z.writestr(PHONE + "Info.plist", plistlib.dumps(phone_info))
        z.writestr(PHONE + "A", b"binary")
        if watch:
            z.writestr(WATCH + "Info.plist", plistlib.dumps(watch_info))
            if executable:
                z.writestr(WATCH + "W", b"binary")
    data.seek(0)
    return data


class CheckIpa(unittest.TestCase):
    def test_good_package(self):
        self.assertEqual(check(ipa()), [])

    def test_bad_packages(self):
        cases = {
            "expected one Watch app": {"watch": False},
            "no executable": {"executable": False},
            "not linked": {"WKCompanionAppBundleIdentifier": "other"},
            "must start with": {"CFBundleIdentifier": "other.watch"},
            "missing WKApplication": {"WKApplication": False},
            "CFBundleVersion": {"CFBundleVersion": "2"},
        }
        for expected, changes in cases.items():
            with self.subTest(expected):
                problems = check(ipa(**changes))
                self.assertEqual(len(problems), 1, problems)
                self.assertIn(expected, problems[0])


if __name__ == "__main__":
    unittest.main()
