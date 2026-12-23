<script lang="ts">
  import type { Snippet } from 'svelte';
  import { AlertDialog } from 'bits-ui';

  interface Props {
    /** Bind it to open the dialog from anywhere, no trigger needed. */
    open?: boolean;
    title: string;
    children: Snippet;
    confirmLabel: string;
    onConfirm: () => void;
  };
  let {
    open = $bindable(false),
    title,
    children,
    confirmLabel,
    onConfirm,
  }: Props = $props();

  function handleConfirm() {
    open = false;
    onConfirm();
  }
</script>

<AlertDialog.Root bind:open>
  <AlertDialog.Portal>
    <AlertDialog.Overlay />
    <AlertDialog.Content>
      <AlertDialog.Title>{title}</AlertDialog.Title>
      <AlertDialog.Description>
        {@render children()}
      </AlertDialog.Description>
      <div class="alert-dialog-actions">
        <AlertDialog.Cancel class="btn">Cancel</AlertDialog.Cancel>
        <AlertDialog.Action class="btn" onclick={handleConfirm}>{confirmLabel}</AlertDialog.Action>
      </div>
    </AlertDialog.Content>
  </AlertDialog.Portal>
</AlertDialog.Root>
