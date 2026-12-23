import { closestCorners, type CollisionDetector } from '@dnd-kit/collision';

/**
 * `closestCorners`, but a group's inner list yields the drag whenever the
 * pointer is outside its container box.
 *
 * A group container fills its own bounds, so with plain `closestCorners` the
 * container (and its child tabs) win the collision even in the thin top-level
 * gaps right above a group or between two contiguous groups — a tab gets sucked
 * in and can never land in that root slot. Gating the interior droppables on
 * "pointer actually inside the container" frees those slots for top-level
 * sorting, while inside the container ranking is still smooth `closestCorners`
 * (no boundary wobble).
 *
 * Applied uniformly: root-level droppables have no `.inner-container` ancestor,
 * so the gate is skipped and they behave as plain `closestCorners`.
 */
export const nestedListCollision: CollisionDetector = (input) => {
  const element = (input.droppable as { element?: Element | null }).element;
  const container = element?.closest('.inner-container');
  const pointer = input.dragOperation.position.current;

  if (container && pointer) {
    const r = container.getBoundingClientRect();
    const inside =
      pointer.x >= r.left && pointer.x <= r.right &&
      pointer.y >= r.top && pointer.y <= r.bottom;
    if (!inside) return null;
  }

  return closestCorners(input);
};
