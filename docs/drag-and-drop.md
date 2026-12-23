# Drag-and-drop tab sorting

How tabs and groups are reordered by dragging, and why the implementation looks
the way it does. If you're changing anything in `features/content-view/tabs/`,
read this first — several parts are deliberately non-obvious and fight the
library in specific, intentional ways.

- [The shape of the problem](#the-shape-of-the-problem)
- [The pieces](#the-pieces)
- [How a drag flows](#how-a-drag-flows)
- [The hard problems (and the dead-ends we ruled out)](#the-hard-problems-and-the-dead-ends-we-ruled-out)
- [Dragging a selection](#dragging-a-selection)
- [Dropping on the sidebar](#dropping-on-the-sidebar)
- [Tuning knobs](#tuning-knobs)
- [Known limitations](#known-limitations)

## The shape of the problem

The tab view is a **nested sortable list**:

- The **root** list is a mixed sequence of ungrouped tabs and group containers.
- Each **group** is itself a sortable list of child tabs.

Every cross-container gesture has to work: reorder within the root, reorder
within a group, pull a tab out of a group (ungroup), drop a tab into a group,
move a tab between two groups, reorder groups among each other, and drop into a
group that was just emptied.

This is the "true multi-container" sortable pattern, and it's genuinely awkward
because a group container and its child tabs compete for the same pointer, and
because the browser tab strip underneath is a single flat index space that has to
stay in sync with the nested UI.

We build on [`@dnd-kit/svelte`](https://www.npmjs.com/package/@dnd-kit/svelte),
dnd-kit's official (still experimental) Svelte support. Understanding two dnd-kit
facts is enough to follow everything below:

1. **Optimistic sorting moves real DOM nodes.** While you drag, dnd-kit's
   `OptimisticSortingPlugin` physically relocates the dragged element into
   whatever list the pointer is over (`insertAdjacentElement`) and FLIP-animates
   the neighbours. That's what makes sorting feel live.
2. **Positions animate; sizes don't.** dnd-kit animates an item's *position* via
   transforms (visual only). It does nothing about a container's *height*
   changing when it gains or loses a child.

Most of the subtlety here comes from those two facts colliding with Svelte's
ownership of the DOM and with CSS's inability to transition a content-driven
`auto` height.

## The pieces

| File | Role |
| --- | --- |
| [`ui/sortable/index.ts`](../src/entrypoints/tabstracted/features/ui/sortable/index.ts) | Sensors, the shared `SORTABLE_TRANSITION`, activation distance, re-exports. |
| [`ui/sortable/collision.ts`](../src/entrypoints/tabstracted/features/ui/sortable/collision.ts) | `nestedListCollision` — the custom collision detector. |
| [`ui/sortable/Droppable.svelte`](../src/entrypoints/tabstracted/features/ui/sortable/Droppable.svelte) | Thin wrapper turning any element into a dnd-kit droppable (the container `<ul>`s). |
| [`content-view/Item.svelte`](../src/entrypoints/tabstracted/features/content-view/Item.svelte) | Shared item shell. Calls `createSortable` — used by root tabs, groups, **and** group-child tabs. |
| [`content-view/tabs/TabList.svelte`](../src/entrypoints/tabstracted/features/content-view/tabs/TabList.svelte) | The root droppable, keeping the list in sync with the browser, the remount. |
| [`tab-drag/TabDragProvider.svelte`](../src/entrypoints/tabstracted/features/tab-drag/TabDragProvider.svelte) | The `DragDropProvider`, around the list **and** the sidebar. Drag lifecycle handlers and the overlay. |
| [`content-view/tabs/TabGroup.svelte`](../src/entrypoints/tabstracted/features/content-view/tabs/TabGroup.svelte) | A group: its outer item plus the inner droppable list and `.inner-container`. |
| [`content-view/tabs/reorder-index.ts`](../src/entrypoints/tabstracted/features/content-view/tabs/reorder-index.ts) | Pure functions mapping a UI drop to a `browser.tabs.move` index. |
| [`content-view/tabs/animate-height.ts`](../src/entrypoints/tabstracted/features/content-view/tabs/animate-height.ts) | `syncDragHeight` — smooths group height changes during a drag. |
| [`content-view/tabs/states.svelte.ts`](../src/entrypoints/tabstracted/features/content-view/tabs/states.svelte.ts) | `renderListState` — the reactive render model (`root`, `groups`, `pauseDataSync`, `dragging`). |

## How a drag flows

1. **Live drag.** dnd-kit optimistically reorders the DOM and tracks the dragged
   item's `group`/`index`. Within a container this is smooth and we leave it
   alone. `syncDragHeight` animates any group whose height changes as tabs cross
   its boundary.
2. **Drop (`handleDragEnd`).** We read the dragged item's final `group`/`index`,
   translate that into a flat browser-tab index (`reorder-index.ts`), and call
   the backend (`reorderTab` / `reorderGroup` / `groupTab` / `ungroupTab`).
3. **Freeze + resync.** The render list is frozen (`pauseDataSync`) until the
   drop animation settles, then it resyncs from the authoritative backend echo.
   Cross-container drops additionally bump a remount key (below).

## The hard problems (and the dead-ends that were ruled out)

### 1. A group's interior greedily captured adjacent root slots

With a stock collision detector, a group container (which fills its own bounds)
wins the collision even when the pointer is in the thin root gap just above the
group or between two groups — so a tab could never land in those slots; it got
sucked into the group.

**Fix:** [`nestedListCollision`](../src/entrypoints/tabstracted/features/ui/sortable/collision.ts)
is `closestCorners` with one gate — a droppable inside a `.inner-container`
opts out (returns `null`) whenever the pointer is outside that container's box.
Root-level droppables have no `.inner-container` ancestor, so they behave as
plain `closestCorners`. This frees the top-level gaps while keeping smooth,
wobble-free ranking inside a group.

*Ruled out:* plain `closestCorners` (greedy capture), `pointerIntersection`
(boundary wobble).

### 2. Ghosts after a cross-container drop

Because dnd-kit **physically relocates** the dragged `<li>` into another
container during the drag, after a committed cross-container drop that node is
orphaned inside a Svelte `{#each}` block that no longer owns it — a duplicate /
stuck node.

**Fix:** on a cross-container drop, `handleDragEnd` sets `remountAfterSync`, and
the next resync bumps `listVersion`, which is a `{#key}` around the root list.
That tears down and rebuilds the subtree from authoritative data, discarding any
relocated node. Blunt, but it's the only thing that reliably reconciles Svelte
with dnd-kit's imperative DOM mutation.

*Ruled out — important, don't retry these:*
- **Container-encoded `{#each}` keys** alone: don't reclaim the relocated node → ghost persists.
- **`preventDefault()` on `dragover` to suppress cross-container DOM moves:** dnd-kit's optimistic engine is left with half-updated internal `index`/`group` state, and sorting breaks after the first cross-container operation. Tried, reverted.

### 3. Translating a nested drop into a flat tab index

The browser tab strip is one flat, gap-free index space; `browser.tabs.move`
uses collapse semantics (indices are relative to the strip *after* the moved tab
is removed). Groups occupy contiguous runs.

**Fix:** [`reorder-index.ts`](../src/entrypoints/tabstracted/features/content-view/tabs/reorder-index.ts)
holds this as **pure functions** (`computeReorderIndex` for top-level items,
`computeTabDropIndex` for any tab-level move). Keeping them pure means they're
unit-testable in isolation and the messy index math lives in one place.

### 4. The group's bottom edge jumped when a tab crossed its boundary

A group is a sortable in the root list, so when a tab is pulled out, dnd-kit
FLIP-translates the whole group to its new position (top edge glides) — but the
group's `auto` height snaps instantly (bottom edge jumps). CSS can't transition
an auto-height that changes because its *contents* changed.

**Fix:** [`syncDragHeight`](../src/entrypoints/tabstracted/features/content-view/tabs/animate-height.ts)
animates the group container's height, old → new, over the **same** duration and
easing as dnd-kit's FLIP (`SORTABLE_TRANSITION`), so both edges move together.
It's gated on `renderListState.dragging`, so nothing animates outside a drag.

### 5. …but then the row *below* the group drifted

The tab's new slot in its destination appears **instantly** (dnd-kit relocates a
full-height node), while the group now shrinks **smoothly** — an asymmetry that
momentarily shoves everything below the group, which then settles back (the move
is net-zero at rest, so ideally nothing below should move at all).

**Fix:** alongside the height animation, `syncDragHeight` animates an equal and
opposite `margin-bottom` on the group's wrapper. At every instant the margin
equals `-(currentHeight - finalHeight)`, cancelling the displacement exactly:
the group's box glides while the row below stays put. This needs normal-flow
margins, so `.sortable-list` is `display: flex` (not `grid` — grid rows ignore
sibling margins). `.inner-container` has `overflow: hidden` so a *growing* group
reveals its incoming tab cleanly instead of overflowing for a frame.

### 6. Fast flicks jumped

A quick multi-slot drag fires several height changes in rapid succession. The
first cut skipped changes that arrived mid-animation (and the height animation
*overrides* `offsetHeight`, so the new natural height couldn't even be read),
so the animation released to the final height with a snap.

**Fix:** `syncDragHeight` observes the **inner `<ul>`** (its natural content
height, which our animation doesn't override) instead of the animated container,
so genuine changes are always seen and our own frames don't feed back. Each
change **re-targets** from wherever the container currently sits (the in-flight
overridden height when an animation is running; the previous natural height
otherwise) to the new natural height, so fast changes chain smoothly.

## Dragging a selection

Grabbing a selected tab takes the whole selection, in `renderListState.draggedIds`.
dnd-kit only knows about the grabbed one: it sorts as usual, while the others stay
in place, faded. On drop, `computeSelectionDrop` finds the tab they all go after,
and the background's `transfer.arrange` puts them there one by one.

## Dropping on the sidebar

Workspaces and the "New workspace" slot are plain droppables, not sortables, so
`OptimisticSortingPlugin` ignores them and nothing in the sidebar moves. They use
`pointerIntersection` with the highest priority: only when the pointer is on one,
but then over anything in the list, which always has a closest corner.

- The slot is always mounted, and hidden until a drag starts, because dnd-kit
  measures it then.
- Over the sidebar the overlay is hidden and `DragCard` follows the pointer
  instead. A whole row would cover the workspaces.
- An open workspace gets the tabs in its window. A closed one gets them in its
  saved items, and they're only closed here once that was saved.

## Tuning knobs

- **`SORTABLE_TRANSITION`** ([`ui/sortable/index.ts`](../src/entrypoints/tabstracted/features/ui/sortable/index.ts)) —
  duration/easing for both the sort FLIP and the height/margin animations. They
  intentionally share this so they stay in lockstep; change it in one place.
  Cranking the duration way up (e.g. 1500ms) is the go-to way to debug
  drag-animation feel in slow motion.
- **`ACTIVATION_DISTANCE_THRESHOLD`** (same file) — pixels the pointer must move
  before a drag starts (so clicks aren't misread as drags).

## Known limitations

- Very fast repeated flicking of a tab across a group boundary can still produce
  minor flicker. It's within acceptable range for real usage and wasn't worth
  further complexity.
