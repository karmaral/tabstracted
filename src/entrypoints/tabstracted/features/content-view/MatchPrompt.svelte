<script lang="ts">
  import { renderData } from '$states';
  import { resolveCandidates } from '$libF/middleware.svelte';

  let candidates = $derived(renderData.candidates);

  function missingLabel(amount: number) {
    if (!amount) return '';
    return ` (drops ${amount} saved tab${amount === 1 ? '' : 's'} not open here)`;
  }
</script>

{#if candidates.length}
  <div class="match-prompt" role="status">
    <span>Is this window one of your saved workspaces?</span>
    {#each candidates as { guid, title, missing } (guid)}
      <button class="btn" onclick={() => resolveCandidates(guid)}>
        {title}{missingLabel(missing)}
      </button>
    {/each}
    <button class="btn" onclick={() => resolveCandidates(null)}>None of these</button>
  </div>
{/if}

<style>
  .match-prompt {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .5rem;
    margin-inline: 1.5rem;
    margin-bottom: .5rem;
    padding: .75rem 1rem;
    border: 1px solid var(--theme-color-accent);
  }
  .match-prompt .btn {
    padding: .4em .8em;
  }
</style>
