<script lang="ts">
  import { onDestroy, untrack } from 'svelte';

  const SAVE_DELAY = 400;

  interface Props {
    label: string;
    placeholder?: string;
    value: string;
    onChange: (value: string) => void;
  };
  let { label, placeholder, value, onChange }: Props = $props();

  // Saving takes a moment, so the text can't come back from `value` while typing
  let draft: string = $state(untrack(() => value));
  let timer: ReturnType<typeof setTimeout> | undefined;

  function save() {
    clearTimeout(timer);
    timer = undefined;
    onChange(draft);
  }

  function handleInput() {
    clearTimeout(timer);
    timer = setTimeout(save, SAVE_DELAY);
  }

  onDestroy(() => {
    if (timer) save();
  });
</script>

<label>
  {label}
  <textarea rows="3" {placeholder} bind:value={draft} oninput={handleInput}></textarea>
</label>

<style>
  label {
    display: flex;
    flex-direction: column;
    gap: .35rem;
    font-size: .85rem;
  }
  textarea {
    width: min(30rem, 100%);
    padding: .5em;
    font: inherit;
    resize: vertical;
  }
</style>
