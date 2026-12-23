# Tabstracted - An open source browser tab manager

## The Goal
An easy to use, feature-complete tab manager extension for organizing tabs into workspaces.

## Disclaimer
This project is undergoing a significant rewrite as I migrate to the more robust [WXT extension framework](https://github.com/wxt-dev/wxt), which has cross-browser support, and also rewriting the sortable implementation with [dnd-kit-svelte](https://github.com/hanielu/dnd-kit-svelte).

## Current Features

### Workspaces
| Functionality | Status |
| --- | :---: |
| Display current window's tabs | ✔ |
| Save current window as Workspace | ✔ |
| New blank workspace | ✔ |
| Open workspace <br> (new window) | ✔ |
| Switch to, close, rename, delete | ✔ |
| Auto-detect open Workspaces  | ✔ |

### Tabs
| Functionality | Single | Batch |
| --- | :---: | :---: |
| Selection <br> (for batch operations) | ✔ | ✔ | 
| Close         | ✔ | ✔ | 
| Undo closing, or moving to a workspace <br> (Ctrl+Z, optionally with history) | ✔ | ✔ |
| Move to window | ✔ | ✔ |
| Move to workspace <br> (drag to the sidebar) | ✔ | ✔ |
| Reorder       | ✔ | ✔ |
| Add to group <br> (Ctrl+G for a new one) | ✔ | ✔ |
| Suspend       | ✔ | ✔ |
| Mute/Unmute   | ✔ | ✔ |
| Copy link     | ✔ | - |
| Preview on hover <br> (optional) | ✔ | - |
| Drag select | - | ✔ |
| Pin/Unpin | | |

### Groups
| Functionality | Single | Batch |
| --- | :---: | :---: |
| Rename | ✔ | - |
| Reorder | ✔ | |
| Ungroup  | ✔ | |
| Collapse/Expand | ✔ | |
| Mute/Unmute | ✔ | |
| Move to window | ✔ |  |
| Move to workspace | ✔ | |

## Tests

| Command | What it runs |
| --- | --- |
| `npm run check` | Types |
| `npm test` | Unit tests for the pure logic, in `tests/unit` |
| `npm run test:e2e` | Builds the extension and uses it in a real browser, in `tests/e2e` |

The browser tests need Playwright's Chromium, once: `npx playwright install chromium`.

## Documentation

Design notes for the trickier subsystems live in [`docs/`](docs/):

- [Drag-and-drop tab sorting](docs/drag-and-drop.md) — how nested tab/group reordering works and why.
- [Workspaces](docs/workspaces.md) — how windows are saved, and matched again after a restart.
- [Roadmap](docs/roadmap.md) — what's planned, and what's known about it so far.

------

This extension uses the [WXT extension framework](https://github.com/wxt-dev/wxt).





