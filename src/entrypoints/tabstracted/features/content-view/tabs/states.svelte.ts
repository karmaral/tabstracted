import { GroupRenderData, TabRenderData } from '$types/render';

interface RenderListState {
  root: (TabRenderData | GroupRenderData)[];
  groups: Record<number, TabRenderData[]>;
  pauseDataSync: boolean;
  dragging: boolean;
  /** Selecting by dragging, see DragSelect.svelte */
  selecting: boolean;
}
export const renderListState: RenderListState = $state({
  root: [],
  groups: {},
  pauseDataSync: false,
  dragging: false,
  selecting: false,
});