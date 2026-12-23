import { PointerSensor, KeyboardSensor, PointerActivationConstraints } from '@dnd-kit/dom';
import Droppable from './Droppable.svelte';
import { nestedListCollision } from './collision';

// const dropAnimation: DropAnimationOptions = {
//   duration: 350,
//   easing: 'ease', 
//   sideEffects: defaultDropAnimationSideEffects({
//     className: { active: 'dropping' },
//   }),
//   keyframes: ({ transform }): Keyframe[] => {
//     const { initial, final } = transform;
//     return [
//       { 
//         transform: CSS.Transform.toString(initial),
//         boxShadow: '0 .75rem 2rem -.75rem hsl(0 0% 0% / .25)',
//       },
//       { 
//         transform: CSS.Transform.toString(final),
//         boxShadow: '0 0 0 transparent',
//       }
//     ];
//   },
// };

// const sensors = useSensors(
//   useSensor(TouchSensor),
//   useSensor(KeyboardSensor),
//   useSensor(MouseSensor, {
//     activationConstraint: {
//       distance: 10,
//     },
//   } as MouseSensorOptions)
// );

const ACTIVATION_DISTANCE_THRESHOLD = 10;

// dnd-kit's FLIP transition for reordering items. Kept shorter than the 250ms
// default so the window in which items animate while a container's auto-height
// snaps (the cross-container vertical shift) is briefer and less noticeable.
const SORTABLE_TRANSITION = {
  duration: 250,
  easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
};

const sensors = [
  PointerSensor.configure({
    activationConstraints: [
      new PointerActivationConstraints.Distance({ value: ACTIVATION_DISTANCE_THRESHOLD }),
    ],
  }),
  KeyboardSensor,
];

export {
  Droppable,
  sensors,
  nestedListCollision,
  ACTIVATION_DISTANCE_THRESHOLD,
  SORTABLE_TRANSITION,
};