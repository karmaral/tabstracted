import { renderListState } from './states.svelte';
import { SORTABLE_TRANSITION } from '$features/ui/sortable';

/**
 * Smooths a group container's height changes while a drag is in progress.
 *
 * When a tab crosses a group's boundary, dnd-kit FLIP-animates the group's
 * *position* (it's a sortable in the root list, so it translates to make room),
 * but the group's content-driven `auto` height snaps instantly — CSS can't
 * transition an auto-height that changes because its contents changed. The
 * result is the group's top edge gliding while its bottom edge jumps.
 *
 * This animates the container's height over the same duration/easing as the FLIP
 * so both edges move together. Two subtleties:
 *
 * - It observes the inner list (`el`'s natural content), not the animated
 *   container, so a genuine tab add/remove is always detected — including mid-
 *   animation on a fast, multi-slot move — and our own animation frames don't
 *   feed back. Each change re-targets from wherever the container currently sits,
 *   so successive changes chain smoothly instead of snapping.
 * - Animating the height alone would shove the flow content below the group: mid-
 *   animation it's momentarily off its final height. An equal, opposite
 *   `margin-bottom` on the group's wrapper, animated in lockstep, cancels that
 *   displacement exactly — the group's box glides while the row below stays put.
 *   (Relies on the list being normal flow, not `grid`.)
 *
 * Only active during a drag; other height changes (backend sync, the post-drop
 * remount) snap as before.
 */
export function syncDragHeight(el: HTMLElement) {
  const list = el.querySelector<HTMLElement>('.sortable-list') ?? el;
  const wrapper = el.closest<HTMLElement>('.item-wrapper');
  // The static base margin, read once before any animation can pollute it.
  const baseMargin = wrapper ? parseFloat(getComputedStyle(wrapper).marginBottom) || 0 : 0;

  let prev = list.offsetHeight;
  let heightAnim: Animation | null = null;
  let marginAnim: Animation | null = null;

  const ro = new ResizeObserver(() => {
    const next = list.offsetHeight;
    if (next === prev) return;
    const oldPrev = prev;
    prev = next;
    if (!renderListState.dragging) return;

    const options = {
      duration: SORTABLE_TRANSITION.duration,
      easing: SORTABLE_TRANSITION.easing,
    };
    // Start from the in-flight animation's current (overridden) height when one
    // is running, so a fast interrupting change chains smoothly. Otherwise the
    // container has already auto-snapped to `next`, so start from the previous
    // natural height instead — reading `el` here would be a no-op (== next).
    const from = heightAnim?.playState === 'running' ? el.offsetHeight : oldPrev;
    heightAnim?.cancel();
    marginAnim?.cancel();
    heightAnim = el.animate(
      [{ height: `${from}px` }, { height: `${next}px` }],
      options,
    );
    if (wrapper) {
      marginAnim = wrapper.animate(
        [{ marginBottom: `${baseMargin + (next - from)}px` }, { marginBottom: `${baseMargin}px` }],
        options,
      );
    }
  });

  ro.observe(list);
  return () => {
    ro.disconnect();
    heightAnim?.cancel();
    marginAnim?.cancel();
  };
}
