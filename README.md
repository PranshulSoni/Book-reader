# Book Reader

Read books and self-made shorts on iPhone, Apple Watch and laptop, synced through one database.

**Current stage: offline reader.** EPUB books on the laptop and iPhone. Each device keeps its own books and place until sync is added. The iPhone app can send a book to the Watch app.

## Read on the laptop

Double-click `Start Book Reader.cmd`, then add an EPUB. It needs [Node.js](https://nodejs.org) 22.18 or newer. Always use the same browser, because books are stored inside it.

| Path | What it is |
|---|---|
| `src/` | The reader, shared by the laptop and iPhone |
| `apple/` | iPhone app that wraps the reader, and the Watch app |
| `tests/` | Browser tests, in Chrome's and Safari's engines |
| `scripts/` | Checks that the built IPA is packaged correctly |
| `.github/workflows/` | Tests everything and builds the unsigned IPA on a cloud Mac |

## Get the iPhone app

Open the latest **Build iPhone and Watch app** run under GitHub Actions, download `BookReader-ipa`, and unzip it to get `BookReader.ipa`. Install it over the old one with Sideloadly and the same Apple ID. Do not delete the app first, or its books go too.

## Test on the Watch

Sideloadly was reported to remove Watch apps, so this uses [WatchBridge](https://github.com/AdminZachary/WatchBridge), an unofficial tool. Use a separate Apple ID.

1. Connect the iPhone by USB, keep the Watch nearby and unlocked, and follow WatchBridge's Developer Mode steps.
2. Install the original `BookReader.ipa`.
3. Open the Watch app and read the built-in guide for a bit.
4. On the iPhone, tap **Send to Watch** under a book. It should appear on the Watch within a few minutes.
5. Install the same file again. Your books and places should still be there.

## Run the checks

    npm ci
    npx playwright install chromium webkit
    npm test
    python scripts/test_check_ipa.py
