<script lang="ts">
  import { programState, userSettings } from '$states';
  import { updateUserSettings } from '$libF/middleware.svelte';
  import { Cog6Tooth } from '@steeze-ui/heroicons';
  import { Icon } from '@steeze-ui/svelte-icon';
  import { Dialog } from '$features/ui/dialog';
  import sections from './sections';
  import { createTestTabs } from './debug';

  function getValue(group: string, key: string) {
    const settings = userSettings.value as unknown as Record<string, Record<string, boolean>>;
    return settings[group][key];
  }
</script>

<Dialog bind:open={programState.settingsOpen}>
  {#snippet trigger()}
    <Icon src={Cog6Tooth} size="1.25em" />
    Settings
  {/snippet}
  {#snippet title()}
    Settings
  {/snippet}

  {#each sections as { group, title, entries } (group)}
    <section>
      <h2>{title}</h2>
      {#each entries as { key, label } (key)}
        <label>
          <input
            type="checkbox"
            checked={getValue(group, key)}
            onchange={(ev) => updateUserSettings(group, key, ev.currentTarget.checked)}
          />
          {label}
        </label>
      {/each}
      {#if group === 'debug'}
        <button class="btn" onclick={createTestTabs}>Create test tabs</button>
      {/if}
    </section>
  {/each}
</Dialog>

<style>
  section {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: .75rem;
    margin-top: 1.5rem;
  }
  h2 {
    margin: 0;
    font-size: 1.1rem;
  }
  label {
    display: flex;
    align-items: center;
    gap: .5rem;
    cursor: pointer;
  }
  input {
    margin: 0;
    width: 1rem;
    height: 1rem;
    accent-color: var(--theme-color-accent);
  }
  .btn {
    padding: .5em 1em;
  }
</style>
