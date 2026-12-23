import { GroupRenderData, TabRenderData } from '$types/render';

interface RenderListState {
  root: (TabRenderData | GroupRenderData)[];
  groups: Record<number, TabRenderData[]>;
  pauseDataSync: boolean;
  dragging: boolean;
  /** Tabs being dragged, in order. A dragged group stands for all of its own. */
  draggedIds: number[];
  /** Rebuild the list on the next sync, see TabList.svelte */
  remountAfterSync: boolean;
  /** Selecting by dragging, see DragSelect.svelte */
  selecting: boolean;
}
export const renderListState: RenderListState = $state({
  root: [],
  groups: {},
  pauseDataSync: false,
  dragging: false,
  draggedIds: [],
  remountAfterSync: false,
  selecting: false,
});