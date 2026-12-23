# Workspaces: saving and re-linking

How a window becomes a saved workspace, and how it finds its way back to it
after a restart.

## The problem

Tab, group and window ids are reassigned every time the browser restarts, and
Chrome has no way to attach a lasting value to a tab or window (Firefox does,
with `sessions.setTabValue()` / `setWindowValue()`). So nothing we save can rely
on them.

Instead of identifying individual tabs, we identify the **window**, by how much
its URLs overlap with a saved workspace. Once linked, the open window is the
truth and the workspace follows it.

## The pieces

| File | Role |
| --- | --- |
| [`modules/registry.ts`](../src/entrypoints/background/modules/registry.ts) | Holds the workspaces and which window each one lives in. Saves, syncs, links. |
| [`modules/match.ts`](../src/entrypoints/background/modules/match.ts) | Pure functions that score windows against workspaces. |
| [`modules/restore.ts`](../src/entrypoints/background/modules/restore.ts) | Opens a workspace's saved tabs and groups in a window. |
| [`content-view/MatchPrompt.svelte`](../src/entrypoints/tabstracted/features/content-view/MatchPrompt.svelte) | Asks when a match isn't clear. |

## What is stored

| Where | What | Survives a restart |
| --- | --- | :---: |
| `storage.local` → `workspaces` | `{ version, workspaces }`, each with a `guid`, title, dates and `items` | ✔ |
| `storage.session` → `workspace_session` | window id → workspace links, and unanswered prompts | |

`items` is an ordered list of tabs and groups, and a group holds its own ordered
tabs. Order comes from the arrays, so there are no indexes to keep in sync.
Muted, suspended and browser ids are live state, so they aren't saved. Neither
are our own pages, blank and new-tab pages, or incognito windows.

## Live updates

Tab and group events call `scheduleSync(windowId)`, which rewrites the linked
workspace once the events stop. When a window closes, its tabs are removed one
by one: `windowClosing()` blocks syncing so that doesn't empty the workspace.

## Opening

[`restore.ts`](../src/entrypoints/background/modules/restore.ts) opens the saved
tabs in order, a moment apart so the browser doesn't hang. The window isn't synced
until it's done. If the background is stopped halfway, the window gets unlinked and matched
again, so a half-opened window never replaces the saved tabs.

With the `load_on_visit` setting they're opened suspended, by
[`suspend-new.ts`](../src/entrypoints/background/modules/suspend-new.ts). Don't try
to suspend a tab right after opening it: Chrome forgets its URL, and it stays blank
even when it's visited. It has to wait until the page starts to arrive. Those tabs
can lack a title or icon, which are then taken from the saved ones.

## Re-linking

Runs once per browser start after tabs stop being created, and again for windows
opened later with more than one tab (e.g. a reopened window).

The score goes from 0 (nothing in common) to 1 (same tabs). A tab counts fully
when its URL matches, and a little when only its host does.

- **0.7 or more, and clearly ahead of any other option:** linked quietly. An
  exact match always counts as clearly ahead of an inexact one.
- **0.3 or more:** the window shows a prompt.
- **Less:** unrelated, the window stays unsaved.

## Notices

Routine syncs are silent. Two things show a toast
([svelte-sonner](https://github.com/wobsoriano/svelte-sonner)): a window that was
linked without asking, with how many saved tabs were dropped, and a failed save.

The background can't show toasts, so it queues a notice in the session data and
announces it. Pages request theirs when that happens and when they open, so a
notice waits if no Tabstracted page is open. To add one, extend `Notice` in
[`render.d.ts`](../src/types/render.d.ts), call `notify()` in the registry, and
handle it in [`notices.ts`](../src/lib/frontend/notices.ts).

## Known limitations

- Linking makes the window the truth, so saved tabs that aren't open in it are
  dropped. Both the prompt and the toast say how many.
- Two workspaces with the same tabs always ask.
- A saved tab whose URL extensions aren't allowed to open is skipped when
  opening the workspace, and then dropped by the next sync.
- An empty workspace has no URLs to match, so its window comes back unsaved after
  a restart. The workspace itself stays in the list.
