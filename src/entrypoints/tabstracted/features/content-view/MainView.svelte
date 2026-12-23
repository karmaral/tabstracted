<script lang="ts">
  import { storageLoaded, currentWorkspace, selectedTabs } from '$states';
  import { batchGroupTabs, undo } from '$libF/middleware.svelte';
  import { Header, ContentFrame } from '$features/content-view';
  import { LoadingWidget } from '$features/ui';
  import MatchPrompt from './MatchPrompt.svelte';
  import TabList from './tabs';
  import BatchActionsBar from './batch-action-bar';

  const tabs = $derived(currentWorkspace.value.tabs);
  const groups = $derived(currentWorkspace.value.groups);

  function handleKeys(ev: KeyboardEvent) {
    if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return;
    // Titles being edited keep their own shortcuts, and don't get here
    if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

    const key = ev.key.toLowerCase();
    if (key === 'z') {
      ev.preventDefault();
      undo();
    } else if (key === 'g' && selectedTabs.length) {
      ev.preventDefault();
      const ids = selectedTabs.array;
      selectedTabs.clear();
      batchGroupTabs(ids, -1);
    }
  }
</script>

<svelte:document onkeydown={handleKeys} />

<main>
  {#if storageLoaded.value && currentWorkspace.value}
    <Header />
    <MatchPrompt />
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
