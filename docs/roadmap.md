# Roadmap

Things we want but haven't built, with what's already known about them.

## Notes, comments and other data on tabs

Anything the user attaches to a workspace, group or tab.

- **Workspaces** already have a lasting `guid`, so data can be attached today.
- **Tabs and groups** need one too. It would be assigned on save and kept
  through syncs, with a tab id → guid map in the session data. After a restart,
  tabs in a re-linked window get theirs back by URL and order.
- **Store it apart from `items`**, keyed by guid (`{ target, type, content }`).
  `items` is rewritten on every sync, and should only describe the window.
- **Never drop user content silently.** If a tab with a note is closed or can't
  be matched, keep the note on the workspace, with the tab's title and URL.
- Existing workspaces can get their guids on load, `version` is there for that.

## Workspaces

- Open a workspace in the current window. What happens to the tabs already
  there, above all when the window isn't saved?
- New blank workspace (the sidebar's + button).
- Open large workspaces without loading every tab at once.
