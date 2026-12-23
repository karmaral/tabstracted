<script lang="ts">
  import { storageLoaded, currentWorkspace, selectedTabs, debugDnDState } from '$states';
  import { undoLastAction } from '$libF/middleware.svelte';
  import { Header, ContentFrame } from '$features/content-view';
  import { LoadingWidget } from '$features/ui';
  import MatchPrompt from './MatchPrompt.svelte';
  import TabList from './tabs';
  import BatchActionsBar from './batch-action-bar';

  const tabs = $derived(currentWorkspace.value.tabs);
  const groups = $derived(currentWorkspace.value.groups);

  async function createTestData() {
    const tab1 = await browser.tabs.create({ 
      url: 'https://reddit.com',
      selected: false,
    });
    const tab2 = await browser.tabs.create({ 
      url: 'https://chromewebstore.google.com/?hl=en',
      selected: false,
    });
    const groupId = await browser.tabs.group({
      tabIds: [tab1.id!, tab2.id!],
    });
    await browser.tabGroups.update(groupId, { color: 'red' });
    const tab3 = await browser.tabs.create({ 
      url: 'https://chromewebstore.google.com/detail/adobe-photoshop/kjchkpkjpiloipaonppkmepcbhcncedo',
      selected: false,
    });

  }

  function handleKeys(ev: KeyboardEvent) {
    const { key, ctrlKey } = ev;

    if (key === 'z' && ctrlKey) {
      undoLastAction();
      return;
    }
  }
  
  onMount(() => {
    document.addEventListener('keydown', handleKeys);

  });

</script>

<main>
  {#if storageLoaded.value && currentWorkspace.value}
    <Header />
    <MatchPrompt />
    <div>
      <button onclick={createTestData}>Test</button>
      <span>active: {debugDnDState.active} | over: {debugDnDState.over}</span>
    </div>
    <ContentFrame>
      <div class="tab-view">
        <BatchActionsBar />
        <TabList {tabs} {groups} />
      </div>
    </ContentFrame>
  {:else}
    <LoadingWidget fontSize="2em" />
  {/if}
</main>

<style>
  main {
    display: flex;
    flex-direction: column;
    flex-grow: 1;
    height: 100%;
    overflow: hidden;
    padding-left: var(--layout-main-view-gap);
    position: relative;
  }
</style>
