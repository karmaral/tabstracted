<script lang="ts">
  import { currentWorkspace } from '$states';
  import { EditableTitle } from '$features/ui';
  import { renameWorkspace, saveNewWorkspace } from '$libF/middleware.svelte';

  let title = $derived(currentWorkspace.value.title);
  let guid = $derived(currentWorkspace.value.guid);

  function handleRename(newVal: string) {
    if (guid) {
      renameWorkspace(guid, newVal);
    } else if (newVal) {
      // Naming an unsaved workspace saves it
      saveNewWorkspace(newVal);
    }
  }

</script>

<div class="content-header">
  <div class="header-row">
    <EditableTitle {title}
      tag="h1"
      classList={['workspace-title']}
      renameAction={handleRename}
    />
    {#if !guid}
      <button class="save-btn btn" onclick={() => saveNewWorkspace()}>Save workspace</button>
    {/if}
  </div>
</div>

<style>
  .content-header {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1em;
		padding-block-end: .5rem;
  }
  .header-row {
    display: flex;
    align-items: center;
		gap: .5rem;
  }
  .content-header :global(.workspace-title) {
    margin-block: 0;
    padding: 1.5rem;
    line-height: 2.5rem;
  }
  .save-btn {
    padding: .5em 1em;
  }

</style>