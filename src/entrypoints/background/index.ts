import registry from './modules/registry';
import { addListeners } from './listeners';

export default defineBackground(() => {
  addListeners();
  registry.ready();
});
