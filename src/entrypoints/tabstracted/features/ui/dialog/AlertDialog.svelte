<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import { AlertDialog, type WithoutChild } from 'bits-ui';

  type Props = AlertDialog.RootProps & {
    trigger: Snippet;
    title: Snippet;
    description: Snippet;
    contentProps?: WithoutChild<AlertDialog.ContentProps>;
    className?: ClassValue;
  };

  let {
    open = $bindable(false),
    trigger,
    title,
    description,
    children,
    className,
    contentProps,
    ...restProps
  }: Props = $props();
</script>

<!-- Looks like this is button-bound only.
  Might need a way to adapt this to match my old functionalities
-->
<AlertDialog.Root bind:open {...restProps}>
  <AlertDialog.Trigger>
    {@render trigger()}
  </AlertDialog.Trigger>

</AlertDialog.Root>

<style>

</style>