import settingsModule from './modules/settings';
import registry from './modules/registry';

const tabstracted = {
  async init() {
    await settingsModule.ready();
    await registry.ready();
  },
}

export default tabstracted;
