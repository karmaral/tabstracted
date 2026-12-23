import type { MenuOption } from '$types';

const options: MenuOption[] = [
  {
    id: 'switch_to',
    type: 'entry',
    label: 'Switch to',
  },
  {
    id: 'open_new_window',
    type: 'entry',
    label: 'Open (new window)',
  },
  {
    id: 'rename',
    type: 'entry',
    label: 'Rename',
  },
  {
    id: 'close',
    type: 'entry',
    label: 'Close window',
  },
  { type: 'separator' },
  {
    id: 'delete',
    type: 'entry',
    label: 'Delete',
  },
];

export default options;
