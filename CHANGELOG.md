# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the
project uses the version in `manifest.json` as its single source of truth.

## [1.0.0] - 2026-06-17

### Added
- Initial public release.
- Compacts dead vertical space between row groups and tightens each floor's
  SVG `viewBox` to the seats' real bounds, so the grid renders large and
  dense instead of tiny with huge empty gaps.
- Responsive scaling via CSS (`width: 100%; height: auto`) instead of fixed
  pixel sizing or `transform: scale()` hacks.
- Occupied-seat highlighting (tinted fill + green border) for easier
  scanning.
- Hover tooltips showing a seat occupant's login.
- Sidebar "Live" activity list restyled with a larger font and colored
  status dots, without breaking the native float/line-break layout.

### Fixed
- Seat-number labels no longer paint on top of occupant avatars — seat
  markup is reordered (`<rect>, <text>, <image>`) so an occupied seat's
  opaque photo naturally covers the number, while empty seats show the
  number through the transparent placeholder image.
- Row labels (e.g. "R18") no longer get clipped out of the tightened
  viewBox — they're repositioned to the right of their row and the
  viewBox bounds account for their width.
- Sidebar width is no longer silently overridden by the host page's
  higher-specificity CSS rule.
