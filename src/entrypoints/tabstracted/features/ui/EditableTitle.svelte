<script lang="ts">
  import { tick } from 'svelte';


  interface Props {
    title: string;
    /**
    * The wrapper tag to render the element with.
    */
    tag?: string;
    classList?: string[];
    /**
    * Wrapper function for manipulating the new value.
    * It will be run at the end of the submit action.
    */
    renameAction?: (newVal: string) => void;
  };
  let {
    title,
    tag = 'div',
    classList = [],
    renameAction = () => void 0,
  }: Props = $props();


  let classes = $derived(classList.join(' '));
  let isRenaming: boolean = $state(false);
  // Shows the submitted value until the updated `title` arrives.
  let shownTitle = $derived(title);
  // Editing mutates the DOM directly, so the text is rebuilt after each edit.
  let editVersion: number = $state(0);
  let cancelled = false;
  let ref: HTMLElement = $state(document.createElement('div'));

  /**
  * Triggers the edition.
  * Useful for delegating the `onclick` function of the component to another element.
  */
  export function edit() {
    handleRename();
  }


  function handleKeys(e: KeyboardEvent): void {
    if (!isRenaming) return;
    // Keep typing from triggering outer shortcuts (undo, keyboard sorting)
    e.stopPropagation();
    if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      cancelled = e.key === 'Escape';
      ref.blur();
    }
  }

  async function handleRename(): Promise<void> {
    if (isRenaming) return;
    isRenaming = true;
    cancelled = false;
    await tick();
    ref.focus();
    window.getSelection()?.selectAllChildren(ref);
  }

  async function handleSubmit(): Promise<void> {
    if (!isRenaming) return;
    const newTitle = ref.innerText.trim();
    const changed = !cancelled && newTitle !== title;

    isRenaming = false;
    if (changed && newTitle) shownTitle = newTitle;
    editVersion++;
    await tick();

    if (changed) renameAction(newTitle);
  }

</script>

<svelte:element 
  this={tag}
  contenteditable={isRenaming}
  class={classes}
  onclick={handleRename}
  onkeydown={handleKeys}
  onblur={handleSubmit}
  bind:this={ref}
  role="textbox"
  tabindex="0"
>
  {#key editVersion}
    <span
      class="editable-title"
      class:active={isRenaming}
    >
        {shownTitle}
    </span>
  {/key}
</svelte:element>


<style>

  span {
    all: unset;
    font-size: inherit;
    font-family: inherit;
    font-weight: inherit;
    line-height: inherit;
  }
  .editable-title {
    --accent-color: transparent;
    border-bottom: 1px solid var(--accent-color);
  }
  .active {
    --accent-color: currentColor;
  }
</style>
