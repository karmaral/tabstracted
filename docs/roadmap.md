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

## Search and filters

- **Text search** over the titles and URLs of the window's tabs.
- **Filter by site.** Offer the sites with several tabs open, with their amount
  ("YouTube, 10"). Name them after the site, with its icon.
- Selecting while filtered should only take the tabs that are shown, so "all the
  YouTube tabs" can be grouped, closed or moved to a workspace in two clicks.
- To decide: whether it can also look in other windows and in closed workspaces,
  and what dragging does while some tabs are hidden.
- Shares the grouping by site with the tab overview's duplicates.

## Sync across devices

Same workspaces on every computer.

- **Start with `storage.sync`.** It goes through the user's browser account, with
  no server or accounts of our own. Each extension gets about 100 KB in total,
  8 KB per item and 512 items, and there's a limit to how often it can write.
- That's roughly 500 tabs with their URL and title. Leave out icons and previews,
  and store each workspace apart, split in parts if it's over 8 KB.
- When it doesn't fit, keep the workspace on this computer only and say so.
- Workspaces change with every tab, so write to it less often than locally.
- **To decide:** what happens when two devices change the same workspace, above
  all if it's open on both. Newest wins is the simplest, but it can lose tabs.
- A server of our own (API, database, accounts, and a WebSocket to push changes)
  is only worth it if this falls short.

## YouTube progress

How much of a video was watched, on its tab. Nice to have, after the rest.

- Needs a script on youtube.com that reports the video's time and duration. Ask
  for that one site when the setting is turned on, like tab previews do.
- Suspended tabs can't report, so keep the last value and show that.

## Undo

Closing tabs and moving them to a workspace can be undone. Next could be
reordering, grouping and ungrouping, and deleting a workspace.

## Workspaces

- Open a workspace in the current window. What happens to the tabs already
  there, above all when the window isn't saved?
- Open tabs suspended without requesting their pages at all. Chrome needs each
  page to answer first, unless we open a placeholder page of ours in their place.
