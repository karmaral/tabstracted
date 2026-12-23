import { toast } from 'svelte-sonner';
import type { Notice } from '$types/render';

const SAVE_ERROR_ID = 'save_failed';

export function dismissSaveError() {
  toast.dismiss(SAVE_ERROR_ID);
}

export function showNotice(notice: Notice) {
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
