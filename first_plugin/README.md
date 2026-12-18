# Security Daily Digest — Chrome extension

Every day you get:

| Section | Count | Source |
|---|---|---|
| 📰 Latest security news | 10 | The Hacker News, BleepingComputer, Krebs, SecurityWeek, Dark Reading, The Record |
| 🔬 Research articles to learn from | 5 | PortSwigger Research, Project Zero, Google Security Blog, Trail of Bits, watchTowr Labs, Unit 42, Check Point Research, Securelist, Cisco Talos |
| 🐞 Famous exploited CVEs | 2 | CISA Known Exploited Vulnerabilities catalogue (well-known ones like Log4Shell first, then ransomware-linked ones) |
| 💥 Famous breaches | 2 | Have I Been Pwned (well-known ones like Adobe / LinkedIn first, then largest verified) |

**Nothing is ever shown twice.** Every item shown is recorded (by URL, by normalised title, and by CVE ID / breach name), so tomorrow's digest only contains things you haven't seen. The same day's digest stays the same if you reopen the popup.

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose this `first_plugin` folder
4. Pin the 🛡️ icon. Click it to see today's digest. A red **NEW** badge appears when a new day's digest is ready.

## Where the links are saved

Each time a digest is created, three files are written to your Chrome **Downloads** folder under `SecurityDigest/`:

- `YYYY-MM-DD.md`: that day's links (one file per day)
- `history.html`: every digest so far, with search and filters. Double-click it to open in a browser; it works offline.
- `history.json`: full history in machine-readable form, and also your backup

You can turn saving off, open the folder or save manually from the popup footer. The **History** button opens the same searchable history inside the extension.

> If Chrome's *"Ask where to save each file before downloading"* setting is on, Chrome may ask you where to save each file. Turn that setting off for silent saving.

## Updating the code

After editing any file, click the **reload ↻** icon on the extension's card in `chrome://extensions`. **Don't remove and re-add it.** Removing an extension makes Chrome delete its memory of what you've seen. If that does happen, the popup asks you to import your `history.json` before it shows anything.

## Want more today?

**Get fresh items** (popup footer or History page) swaps today's items for new ones you haven't seen. The replaced ones stay in History and in the day's `.md` file.

## Moving to a new PC / reinstalling

Removing the extension clears its memory of what you've seen. To restore it, open **History** → **Import history.json** and pick your saved `history.json`. Everything in it is marked as seen again.

## How it works

- Checks every hour (and when Chrome starts). The first check on a new day builds that day's digest.
- If a source is down, the popup shows which ones and tops up the missing items later (or click **Retry now**).
- News prefers articles from the last 7 days and rotates across sources so one site can't fill the list.

## Customise

Edit `config.js` to change the counts, feeds, or the "famous" CVE / breach lists. If you add a feed from a new website, add its domain to `host_permissions` in `manifest.json` too. Then click the reload ↻ icon on `chrome://extensions`.

## Files

```
manifest.json    extension config (Manifest V3)
config.js        counts, feeds, famous CVE/breach lists
background.js    fetching, picking, never-repeat logic, daily schedule, saving files
feedparser.js    RSS/Atom parser
render.js        Markdown + history page rendering
popup.*          the toolbar popup
history.*        full history page (search, import/export)
offscreen.*      helper so the background can save files
icons/           toolbar icons
```
