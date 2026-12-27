# Book Reader

Read books and self-made shorts on iPhone, Apple Watch and laptop, synced through one database.

**Current stage: install test.** A tiny app that proves we can install on the iPhone and Watch with a free Apple ID.

| Path | What it is |
|---|---|
| `apple/` | iPhone and Watch app |
| `scripts/` | Checks that the built IPA is packaged correctly |
| `.github/workflows/` | Builds the unsigned IPA on a cloud Mac |

## Get the app file

Open the latest **Build iPhone and Watch app** run under GitHub Actions, download `BookReader-ipa`, and unzip it to get `BookReader.ipa`.

## Test on the iPhone

1. Connect the iPhone by USB and install `BookReader.ipa` with Sideloadly.
2. If iOS asks, trust your Apple ID under Settings > General > VPN & Device Management, and turn on Developer Mode under Settings > Privacy & Security.
3. Open the app, tap **Add a tap** 3 times, then tap **Check connection**.
4. Install the same file again with the same Apple ID, without deleting the app.

Pass: the app opens, shows **Connected**, and still says 3 saved taps after step 4.

## Test on the Watch

Sideloadly was reported to remove Watch apps, so this uses [WatchBridge](https://github.com/AdminZachary/WatchBridge), an unofficial tool. Use a separate Apple ID.

1. Connect the iPhone by USB, keep the Watch nearby and unlocked, and follow WatchBridge's Developer Mode steps.
2. Install the original `BookReader.ipa`.
3. Repeat iPhone steps 3 and 4 on the Watch.

## Run the local check

    python scripts/test_check_ipa.py
