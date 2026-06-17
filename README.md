# 🔍 42 Cluster Grid Enhancer

A Chrome extension that makes the [42 School](https://42.fr) intra cluster map
actually usable: a bigger, denser workstation grid, clearer occupied seats,
hover tooltips with logins, and a readable "Live" sidebar — all without
touching 42's backend or breaking any existing functionality.

Built at 42 Yerevan, but works anywhere on the 42 network — `intra.42.fr` and
its subdomains (`profile.intra.42.fr`, `meta.intra.42.fr`, campus-specific
hosts, etc.) are shared infrastructure across all campuses.

Made by [**natamazy**](https://profile-v3.intra.42.fr/users/natamazy).

## Before / After

| Before | After |
| --- | --- |
| ![Before](screenshots/before.jpg) | ![After](screenshots/after.jpg) |

## Features

- **Big, dense grid** — the cluster map SVG is laid out on a canvas sized for
  the whole room, mostly empty space and large aisle gaps between row pairs.
  This extension compacts those gaps and tightens the SVG's `viewBox` to the
  seats' real bounds, so the same screen space renders a much larger, denser
  grid.
- **Responsive scaling, not a hack** — sizing is handled with plain CSS
  (`width: 100%; height: auto`), so the grid scales proportionally with its
  container instead of relying on a fixed pixel size or a `transform: scale()`
  trick.
- **Occupied seats you can actually see** — a tinted green fill and border
  make occupied workstations obvious at a glance.
- **Seat numbers never cover faces** — empty seats show a big, centered seat
  number; occupied seats show the occupant's photo with the number tucked
  behind it, not painted on top of it.
- **Row labels stay put** — labels like `R18` are restored to the right side
  of their row and stay inside the visible area at any scale.
- **Hover tooltips** — hovering an occupied seat shows the occupant's login
  in large, readable text.
- **Readable sidebar** — the "Live" activity panel gets a larger font and
  colored status dots, without breaking the native layout or getting clipped
  by the map.

## Installation

This extension isn't on the Chrome Web Store (it modifies a school intranet,
which doesn't really belong in a public store listing), so install it as an
unpacked extension:

1. Download or clone this repository:
   ```bash
   git clone git@github.com:natamazy/42YerevanClusterGridExtension.git
   ```
2. Open `chrome://extensions` in Chrome.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the cloned folder.
5. Visit the cluster map (e.g. `https://meta.intra.42.fr/clusters` or your
   campus's intra) — the grid expands automatically, no toggle needed.

To update later, `git pull` and click the reload icon for the extension on
`chrome://extensions`.

## How it works

Everything happens in a content script injected on `*://intra.42.fr/*` and
`*://*.intra.42.fr/*` pages that contain a `#cluster-map` element:

1. **`compactRowGaps`** — walks each row's `<g>` group and slides it up,
   replacing the intra's mix of zero-gap and 40+ unit aisle gaps between rows
   with one small, uniform gutter.
2. **`positionRowLabels`** — moves each row's label (e.g. `R18`, identified
   by having an `id` attribute, unlike per-seat number labels) to the right
   of that row's last seat.
3. **`tightenViewBox`** — recomputes the SVG's `viewBox` to tightly wrap the
   seats *and* the repositioned labels, instead of the original mostly-empty
   600×800 canvas. A tighter `viewBox` is what actually makes everything
   render bigger once CSS scales the SVG to fill its container.
4. **`enhanceSeatLabels`** — reorders each seat's markup from
   `<rect>, <image>, <text>` to `<rect>, <text>, <image>`. SVG paints in DOM
   order, so this makes an occupied seat's opaque photo naturally cover the
   seat number instead of the number drawing on top of the face — and it
   keeps working correctly as seats are occupied/vacated live, with no extra
   JavaScript needed to react to occupancy changes.
5. **CSS** (`styles.css`) handles the responsive sizing (`width: 100%; height:
   auto` instead of fixed pixels), occupied-seat styling, hover tooltip, and
   sidebar restyling. The sidebar's width is locked with `!important` because
   the host page's own CSS selector for it is more specific than a
   straightforward override.

A `MutationObserver` re-runs the lightweight parts of this (tooltip data,
activity list classification) whenever the map updates live; the layout
changes are idempotent and only ever applied once per SVG.

## File structure

```
.
├── manifest.json     # MV3 manifest: permissions, content script registration
├── content.js        # all DOM/SVG enhancement logic
├── styles.css         # injected styles (layout, scaling, tooltips, sidebar)
├── popup.html          # toolbar popup (static credits/links card, no JS)
├── icons/             # toolbar/extensions-page icons
└── screenshots/        # README images
```

## Compatibility & limitations

- Relies on the current 42 intra cluster map markup (specific `<rect>,
  <image>, <text>` ordering and `<g id="rowN-...">` grouping). If 42 changes
  that markup, the layout enhancements may stop applying — the extension is
  written to fail quietly (it just won't compact/reposition anything) rather
  than break the page.
- Not affiliated with, endorsed by, or supported by 42/1337/Epitech. Use at
  your own discretion.

## Contributing

Issues and pull requests are welcome — this was built to scratch a personal
itch, so there are certainly edge cases (different floor layouts, locked/
blocked seat placeholders, etc.) that could use more testing.

## License

[MIT](LICENSE)
