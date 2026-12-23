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

## Tab overview

A summary of the window's tabs. Where it goes in the UI is still to be decided.

- **How many tabs are open.** The sidebar already counts the current window's.
- **Tabs not visited in a long time.** `tab.lastAccessed` has the time, and in
  our tests Chrome kept it through a restart. The time should be a setting, a
  couple of days by default.
- **Duplicate tabs.** Same URL, ignoring the `#hash`, like
  [`match.ts`](../src/entrypoints/background/modules/match.ts) does. Decide
  whether it looks at one window or all of them.

Closing or suspending what it finds would be the natural next step.

## Dragging and selecting

The biggest gap in the tab list. From easiest to hardest:

- **Drag over checkboxes to select**, like in Blender. Press on a checkbox and
  keep going over the ones below. The first one decides whether it selects or
  deselects, and the rest get the same. The press must not reach dnd-kit.
- **Selection box**, like in a file manager. Starts on empty space, never on a
  tab, so it doesn't compete with dragging. Ctrl or Shift adds to the selection.
- Both need to scroll the list when the pointer is near its edges.
- **Drag the whole selection.** Grabbing a selected tab takes them all. The
  overlay is one card ("3 tabs") and the others fade out in the list.
- **Drop on a sidebar workspace.** `DragDropProvider` has to wrap the sidebar
  too, not just the tab list. Workspaces are plain droppables that accept tabs,
  not sortables. If the workspace is open, the tabs move to its window. If it's
  closed, they're added to its saved items and closed here.
- **Drop on an empty slot** at the end of the sidebar list, shown while dragging,
  to make a new workspace out of them. To decide: does it open in a new window,
  or is it just saved and the tabs closed?

## YouTube progress

How much of a video was watched, on its tab. Nice to have, after the rest.

- Needs a script on youtube.com that reports the video's time and duration. Ask
  for that one site when the setting is turned on, like tab previews do.
- Suspended tabs can't report, so keep the last value and show that.

## Undo

Only closing tabs can be undone. Next could be moving, grouping and ungrouping,
and deleting a workspace.

## Workspaces

- Open a workspace in the current window. What happens to the tabs already
  there, above all when the window isn't saved?
- Open large workspaces without loading every tab at once.
