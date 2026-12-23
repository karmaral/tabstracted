import type { MenuOption } from '$types';

export const fallbackGroupTitle = 'Group (unnamed)';

const options: MenuOption[] = [
  {
    id: 'close_all',
    label: 'Close All',
    type: 'entry',
  },
  {
    id: 'mute_all',
    label: 'Mute All',
    type: 'entry',
  },
  { type: 'separator' },
  {
    id: 'rename',
    label: 'Rename',
    type: 'entry',
  },
  {
    id: 'ungroup',
    label: 'Ungroup',
    type: 'entry',
  },
  {
    id: 'move_to_window',
    label: 'Move to window',
    children: [
      { type: 'separator' },
      {
        id: 'new_window',
        label: 'New Window',
        type: 'entry',
      }
    ],
    children_source: 'window',
    type: 'entry',
  },
];

export default options;
