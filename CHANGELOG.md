# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## [1.0.1] - 2026-09-06

### Fixed

- **Garbled characters in the page title, meta description and footer.** `index.html` contained mis-encoded UTF-8 sequences (`â€”` instead of an em dash, `Â·` instead of a middle dot) that rendered literally in the browser tab title, page `<meta name="description">` (used by search engines and link previews), and the footer credit line. Replaced them with the correct `—` and `·` characters.
- **Keyboard shortcuts leaking into open modals.** The global `Space` / `R` / `S` / `M` / `Ctrl+,` / `?` shortcuts stayed active while the Settings or Help modal was open. Because `openModal()` auto-focuses the first focusable element (typically the modal's own close button, a `<button>` rather than an `<input>`), pressing `Space` to activate a focused control inside a modal was also intercepted by the app's global "Start / Pause" shortcut, silently starting or pausing the timer in the background instead of interacting with the modal. Duration/checkbox inputs were already protected from bare-letter shortcuts, but modal buttons were not. Added an `anyModalOpen()` guard in `js/app.js` so these shortcuts are now inert whenever the Settings or Help modal is visible; closing modals via `Escape` or their Close button is unaffected.
