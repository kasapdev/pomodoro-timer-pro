# Pomodoro Timer Pro

[![CI](https://github.com/kasapdev/pomodoro-timer-pro/actions/workflows/ci.yml/badge.svg)](https://github.com/kasapdev/pomodoro-timer-pro/actions/workflows/ci.yml) [![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE) ![Vanilla JS](https://img.shields.io/badge/Vanilla-JS-F7DF1E?logo=javascript&logoColor=black)

Focus with a beautiful Pomodoro timer, stats, streaks and gentle chimes.

> A premium, fully offline Pomodoro timer with a depleting circular progress ring, accurate timestamp-based countdown, auto-cycling sessions, daily streaks, statistics, session history, synthesized WebAudio chimes and desktop notifications — all in vanilla HTML, CSS and JavaScript.

## Overview

Pomodoro Timer Pro helps you work in focused intervals using the Pomodoro Technique: 25 minutes of focus followed by short breaks, with a longer break after every few sessions. It is part of the **Web Utility Suite** and runs entirely in your browser with no build step, no dependencies and no network calls.

The countdown is computed from timestamps rather than a naive counter, so it stays accurate even when the browser throttles a backgrounded tab. Your settings, statistics, history and streak are persisted to `localStorage`, so everything is exactly where you left it the next time you open the app.

## Features

- **Circular progress ring** that smoothly depletes as time counts down, with large `mm:ss` and the current mode label in the center.
- **Three modes** — Focus, Short Break and Long Break — switchable via a segmented control, with per-mode accent colors.
- **Accurate timing** based on a target end timestamp; survives tab throttling and re-syncs on tab focus.
- **Start / Pause / Reset / Skip** controls with a single toggle button.
- **Auto-cycle** — after a focus session a break starts automatically; after every N focus sessions a long break is queued. Toggle "Auto-start next session" on or off.
- **Pomodoro dots** track progress toward the next long break.
- **Daily streak** with an animated flame — counts consecutive days with at least one completed focus session, and resets if a day is skipped.
- **Statistics** — sessions and focus minutes for today, plus all-time totals.
- **Session history** list (mode, duration, finish time) with one-click clear.
- **Gentle chime** synthesized with the WebAudio API (no audio files) on session completion, with a persistent mute toggle.
- **Desktop notifications** (opt-in, permission requested politely on first start) alongside in-app toasts.
- **Live document title** showing the countdown while running.
- **Settings modal** for durations, long-break interval, auto-start, sound and notifications — all persisted.
- **Dark / light themes**, fully responsive down to 360px, and accessible (semantic markup, ARIA, keyboard operable, reduced-motion aware).

## Installation

No dependencies and no build step.

```bash
git clone https://github.com/your-org/web-utility-suite.git
cd web-utility-suite/pomodoro-timer
```

Then open `index.html` directly in your browser (double-click it or use `file://`). That's it.

## Usage

1. Pick a mode (Focus / Short Break / Long Break) using the segmented control, or just leave it on **Focus**.
2. Press **Start** (or hit `Space`) to begin the countdown. The ring depletes as time passes.
3. Use **Pause** to suspend and **Resume** to continue, **Reset** to restart the current session, or **Skip** to jump to the next one.
4. When a focus session completes, a chime plays, a notification/toast appears, and the next break starts automatically if auto-start is enabled.
5. Watch your **streak**, **today's totals** and **all-time stats** grow in the side panel, and review finished sessions in **History**.
6. Open **Settings** (gear icon or `Ctrl` + `,`) to customize durations, the long-break interval, and toggle auto-start, sound and notifications.

## Keyboard Shortcuts

| Action                   | Shortcut        |
| ------------------------ | --------------- |
| Start / Pause timer      | `Space`         |
| Reset current timer      | `R`             |
| Skip to next session     | `S`             |
| Toggle mute              | `M`             |
| Open settings            | `Ctrl` + `,`    |
| Show keyboard shortcuts  | `?`             |

## Screenshots

> _Screenshots coming soon._

![screenshot](docs/screenshot-1.png)
![screenshot](docs/screenshot-2.png)

## Roadmap

- [ ] Per-session task labels and tags
- [ ] Weekly and monthly focus charts
- [ ] Selectable chime sounds and volume control
- [ ] Export statistics and history as CSV / JSON
- [ ] Optional ticking sound and end-of-session vibration on mobile

## License

MIT Licensed. Part of the [Web Utility Suite](../index.html).

---

## Part of the kasapdev Tools Suite

One of 45+ zero-dependency vanilla JS tools, all free and open source — [see the full list](https://github.com/kasapdev/kasapdev).
