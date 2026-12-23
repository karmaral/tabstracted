<script lang="ts">
  import { createDroppable } from '@dnd-kit/svelte';
  import { pointerIntersection } from '@dnd-kit/collision';
  import { CollisionPriority } from '@dnd-kit/abstract';
  import { renderListState } from '$features/content-view/tabs/states.svelte';

  // Always there and only hidden: dnd-kit measures it when a drag starts
  const droppable = createDroppable({
    id: 'new-workspace',
    type: 'new-workspace',
    accept: ['tab', 'group'],
    collisionDetector: pointerIntersection,
    collisionPriority: CollisionPriority.Highest,
  });
</script>

<div
  class="new-workspace-slot"
  class:visible={renderListState.dragging}
  class:drop-target={droppable.isDropTarget}
  aria-hidden={!renderListState.dragging}
  {@attach droppable.attach}
>
  New workspace
</div>

<style>
  .new-workspace-slot {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    margin: .5rem;
    border: 2px dashed rgb(0 0 0 / 35%);
    background: var(--theme-color-main-bg);
    visibility: hidden;
  }
  .new-workspace-slot.visible {
    visibility: visible;
  }
  .new-workspace-slot.drop-target {
    border-color: var(--theme-color-accent);
    background: oklch(from var(--theme-color-accent) .95 .04 h);
  }
</style>
