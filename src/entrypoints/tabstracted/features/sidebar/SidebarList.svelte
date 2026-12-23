<script lang="ts">
  import { currentWorkspace, workspaceList } from '$states';
  import { ScrollArea } from '$features/ui';
  import { SidebarItem } from '.';

</script>

<div class="workspace-list">
  <ScrollArea>
    {#each workspaceList.value as data (data.guid)}
      <SidebarItem {data} active={data.guid === currentWorkspace.value.guid}/>
    {/each}
  </ScrollArea>
</div>

<style>
  .workspace-list {
    padding-top: 1rem;
    gap: 1rem;
    overflow-y: auto;
  }
</style>
