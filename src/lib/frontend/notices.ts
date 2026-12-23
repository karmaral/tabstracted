import { toast } from 'svelte-sonner';
import type { Notice } from '$types/render';
import { ellipsis } from '$libF/utils';

const SAVE_ERROR_ID = 'save_failed';
const UNDO_ID = 'undo';

export function dismissSaveError() {
  toast.dismiss(SAVE_ERROR_ID);
}

export function dismissUndo() {
  toast.dismiss(UNDO_ID);
}

export function showNotice(notice: Notice, undo: (id: string) => void) {
  switch (notice.type) {
    case 'relinked': {
      const { title, dropped } = notice;
      toast(`“${title}” synced with this window`, {
        description: dropped
          ? `${dropped} saved tab${dropped === 1 ? " wasn't open and was" : "s weren't open and were"} removed.`
          : undefined,
        // Losing tabs is worth more time to notice
        duration: dropped ? 10000 : 4000,
      });
      break;
    }
    case 'tabs_closed': {
      const { amount, title, undo_id } = notice;
      toast(amount === 1 ? `Closed “${ellipsis(title, 40)}”` : `Closed ${amount} tabs`, {
        // One at a time: Ctrl+Z reaches the earlier ones
        id: UNDO_ID,
        duration: 6000,
        action: { label: 'Undo', onClick: () => undo(undo_id) },
      });
      break;
    }
    case 'tabs_moved':
      toast(`Moved ${notice.amount} tab${notice.amount === 1 ? '' : 's'} to “${notice.title}”`, {
        id: UNDO_ID,
        duration: 6000,
        action: { label: 'Undo', onClick: () => undo(notice.undo_id) },
      });
      break;
    case 'save_failed':
      toast.error("Couldn't save your workspaces", {
        // Replaces the previous one instead of piling up
        id: SAVE_ERROR_ID,
        description: "Recent changes aren't stored yet. The next change will try again.",
        duration: Infinity,
        closeButton: true,
      });
      break;
  }
}
