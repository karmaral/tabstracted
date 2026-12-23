<script lang="ts">
  import { selectedTabs } from '$states';
  import { renderListState } from './states.svelte';

  /**
   * Selecting many tabs in one gesture:
   * - Pressing on a checkbox and dragging over others gives them all the same
   *   state the first one got.
   * - Pressing on empty space draws a box that selects the tabs it touches.
   *   Ctrl or Shift adds them to the selection.
   */

  /** So a click isn't taken for a box */
  const BOX_THRESHOLD = 5;
  /** Distance from the list's edges where it scrolls, and how much per frame */
  const EDGE = 40;
  const MAX_SCROLL = 14;

  const CHECKBOX = '.item .select-box .pointer-target';
  const NOT_EMPTY = '.item, .content-header, .match-prompt, .batch-actions-bar, button, [data-scroll-area-scrollbar]';

  interface Row {
    ids: number[];
    rect: DOMRect;
  }
  interface Gesture {
    viewport: HTMLElement;
    pointer: { x: number; y: number };
    /** Called when the pointer moves, or the list scrolls under it */
    update: () => void;
    cancel: () => void;
  }

  let gesture: Gesture | null = null;
  let frame = 0;
  let box: { left: number; top: number; width: number; height: number } | null = $state(null);

  /** What can be selected, from top to bottom. */
  function getRows(viewport: HTMLElement): Row[] {
    const rows: Row[] = [];
    for (const elem of viewport.querySelectorAll<HTMLElement>('.item[data-type]')) {
      const id = Number(elem.dataset.id);
      const rect = elem.getBoundingClientRect();
      if (elem.dataset.type === 'tab') {
        if (rect.height) rows.push({ ids: [id], rect });
      } else if (elem.classList.contains('collapsed')) {
        // Its tabs can't be seen, so it stands for all of them
        rows.push({ ids: (renderListState.groups[id] ?? []).map((t) => t.id), rect });
      }
    }
    return rows;
  }

  function startPainting(ev: PointerEvent, checkbox: Element, viewport: HTMLElement) {
    // Keeps the tab from being dragged instead
    ev.stopPropagation();

    const item = checkbox.closest<HTMLElement>('.item')!;
    const id = Number(item.dataset.id);
    const ids = item.dataset.type === 'tab'
      ? [id]
      : (renderListState.groups[id] ?? []).map((t) => t.id);
    const initial = selectedTabs.array;
    const selecting = !ids.every((i) => initial.includes(i));
    const startY = ev.clientY + viewport.scrollTop;
    let lastY = startY;
    let started = false;

    begin({
      viewport,
      pointer: { x: ev.clientX, y: ev.clientY },
      update() {
        const y = this.pointer.y + viewport.scrollTop;
        const [from, to] = [Math.min(lastY, y), Math.max(lastY, y)];
        // Everything it went over, however fast it moved
        const reached = getRows(viewport).filter(({ rect }) => (
          rect.bottom + viewport.scrollTop >= from && rect.top + viewport.scrollTop <= to
        )).flatMap((row) => row.ids);

        // Still on the first one: letting go is a regular click
        if (!started && reached.every((i) => ids.includes(i))) return;
        started = true;
        lastY = y;
        const changed = [...ids, ...reached];
        if (selecting) selectedTabs.add(changed);
        else selectedTabs.remove(changed);
      },
      cancel: () => selectedTabs.set(initial),
    }, () => started);
  }

  function startBox(ev: PointerEvent, viewport: HTMLElement) {
    const initial = selectedTabs.array;
    const kept = ev.ctrlKey || ev.metaKey || ev.shiftKey ? initial : [];
    const start = { x: ev.clientX, y: ev.clientY + viewport.scrollTop };
    let started = false;

    begin({
      viewport,
      pointer: { x: ev.clientX, y: ev.clientY },
      update() {
        const { x, y } = this.pointer;
        const startY = start.y - viewport.scrollTop;
        if (!started && Math.hypot(x - start.x, y - startY) < BOX_THRESHOLD) return;
        started = true;

        const left = Math.min(start.x, x);
        const right = Math.max(start.x, x);
        const top = Math.min(startY, y);
        const bottom = Math.max(startY, y);
        const touched = getRows(viewport).filter(({ rect }) => (
          rect.left <= right && rect.right >= left && rect.top <= bottom && rect.bottom >= top
        )).flatMap((row) => row.ids);
        selectedTabs.set([...kept, ...touched]);

        // Drawn only over the list, even if it started above what's visible
        const area = viewport.getBoundingClientRect();
        const visibleTop = Math.max(top, Math.min(area.top, y));
        const visibleBottom = Math.min(bottom, Math.max(area.bottom, y));
        box = { left, top: visibleTop, width: right - left, height: visibleBottom - visibleTop };
      },
      cancel: () => selectedTabs.set(initial),
    }, () => started);
  }

  function begin(newGesture: Gesture, hasStarted: () => boolean) {
    gesture = newGesture;
    renderListState.selecting = true;
    const controller = new AbortController();
    const { signal } = controller;
    let cancelled = false;

    function end() {
      controller.abort();
      cancelAnimationFrame(frame);
      gesture = null;
      box = null;
      renderListState.selecting = false;
      document.body.style.userSelect = '';
    }

    function finish() {
      const started = hasStarted();
      end();
      if (!started) return;
      // The click that follows would change the selection again
      const swallow = (ev: MouseEvent) => {
        ev.stopPropagation();
        ev.preventDefault();
      };
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }));
    }

    document.addEventListener('pointermove', (ev) => {
      if (cancelled) return;
      newGesture.pointer = { x: ev.clientX, y: ev.clientY };
      newGesture.update();
      if (hasStarted()) document.body.style.userSelect = 'none';
    }, { signal });
    document.addEventListener('pointerup', finish, { signal });
    document.addEventListener('pointercancel', end, { signal });
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape') return;
      newGesture.cancel();
      box = null;
      // Goes on until the button is let go, to catch the click that comes with it
      cancelled = true;
    }, { signal });

    const scroll = () => {
      const { viewport, pointer } = newGesture;
      const { top, bottom } = viewport.getBoundingClientRect();
      const past = pointer.y < top + EDGE
        ? pointer.y - (top + EDGE)
        : Math.max(0, pointer.y - (bottom - EDGE));
      if (past && hasStarted() && !cancelled) {
        const before = viewport.scrollTop;
        viewport.scrollTop += Math.max(-1, Math.min(1, past / EDGE)) * MAX_SCROLL;
        if (viewport.scrollTop !== before) newGesture.update();
      }
      frame = requestAnimationFrame(scroll);
    };
    frame = requestAnimationFrame(scroll);
  }

  function handlePointerDown(ev: PointerEvent) {
    if (ev.button !== 0 || gesture) return;
    const target = ev.target as Element;
    const viewport = target.closest('main')
      ?.querySelector<HTMLElement>('.workspace-content [data-scroll-area-viewport]');
    if (!viewport) return;

    const checkbox = target.closest(CHECKBOX);
    if (checkbox) startPainting(ev, checkbox, viewport);
    else if (!target.closest(NOT_EMPTY)) startBox(ev, viewport);
  }
</script>

<svelte:document onpointerdowncapture={handlePointerDown} />

{#if box}
  <div
    class="selection-box"
    style:left="{box.left}px"
    style:top="{box.top}px"
    style:width="{box.width}px"
    style:height="{box.height}px"
  ></div>
{/if}

<style>
  .selection-box {
    position: fixed;
    z-index: 40;
    pointer-events: none;
    border: 1px solid var(--theme-color-accent);
    background: oklch(from var(--theme-color-accent) l c h / .12);
  }
</style>
