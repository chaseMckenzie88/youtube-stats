# YouTube Stats

A Chrome extension that tracks what you actually watch on YouTube — total videos,
total time, a breakdown of categories, and a leaderboard of your top five creators —
and shows it in a panel built to look like it shipped with YouTube.

![The stats panel](dev/panel-dark.png)

## Install

1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. **Load unpacked** → select this folder (`youtube-stats`)
4. Open YouTube. A red hourglass pill appears in the masthead, left of **Create**.

Click it for the full panel; the toolbar icon shows the same stats in a popup, with
today's watch time on the badge.

## What it tracks

| Shown | How it's measured |
|---|---|
| Videos watched | A video counts once you've spent 30s on it (or half its length, if shorter) — mis-clicks and flicked-past Shorts don't inflate the number |
| Time watched | Wall-clock seconds during which playback actually advanced. Seeking, buffering, ads and 2x speed all behave sensibly |
| Categories | YouTube's own category for each video, read from the player response |
| Top creators | Per-channel totals, ranked by time |
| Last 7 days | Daily totals |

Everything is stored locally in `chrome.storage.local`. Nothing leaves the browser —
the extension has no network permissions at all. **Export data** writes the raw JSON;
**Reset stats** wipes it (two clicks, no way back).

## How it works

| File | Role |
|---|---|
| `src/bridge.js` | Runs in the page's MAIN world. A video's category only exists inside YouTube's player-response object, which content scripts can't see — this reads it and posts it over the isolated-world boundary. Catches it three ways (initial HTML, soft-navigation events, and a `fetch` hook on `/youtubei/v1/player`) so no navigation path is missed. |
| `src/tracker.js` | Measures watch time from the `<video>` element. Counts a second only when `currentTime` actually advanced, which rules out stalls, buffering and detached players. |
| `src/background.js` | The only writer of the store. Every tab reports deltas here and mutations are serialized, so two tabs playing at once can't clobber each other. |
| `src/view.js` | Renders the stats. Shared by the in-page panel and the popup. |
| `src/panel.js` | The masthead button and the dialog shell. |
| `src/stats.css` | Every selector is namespaced `.ytst-*`, so nothing here can reach YouTube's own DOM. |

## About the chart colours

The category donut isn't coloured by taste. Slices use categorical slots 1–5 in a
**fixed order**, and are drawn in slot order so that the only pairs which ever touch
are the adjacent pairs the palette was validated against:

- worst adjacent pair, colour-blind simulation: ΔE **8.4** dark / **9.1** light (target ≥ 8)
- worst adjacent pair, normal vision: ΔE **19.3** dark / **19.6** light (floor ≥ 15)
- neutral "Other" grey (`#adadad` / `#606060`) clears **11.8** / **17.3** against its neighbours

No five-colour set can clear the all-pairs gate — that was verified by brute-force
search, not assumed — so *ordering* is what keeps this readable. A category's colour
comes from YouTube's own category ordering, never from its rank, so Gaming doesn't
change colour the week Music overtakes it. Six or more categories fold into "Other",
and every value is also reachable from the legend and the **Table** view.

## Development

- `dev/preview.html` renders the panel against mock data with no extension installed.
  `?theme=light` and `?data=sparse` cover the other states.
- `tools/make-icons.ps1` regenerates the icons.

After editing any file, hit **Reload** on `chrome://extensions` and refresh YouTube.

## Known limits

- Shorts are counted for time and videos, but usually land under "Uncategorized" —
  the Shorts player doesn't always emit a category.
- A video left playing while you're away from the keyboard still counts, same as
  YouTube's own history.
- Stats begin the day you install it; there's no back-fill from watch history.
