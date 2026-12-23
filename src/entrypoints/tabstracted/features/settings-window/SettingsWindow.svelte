<script lang="ts">
  import { programState, userSettings } from '$states';
  import { updateUserSettings } from '$libF/middleware.svelte';
  import { Cog6Tooth } from '@steeze-ui/heroicons';
  import { Icon } from '@steeze-ui/svelte-icon';
  import { Dialog } from '$features/ui/dialog';
  import sections from './sections';
  import TextSetting from './TextSetting.svelte';
  import { createTestTabs } from './debug';

  function getValue<T extends boolean | string>(group: string, key: string) {
    const settings = userSettings.value as unknown as Record<string, Record<string, T>>;
    return settings[group][key];
  }

  async function handleToggle(
    input: HTMLInputElement,
    group: string,
    { key, permission }: (typeof sections)[number]['entries'][number],
  ) {
    const value = input.checked;
    if (value && permission) {
      // Must be the first thing awaited, browsers only allow it right after a click
      const granted = await browser.permissions.request(permission).catch(() => false);
      if (!granted) {
        input.checked = false;
        return;
      }
    }
    updateUserSettings(group, key, value);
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
      {#each entries as entry (entry.key)}
        {#if !entry.requires || getValue(group, entry.requires)}
          <div class="entry" class:nested={entry.requires}>
            {#if entry.type === 'text'}
              <TextSetting
                label={entry.label}
                placeholder={entry.placeholder}
                value={getValue<string>(group, entry.key)}
                onChange={(value) => updateUserSettings(group, entry.key, value)}
              />
            {:else}
              <label>
                <input
                  type="checkbox"
                  checked={getValue<boolean>(group, entry.key)}
                  onchange={(ev) => handleToggle(ev.currentTarget, group, entry)}
                />
                {entry.label}
              </label>
            {/if}
            {#if entry.caption}
              <p>{entry.caption}</p>
            {/if}
          </div>
        {/if}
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
  .entry {
    width: 100%;
  }
  .entry.nested {
    padding-left: 1.5rem;
  }
  p {
    max-width: 70ch;
    margin: .25rem 0 0 1.5rem;
    font-size: .8rem;
    line-height: 1.4;
    opacity: .7;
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
