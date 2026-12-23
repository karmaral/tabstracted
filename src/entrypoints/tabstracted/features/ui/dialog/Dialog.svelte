<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { ClassValue } from 'svelte/elements';
  import { Dialog, type WithoutChild } from 'bits-ui';
  import { Icon } from "@steeze-ui/svelte-icon";
  import { XMark } from "@steeze-ui/heroicons";

  type Props = Dialog.RootProps & {
    trigger: Snippet;
    title: Snippet;
    description?: Snippet;
    contentProps?: WithoutChild<Dialog.ContentProps>;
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

<Dialog.Root bind:open {...restProps}>
  <Dialog.Trigger class="btn dialog-trigger">
    {@render trigger()}
  </Dialog.Trigger>
  <Dialog.Portal>
    <Dialog.Overlay class="dialog-backdrop"/>
    <Dialog.Content {...contentProps} class="dialog-content">
      <Dialog.Title>
        {@render title()}
      </Dialog.Title>
      {#if description}
        <Dialog.Description>
          {@render description()}
        </Dialog.Description>
      {/if}
      {@render children?.()}
      <Dialog.Close class="btn">
        <Icon src={XMark} size="2.5em"/>
      </Dialog.Close>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>


</style>