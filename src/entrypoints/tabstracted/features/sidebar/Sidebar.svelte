<script lang="ts">
  import { currentWorkspace, storageLoaded } from '$states';
  import { Icon } from '@steeze-ui/svelte-icon';
  import { Plus } from '@steeze-ui/heroicons';
  import { SidebarList } from '.';
  import NewWorkspaceSlot from './NewWorkspaceSlot.svelte';
  import { LoadingWidget } from '$features/ui';
  import { newBlankWorkspace } from '$libF/middleware.svelte';
  import SettingsWindow from '$features/settings-window';


  const tabStats = $derived.by(() => {
    const { tabs, hidden_tabs } = currentWorkspace.value;
    const label = `${(tabs?.length ?? 0) + (hidden_tabs ?? 0)} tabs`; // windows not implemented yet
    return hidden_tabs ? `${label} (${hidden_tabs} pinned, hidden)` : label;
  });

  function handleNewWorkspace() {
    newBlankWorkspace();
  }
</script>

<aside class="sidebar">
  <div class="logo">Tabstracted</div>
  <div class="tab-stats">{tabStats}</div>
  {#if storageLoaded.value}
    <SidebarList />
    <div class="workspace-actions">
      <button
        class="new-workspace-btn btn"
        onclick={handleNewWorkspace}
        aria-label="New workspace"
        title="New workspace"
      >
        <Icon src={Plus} size="1em" stroke-width={2} />
      </button>
      <NewWorkspaceSlot />
    </div>
    <div class="sidebar-actions">
      <SettingsWindow />
    </div>
  {:else}
    <LoadingWidget />
  {/if}
</aside>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    background: var(--theme-color-sidebar-bg);
    color: var(--theme-color-sidebar-fg);
    /* width: var(--sidebar-width); */
    position: relative;
  }
  .logo {
    display: flex;
    justify-content: center;
    align-items: center;
    padding: 1.5rem 0;
    font-size: 1.5em;
    font-weight: lighter;
    color: rgb(0 0 0 / 40%);
    line-height: 2.5rem;
  }
  .tab-stats {
    text-align: center;
  }
  .workspace-actions {
    position: relative;
    display: flex;
    flex-direction: column;
  }
  .new-workspace-btn {
    background: var(--theme-color-main-bg);
    font-size: 1.5em;
    flex-grow: 1;
    margin: .5rem;
    height: 2em;
    width: 2em;
  }
  .sidebar-actions {
    margin-top: auto;
    padding: .5rem;
    display: flex;
    flex-direction: column;
  }
  .sidebar-actions :global(.btn) {
    padding: .75em 1em;
    gap: .25em;
    background-color: unset;
    border: unset;
  }

</style>
